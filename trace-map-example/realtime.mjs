import { traceSignalChannel, isSignalNotice } from "../shared/client.mjs";

// A proxy denial can disconnect an entire socket. Isolate the two typed signals
// so an unavailable device-state feed cannot take down authorized location updates.
export function connectSignalRealtime({
  Centrifuge, url, token, getToken, bindings, onNotice, onStatus,
}) {
  const clients = [], states = new Map(), seen = new Set();
  const report = () => onStatus?.("Realtime: " + [...states.entries()]
    .map(([type, state]) => type + ": " + state).join("; "));
  for (const binding of bindings ?? []) {
    const channel = traceSignalChannel(binding.trace_signal_id);
    if (!["location.v1", "device_state.v1"].includes(binding.signal_type) || !channel || seen.has(channel)) continue;
    seen.add(channel);
    // Anonymous connections omit getToken, authenticated ones refresh the same Supabase JWT.
    const client = new Centrifuge(url, token ? { token, getToken } : {});
    clients.push(client);
    states.set(binding.signal_type, "subscribing");
    const sub = client.newSubscription(channel);
    for (const state of ["subscribing", "subscribed", "unsubscribed", "error"]) {
      sub.on(state, ctx => {
        states.set(binding.signal_type, state + (ctx?.code ? " (" + ctx.code + ")" : ""));
        report();
        // No server history/recovery: close initial-load and reconnect gaps via guarded reads.
        if (state === "subscribed") onNotice?.();
      });
    }
    sub.on("publication", ({ data }) => {
      if (isSignalNotice(data, binding.trace_signal_id)) onNotice?.();
    });
    for (const state of ["disconnected", "error"]) {
      client.on(state, ctx => {
        const code = ctx?.code ?? ctx?.error?.code;
        states.set(binding.signal_type, state + (code ? " (" + code + ")" : ""));
        report();
      });
    }
    sub.subscribe();
    client.connect();
  }
  if (clients.length) report();
  else onStatus?.("No current live signal bindings; guarded history polling continues.");
  return { clients, disconnect() { clients.forEach(client => client.disconnect()); } };
}
