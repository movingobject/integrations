import { test } from "node:test";
import assert from "node:assert/strict";
import { listSignals, loadSignalSamples, utcWindow } from "../signal-map-example/api.mjs";

function fixture(pages) {
  const calls = [];
  return { calls, rpc(name, args) {
    calls.push({ name, args });
    return { abortSignal(signal) { calls.at(-1).signal = signal; return Promise.resolve({ data: pages.shift(), error: null }); } };
  }};
}
test("signal discovery paginates without fetching viewport or raw metadata", async () => {
  const client = fixture([{ signals: [{ trace_signal_id: 1 }], has_more: true, next_after_signal_id: 1 },
    { signals: [{ trace_signal_id: 2 }], has_more: false }]);
  assert.equal((await listSignals(client, 10, new AbortController().signal)).length, 2);
  assert.ok(client.calls.every(c => c.name === "list_readable_trace_signals" && c.args.p_mo_id === 10));
  assert.equal(client.calls[1].args.p_after_signal_id, 1);
});
test("sample cursor preserves microseconds and bigint IDs exactly", async () => {
  const cursor = { time_generated: "2020-01-01T00:00:00.000001Z", sample_id: "9007199254740993" };
  const client = fixture([{ samples: [{ sample_id: cursor.sample_id }], has_more: true, next_cursor: cursor },
    { samples: [{ sample_id: "9007199254740994" }], has_more: false }]);
  const rows = await loadSignalSamples(client, 123, "2020-01-01T00:00:00Z", "2020-01-02T00:00:00Z", new AbortController().signal);
  assert.equal(rows.length, 2);
  assert.equal(client.calls[1].args.p_after_id, cursor.sample_id);
  assert.equal(client.calls[1].args.p_after_time, cursor.time_generated);
  assert.ok(client.calls.every(c => c.name === "get_trace_signal_samples"));
});
test("direct history rejects excessive windows and requires explicit timezones", () => {
  assert.throws(() => utcWindow("2020-01-01", "2020-01-02"), /timezone/);
  assert.throws(() => utcWindow("2020-01-01Z", "2020-03-01Z"), /31 days/);
  assert.throws(() => utcWindow("2020-01-02Z", "2020-01-01Z"), /increasing/);
  assert.deepEqual(utcWindow("2020-01-01T01:00:00+01:00", "2020-01-02T00:00:00Z"),
    [Date.parse("2020-01-01T00:00:00Z"), Date.parse("2020-01-02T00:00:00Z")]);
});
test("repeated cursors and demo row limits fail instead of truncating silently", async () => {
  const cursor = { time_generated: "2020-01-01T00:00:00.000001Z", sample_id: "9007199254740993" };
  const page = { samples: [{}], has_more: true, next_cursor: cursor };
  await assert.rejects(loadSignalSamples(fixture([page, page]), 1, "2020-01-01T00:00:00Z", "2020-01-02T00:00:00Z", new AbortController().signal), /cursor/);
  await assert.rejects(loadSignalSamples(fixture([{ samples: [{}, {}], has_more: false }]), 1,
    "2020-01-01T00:00:00Z", "2020-01-02T00:00:00Z", new AbortController().signal, 1), /limit exceeded/);
});
