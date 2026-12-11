import { test } from "node:test";
import assert from "node:assert/strict";
import { connectSignalRealtime } from "../trace-map-example/realtime.mjs";

class Emitter {
  handlers = new Map();
  on(event, handler) { this.handlers.set(event, handler); return this; }
  emit(event, data) { this.handlers.get(event)?.(data); }
}
class FakeCentrifuge extends Emitter {
  subscriptions = [];
  constructor(url, options) { super(); this.url = url; this.options = options; }
  newSubscription(channel) {
    const sub = new Emitter();
    sub.channel = channel;
    sub.subscribe = () => { sub.started = true; };
    this.subscriptions.push(sub);
    return sub;
  }
  connect() { this.connected = true; }
  disconnect() { this.connected = false; }
}
const bindings = [{ trace_signal_id: 123, signal_type: "location.v1" },
  { trace_signal_id: 456, signal_type: "device_state.v1" },
  { trace_signal_id: 777, signal_type: "checkpoint_pass.v1" }];

test("separate typed signal channels use the same user token/refresh callback", async () => {
  let reloads = 0;
  const statuses = [], getToken = async () => "synthetic-refreshed";
  const group = connectSignalRealtime({
    Centrifuge: FakeCentrifuge, url: "wss://example.test/connection/websocket",
    token: "synthetic-token", getToken, bindings,
    onNotice: () => { reloads++; }, onStatus: message => statuses.push(message),
  });
  assert.equal(group.clients.length, 2);
  for (const client of group.clients) {
    assert.equal(client.options.token, "synthetic-token");
    assert.equal(await client.options.getToken(), "synthetic-refreshed");
    assert.ok(client.connected);
    assert.ok(client.subscriptions.every(s => s.started));
  }
  const [location, state] = group.clients.map(c => c.subscriptions[0]);
  assert.deepEqual([location.channel, state.channel], ["trace-signals:123", "trace-signals:456"]);
  location.emit("subscribed");
  location.emit("publication", { data: { trace_signal_id: 123, event: "reload" } });
  location.emit("publication", { data: { trace_signal_id: 123, tgen: 1700000000 } });
  state.emit("publication", { data: { trace_signal_id: 456, tgen: 1700000000 } });
  location.emit("publication", { data: { trace_signal_id: 999, event: "reload" } });
  location.emit("subscribed"); // Reconnect also reloads.
  assert.equal(reloads, 5);
  state.emit("unsubscribed");
  assert.match(statuses.at(-1), /device_state.v1: unsubscribed/);
  group.disconnect();
  assert.ok(group.clients.every(c => !c.connected));
});

test("anonymous connections never attach a token refresh callback", () => {
  const group = connectSignalRealtime({
    Centrifuge: FakeCentrifuge, url: "wss://example.test", token: null,
    getToken: () => { throw new Error("not called"); }, bindings,
  });
  assert.ok(group.clients.every(c => Object.keys(c.options).length === 0));
});

test("no live bindings means no socket connection, not fabricated authorization", () => {
  let message;
  const group = connectSignalRealtime({
    Centrifuge: FakeCentrifuge, url: "wss://example.test", bindings: [],
    onStatus: value => { message = value; },
  });
  assert.equal(group.clients.length, 0);
  assert.match(message, /No current live signal bindings/);
});

test("a denied state signal cannot disconnect the independent location socket", () => {
  let message;
  const group = connectSignalRealtime({
    Centrifuge: FakeCentrifuge, url: "wss://example.test", bindings,
    onStatus: value => { message = value; },
  });
  group.clients[0].subscriptions[0].emit("subscribed");
  group.clients[1].disconnect();
  group.clients[1].emit("disconnected", { code: 4501 });
  assert.ok(group.clients[0].connected);
  assert.match(message, /location.v1: subscribed; device_state.v1: disconnected \(4501\)/);
});
