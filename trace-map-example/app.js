import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
import { Centrifuge } from "https://esm.sh/centrifuge@5.8.0";
import { createPartnerClient, publicEndpoint, validLocation } from "../shared/client.mjs";
import { connectSignalRealtime } from "./realtime.mjs";
import { createMap, status } from "../shared/map.mjs";
import { loadDefinition, loadBindings, loadLocations, loadDeviceState, supportedItems } from "./api.mjs";

const form = document.getElementById("connection-form");
const select = document.getElementById("items");
const stateEl = document.getElementById("device-state");
const realtimeEl = document.getElementById("realtime-status");
const map = createMap();
let session, selection;

function clearSelection() {
  selection?.stop();
  selection = null;
  map.clear();
  stateEl.textContent = "";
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
  const values = new FormData(form);
  const current = { controller: new AbortController(), items: [] };
  session = current;
  try {
    current.auth = createPartnerClient({
      url: values.get("supabase-url").trim(), publishableKey: values.get("supabase-key").trim(),
      apiToken: values.get("api-key"), createClient,
    });
    document.getElementById("api-key").value = "";
    current.realtime = values.has("enable-realtime") ? values.get("realtime-url").trim() : "";
    if (values.has("enable-realtime") && !current.realtime) throw new Error("Enter the approved realtime URL.");
    if (current.realtime) current.realtime = publicEndpoint(current.realtime, ["wss:"]);
    await current.auth.getToken();
    const snapshot = await loadDefinition(current.auth.client, values.get("viewport").trim(), current.controller.signal);
    if (session !== current) return;
    if (!snapshot?.viewport) throw new Error("Viewport not found or not readable.");
    current.items = supportedItems(snapshot);
    select.replaceChildren(...current.items.map(item => new Option(
      item.display_name || item.short_name || "Item " + item.viewport_item_id, String(item.viewport_item_id))));
    select.disabled = !current.items.length;
    if (!current.items.length) { status("No readable, untransformed trace.live.v1 items. Replay/simulation are outside this demo."); return; }
    startSelection();
  } catch (error) {
    if (session === current) { disconnect(); status(error.message, true); }
  }
});

select.addEventListener("change", startSelection);
function startSelection() {
  clearSelection();
  const currentSession = session;
  const item = currentSession?.items.find(i => String(i.viewport_item_id) === select.value);
  if (!item) return;
  const controller = new AbortController();
  const current = { stopped: false, stop };
  selection = current;
  let realtime, polling, scheduled, busy = false, again = false;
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
      const client = currentSession.auth.client;
      const rows = await loadLocations(client, item.viewport_item_id, controller.signal);
      if (!active()) return;
      const points = rows.filter(p => validLocation(p) && Number.isFinite(p.tgen)).sort((a, b) => a.tgen - b.tgen);
      map.draw(points, item.display_name || "Authorized trace sample", item.ranges);
      if (!points.length) map.clear();
      // Device-state failure must not discard authorized location history.
      try {
        const states = await loadDeviceState(client, item.viewport_item_id, controller.signal);
        if (!active()) return;
        const latest = states?.[0];
        // Do not display device identifiers, command responses or the complete payload.
        stateEl.textContent = latest ? "Device state at " + new Date(latest.tgen * 1000).toISOString()
          + "; battery: " + (latest.batt ?? "unknown") + "%; GSM: " + (latest.gsm_signal ?? "unknown")
          : "No authorized device state (location publication does not publish device state).";
      } catch {
        if (active()) stateEl.textContent = "Device state unavailable.";
      }
      if (active()) status(points.length + " authorized locations. 30-second polling active."
        + (currentSession.realtime ? " Realtime hints requested; see connection status." : " Realtime off."));
    } catch (error) {
      // Fail closed on read errors. Do not retain a stale private map.
      if (active()) { map.clear(); stateEl.textContent = ""; status(error.message, true); }
    } finally {
      busy = false;
      if (again && active()) { again = false; schedule(); }
    }
  }
  async function connectRealtime() {
    if (!currentSession.realtime) return;
    try {
      const bindings = await loadBindings(currentSession.auth.client, item.viewport_item_id, controller.signal);
      if (!active()) return;
      const token = await currentSession.auth.getToken();
      if (!active()) return;
      realtime = connectSignalRealtime({
        Centrifuge, url: currentSession.realtime, token, bindings,
        getToken: () => currentSession.auth.getToken(),
        onNotice: schedule,
        onStatus: message => { if (active()) realtimeEl.textContent = message; },
      });
    } catch {
      if (active()) realtimeEl.textContent = "Realtime setup unavailable; polling continues.";
    }
  }
  void refresh();
  polling = setInterval(() => { void refresh(); }, 30_000);
  void connectRealtime();
}
document.getElementById("disconnect").addEventListener("click", () => { disconnect(); status("Disconnected; local data cleared."); });
window.addEventListener("pagehide", disconnect);
