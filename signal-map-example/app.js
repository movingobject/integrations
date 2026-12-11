import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
import { Centrifuge } from "https://esm.sh/centrifuge@5.8.0";
import { createPartnerClient, publicEndpoint, validLocation } from "../shared/client.mjs";
import { createMap, status } from "../shared/map.mjs";
import { connectSignalRealtime } from "../trace-map-example/realtime.mjs";
import { listSignals, loadSignalSamples, utcWindow } from "./api.mjs";

const form = document.getElementById("connection-form"), select = document.getElementById("signals");
const latestEl = document.getElementById("signal-state"), realtimeEl = document.getElementById("realtime-status");
const map = createMap();
form.elements["time-from"].value = new Date(Date.now() - 86400_000).toISOString();
form.elements["time-to"].value = new Date().toISOString();
let session, selection;
function clearSelection() {
  selection?.stop();
  selection = null;
  map.clear();
  latestEl.textContent = "";
  realtimeEl.textContent = "Realtime off.";
}
function disconnect() {
  clearSelection();
  session?.controller.abort();
  session?.auth?.dispose();
  session = null;
  select.replaceChildren(new Option("Connect first", ""));
  select.disabled = true;
}
form.addEventListener("submit", async event => {
  event.preventDefault();
  disconnect();
  const values = new FormData(form), current = { controller: new AbortController() };
  session = current;
  try {
    current.window = utcWindow(values.get("time-from"), values.get("time-to"));
    current.follow = values.has("follow-live");
    const moId = values.get("mo-id").trim() ? Number(values.get("mo-id")) : null;
    if (moId !== null && (!Number.isSafeInteger(moId) || moId <= 0)) throw new Error("Invalid moving-object ID.");
    current.realtime = values.has("enable-realtime") ? publicEndpoint(values.get("realtime-url").trim(), ["wss:"]) : "";
    current.auth = createPartnerClient({
      url: values.get("supabase-url").trim(), publishableKey: values.get("supabase-key").trim(),
      apiToken: values.get("api-key"), createClient,
    });
    document.getElementById("api-key").value = "";
    await current.auth.getToken();
    current.signals = await listSignals(current.auth.client, moId, current.controller.signal);
    if (session !== current) return;
    select.replaceChildren(...current.signals.map(s => new Option(
      s.signal_type + " — trace " + s.trace_id + " / signal " + s.trace_signal_id, String(s.trace_signal_id))));
    select.disabled = !current.signals.length;
    if (!current.signals.length) { status("No authorized location/device-state signals."); return; }
    startSelection();
  } catch (error) {
    if (session === current) { disconnect(); status(error.message, true); }
  }
});
select.addEventListener("change", startSelection);
function startSelection() {
  clearSelection();
  const currentSession = session, selected = currentSession?.signals.find(s => String(s.trace_signal_id) === select.value);
  if (!selected) return;
  const controller = new AbortController();
  const current = { stopped: false, stop };
  selection = current;
  let polling, scheduled, realtime, busy = false, again = false;
  function active() { return !current.stopped && session === currentSession; }
  function stop() {
    current.stopped = true;
    controller.abort();
    clearInterval(polling);
    clearTimeout(scheduled);
    realtime?.disconnect();
  }
  function schedule() {
    if (!active() || scheduled) return;
    scheduled = setTimeout(() => { scheduled = null; void refresh(); }, 1000);
  }
  async function refresh() {
    if (!active()) return;
    if (busy) { again = true; return; }
    busy = true;
    try {
      const [from, to] = currentSession.window;
      const end = currentSession.follow ? Date.now() : to;
      const start = currentSession.follow ? end - (to - from) : from;
      const rows = await loadSignalSamples(currentSession.auth.client, selected.trace_signal_id,
        new Date(start).toISOString(), new Date(end).toISOString(), controller.signal);
      if (!active()) return;
      const points = rows.map(row => ({ ...row.data, tgen: row.tgen })).filter(validLocation);
      map.draw(points, "Authorized trace-signal observation");
      if (!points.length) map.clear();
      latestEl.textContent = rows.length ? JSON.stringify(rows.at(-1), null, 2) : "No authorized samples in this window.";
      status(rows.length + " authorized " + selected.signal_type + " samples; 30-second polling active.");
    } catch (error) {
      if (active()) { map.clear(); latestEl.textContent = ""; status(error.message, true); }
    } finally {
      busy = false;
      if (again && active()) { again = false; schedule(); }
    }
  }
  async function connectRealtime() {
    if (!currentSession.realtime) return;
    if (!selected.can_subscribe) { realtimeEl.textContent = "No whole-feed live access; guarded polling only."; return; }
    try {
      const token = await currentSession.auth.getToken();
      if (!active()) return;
      realtime = connectSignalRealtime({
        Centrifuge, url: currentSession.realtime, token, bindings: [selected],
        getToken: () => currentSession.auth.getToken(), onNotice: schedule,
        onStatus: message => { if (active()) realtimeEl.textContent = message; },
      });
    } catch {
      if (active()) realtimeEl.textContent = "Realtime setup failed; guarded polling continues.";
    }
  }
  void refresh();
  polling = setInterval(() => { void refresh(); }, 30_000);
  void connectRealtime();
}
document.getElementById("disconnect").addEventListener("click", () => { disconnect(); status("Disconnected; local signal data cleared."); });
window.addEventListener("pagehide", disconnect);
