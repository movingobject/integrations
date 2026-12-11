import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
import { createPartnerClient } from "../shared/client.mjs";
import { createMap, status } from "../shared/map.mjs";
import { fetchRaw, rawLocations } from "./data.js";

const form = document.getElementById("connection-form");
const map = createMap();
const messagesEl = document.getElementById("raw-messages");
let connection, controller;
const buttons = ["fetch-location", "fetch-messages"].map(id => document.getElementById(id));

function disconnect() {
  controller?.abort();
  connection?.dispose();
  connection = null;
  map.clear();
  messagesEl.textContent = "";
  buttons.forEach(button => { button.disabled = true; });
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  disconnect();
  const current = new AbortController();
  controller = current;
  try {
    const values = new FormData(form);
    const container = values.get("data-container").trim();
    if (!/^[a-z0-9._-]+$/.test(container)) throw new Error("Invalid data container.");
    connection = createPartnerClient({
      url: values.get("supabase-url").trim(), publishableKey: values.get("supabase-key").trim(),
      apiToken: values.get("api-key"), createClient,
    });
    document.getElementById("api-key").value = "";
    const active = connection;
    await active.getToken();
    // Query the RLS-protected parent, never a directly addressed partition.
    const { error } = await active.client.from("device_message")
      .select("time_generated").eq("data_container", container).limit(1).abortSignal(current.signal);
    if (error) throw error;
    if (current.signal.aborted) return;
    active.container = container;
    buttons.forEach(button => { button.disabled = false; });
    status("Connected. Empty results may mean no authorized samples; connection is not a grant.");
  } catch (error) {
    if (!current.signal.aborted) { disconnect(); status(error.message, true); }
  }
});

buttons.forEach((button, index) => button.addEventListener("click", async () => {
  const active = connection;
  const signal = controller?.signal;
  if (!active) return;
  buttons.forEach(b => { b.disabled = true; });
  try {
    const rows = await fetchRaw(active.client, active.container, index ? 1000 : 1, signal, {
      allColumns: form.elements["all-columns"].checked,
      deviceId: form.elements["device-id"].value,
      gpsOnly: index === 0,
    });
    if (signal.aborted) return;
    const points = rawLocations(rows);
    const latest = points.at(-1);
    const label = latest ? [latest.device_name || latest.device_id || "Raw device sample",
      latest.time_generated, latest.event, latest.battery_percentage == null ? null : "Battery: " + latest.battery_percentage + "%"]
      .filter(Boolean).join(" · ") : "";
    map.clear();
    map.draw(points, label, [], false);
    // Raw data is intentionally available for inspection, never interpreted as HTML.
    messagesEl.textContent = JSON.stringify(rows, null, 2);
    status(rows.length ? "Showing " + rows.length + " raw messages; " + points.length + " valid GPS positions. Non-GPS messages remain in the JSON." : "No authorized messages returned.");
  } catch (error) {
    if (!signal.aborted) { map.clear(); messagesEl.textContent = ""; status(error.message, true); }
  } finally {
    if (!signal.aborted) buttons.forEach(b => { b.disabled = false; });
  }
}));
document.getElementById("disconnect").addEventListener("click", () => { disconnect(); status("Disconnected; local map and raw messages cleared."); });
window.addEventListener("pagehide", disconnect);
