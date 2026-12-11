import { test } from "node:test";
import assert from "node:assert/strict";
import { createPartnerClient, publicEndpoint, assertPublicKey, readPages, validLocation, traceSignalChannel, isSignalNotice } from "../shared/client.mjs";
import { supportedItems, loadDefinition, loadBindings, loadLocations, loadDeviceStateHistory } from "../trace-map-example/api.mjs";
import { fetchRaw, rawLocations, RAW_MESSAGE_FIELDS } from "../map-app-example/data.js";

const key = "sb_publishable_synthetic";
function fixture(extra = {}) {
  let options;
  const auth = createPartnerClient({
    url: "https://example.supabase.co", publishableKey: key, apiToken: "synthetic-token",
    createClient: (_url, _key, opts) => { options = opts; return {}; },
    ...extra,
  });
  return { auth, get options() { return options; } };
}

test("public endpoints reject insecure remote URLs and embedded credentials", () => {
  for (const url of ["http://remote.test", "https://user:pass@remote.test", "https://remote.test/?token=secret", "https://remote.test/#secret", "javascript:alert(1)"]) {
    assert.throws(() => publicEndpoint(url));
  }
  assert.equal(publicEndpoint("http://localhost:5173/"), "http://localhost:5173");
  assert.equal(publicEndpoint("wss://remote.test/connection/websocket", ["wss:"]), "wss://remote.test/connection/websocket");
  assert.throws(() => publicEndpoint("https://remote.test", ["wss:"]));
});

test("only public project keys accepted", () => {
  assertPublicKey(key);
  const jwt = role => "header." + Buffer.from(JSON.stringify({ role })).toString("base64url") + ".signature";
  assertPublicKey(jwt("anon"));
  for (const value of ["sb_secret_fake", jwt("service_role"), jwt("authenticated"), "password"]) assert.throws(() => assertPublicKey(value));
});

test("exchange is deduplicated, short lived, refreshed on demand and memory-only", async () => {
  let clock = 0, calls = 0;
  const f = fixture({ now: () => clock, fetchImpl: async (url, init) => {
    calls++;
    assert.equal(url, "https://example.supabase.co/functions/v1/api-token-manager");
    assert.equal(init.headers.apikey, key);
    assert.deepEqual(JSON.parse(init.body), { action: "issue", apiToken: "synthetic-token", jwtExpiresInSeconds: 300 });
    return { ok: true, json: async () => ({ jwt: "synthetic-jwt-" + calls, expires_in: 300 }) };
  }});
  assert.equal(f.options.db.schema, "v03");
  assert.equal(f.options.auth.persistSession, false);
  assert.equal(f.options.auth.detectSessionInUrl, false);
  assert.deepEqual(await Promise.all([f.auth.getToken(), f.auth.getToken()]), ["synthetic-jwt-1", "synthetic-jwt-1"]);
  assert.equal(calls, 1);
  clock = 260_000;
  assert.equal(await f.options.accessToken(), "synthetic-jwt-1");
  clock = 275_000;
  assert.equal(await f.auth.getToken(), "synthetic-jwt-2");
  f.auth.dispose();
  await assert.rejects(f.auth.getToken(), /closed/);
});

test("legacy anon key supports JWT-verifying gateways without treating publishable keys as JWTs", async () => {
  const anon = "header." + Buffer.from(JSON.stringify({ role: "anon" })).toString("base64url") + ".signature";
  // A structurally valid legacy key begins with an encoded JSON header.
  const key = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url") + anon.slice(anon.indexOf("."));
  let headers;
  const f = fixture({ publishableKey: key, fetchImpl: async (_url, init) => {
    headers = init.headers; return { ok: true, json: async () => ({ jwt: "synthetic-jwt", expires_in: 300 }) };
  }});
  await f.auth.getToken();
  assert.equal(headers.Authorization, "Bearer " + key);
  let publicHeaders;
  const pub = fixture({ fetchImpl: async (_url, init) => {
    publicHeaders = init.headers; return { ok: true, json: async () => ({ jwt: "synthetic-jwt", expires_in: 300 }) };
  }});
  await pub.auth.getToken();
  assert.equal(publicHeaders.Authorization, undefined);
});

test("anonymous mode does not exchange or create an Auth session", async () => {
  const f = fixture({ apiToken: "", fetchImpl: () => { throw new Error("must not fetch"); } });
  assert.equal(await f.options.accessToken(), null);
});

test("failed issuance fails closed, exposes no token response, and allows retry", async () => {
  let attempts = 0;
  const f = fixture({ fetchImpl: async () => ++attempts === 1
    ? { ok: false, status: 401 }
    : { ok: true, json: async () => ({ jwt: "synthetic-jwt", expires_in: 300 }) } });
  await assert.rejects(f.auth.getToken(), /HTTP 401/);
  assert.equal(await f.auth.getToken(), "synthetic-jwt");
});

test("disposing during token issuance cannot restore credentials", async () => {
  let resolve;
  const response = new Promise(r => { resolve = r; });
  const f = fixture({ fetchImpl: () => response });
  const pending = f.auth.getToken();
  f.auth.dispose();
  resolve({ ok: true, json: async () => ({ jwt: "obsolete", expires_in: 300 }) });
  await assert.rejects(pending, /closed/);
});

function rpcFixture(rows, serverCap = 1000) {
  const calls = [];
  return { calls, rpc(name, args) {
    const call = { name, args }; calls.push(call);
    return {
      async abortSignal(signal) { call.signal = signal; return { data: rows, error: null }; },
      then(resolve) { resolve({ data: rows, error: null }); },
      range(from, to) {
        call.range = [from, to];
        const result = { data: rows.slice(from, Math.min(to + 1, from + serverCap)), error: null };
        return { ...Promise.resolve(result), then: Promise.resolve(result).then.bind(Promise.resolve(result)),
          abortSignal(signal) { call.signal = signal; return Promise.resolve(result); } };
      },
    };
  }};
}

test("history pagination handles server caps, empty final page, and cancellation signal", async () => {
  const rows = Array.from({ length: 2050 }, (_, tgen) => ({ tgen }));
  const client = rpcFixture(rows, 400), signal = new AbortController().signal;
  assert.deepEqual(await readPages(client, "history", { hwm: 0 }, signal), rows);
  assert.deepEqual(client.calls.map(c => c.range[0]), [0, 400, 800, 1200, 1600, 2000, 2050]);
  assert.ok(client.calls.every(c => c.signal === signal));
});

test("history errors/oversize results are not silently returned as partial success", async () => {
  const client = rpcFixture([1, 2, 3]);
  await assert.rejects(readPages(client, "history", {}, undefined, 2), /limit exceeded/);
  const denied = { rpc: () => ({ range: () => Promise.resolve({ error: new Error("denied") }) }) };
  await assert.rejects(readPages(denied, "history", {}), /denied/);
});

test("trace wrapper RPC names and argument names match current stack", async () => {
  const client = rpcFixture([]);
  await loadDefinition(client, "synthetic-map");
  await loadBindings(client, 123);
  await loadLocations(client, 123);
  await loadDeviceStateHistory(client, 123);
  assert.deepEqual(client.calls.map(({ name, args }) => ({ name, args })), [
    { name: "get_viewport_definition_snapshot", args: { p_url_path: "synthetic-map" } },
    { name: "get_viewport_item_signal_bindings", args: { viewport_item_id_param: 123 } },
    { name: "get_location_history_by_viewport_item", args: { viewport_item_id_param: 123, hwm: 0 } },
    { name: "get_device_state_history_by_viewport_item", args: { viewport_item_id_param: 123 } },
  ]);
});

test("unsupported/hidden/transformed viewport items are not misrepresented", () => {
  const live = { source_driver: "trace.live.v1" };
  assert.deepEqual(supportedItems({ items: [live,
    { ...live, config: { hidden: true } }, { ...live, client_transform_steps: [{}] },
    { source_driver: "trace.replay.v1" }] }), [live]);
});

test("signal IDs and notices are validated, including coordinate-free reloads", () => {
  assert.equal(traceSignalChannel(123), "trace-signals:123");
  for (const id of [0, -1, NaN, 1.1, "123", Number.MAX_SAFE_INTEGER + 1]) assert.equal(traceSignalChannel(id), null);
  assert.equal(isSignalNotice({ trace_signal_id: 123, event: "reload" }, 123), true);
  assert.equal(isSignalNotice({ trace_signal_id: 123, tgen: 1700000000 }, 123), true);
  assert.equal(isSignalNotice({ trace_signal_id: 124, event: "reload" }, 123), false);
  assert.equal(isSignalNotice({ trace_signal_id: 123, tgen: "1700000000" }, 123), false);
});

test("null/string/out-of-range coordinates never become fake zero locations", () => {
  assert.equal(validLocation({ lat: 0, lon: 0 }), true);
  for (const row of [{ lat: null, lon: null }, { lat: "", lon: "" }, { lat: 91, lon: 1 }, { lat: 1, lon: 181 }, { lat: NaN, lon: 1 }]) assert.equal(validLocation(row), false);
});

function rawFixture(rows = []) {
  const operations = [];
  const query = {
    ...Object.fromEntries(["select", "eq", "not", "order", "limit"].map(name => [name, (...args) => { operations.push([name, ...args]); return query; }])),
    abortSignal: async () => ({ data: rows, error: null }),
  };
  return { operations, client: { from(name) { assert.equal(name, "device_message"); return query; } } };
}

test("raw example retains parsed message fields and non-GPS messages", async () => {
  const rows = [{ latitude: 47.5, longitude: 19, event: "gps location", battery_percentage: 80 },
    { latitude: null, longitude: null, event: "heartbeat", battery_percentage: 79 }];
  const { client, operations } = rawFixture(rows);
  assert.deepEqual(await fetchRaw(client, "synthetic", 1000, new AbortController().signal), rows);
  assert.deepEqual(operations.find(op => op[0] === "eq"), ["eq", "data_container", "synthetic"]);
  assert.equal(operations.find(op => op[0] === "select")[1], RAW_MESSAGE_FIELDS);
  for (const field of ["device_name", "event", "satellite_ct", "gps_status", "battery_percentage"]) {
    assert.ok(RAW_MESSAGE_FIELDS.split(",").includes(field));
  }
  assert.equal(operations.some(op => op[0] === "not"), false);
  assert.equal(rawLocations(rows).length, 1);
});

test("all raw columns require explicit selection and keep the device/container filters", async () => {
  const { client, operations } = rawFixture();
  await fetchRaw(client, "synthetic", 1000, new AbortController().signal,
    { allColumns: true, deviceId: " synthetic-device " });
  assert.equal(operations.find(op => op[0] === "select")[1], "*");
  assert.deepEqual(operations.filter(op => op[0] === "eq"), [
    ["eq", "data_container", "synthetic"], ["eq", "device_id", "synthetic-device"],
  ]);
});

test("only the newest-GPS action filters out coordinate-free messages at query time", async () => {
  const { client, operations } = rawFixture();
  await fetchRaw(client, "synthetic", 1, new AbortController().signal, { gpsOnly: true });
  assert.deepEqual(operations.filter(op => op[0] === "not"), [
    ["not", "latitude", "is", null], ["not", "longitude", "is", null],
  ]);
});

test("denied raw reads fail rather than retrying through another table or credential", async () => {
  const { client } = rawFixture();
  const query = client.from("device_message");
  query.abortSignal = async () => ({ error: new Error("denied") });
  await assert.rejects(fetchRaw(client, "synthetic", 1000, new AbortController().signal), /denied/);
});
