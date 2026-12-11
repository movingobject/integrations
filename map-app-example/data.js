import { validLocation } from "../shared/client.mjs";

// Parsed raw-message fields from the original example, plus source identity/receive time.
export const RAW_MESSAGE_FIELDS = "time_generated,time_received,device_id,device_name,event,latitude,longitude,altitude,speed,satellite_ct,gps_status,battery_percentage";

export async function fetchRaw(client, container, limit, signal, {
  allColumns = false, deviceId = "", gpsOnly = false,
} = {}) {
  // Both projections use the same parent-table RLS. Selecting fewer columns is
  // data minimization, NOT a restriction on what this principal is allowed to read.
  let query = client.from("device_message")
    .select(allColumns ? "*" : RAW_MESSAGE_FIELDS)
    .eq("data_container", container);
  if (deviceId.trim()) query = query.eq("device_id", deviceId.trim());
  if (gpsOnly) query = query.not("latitude", "is", null).not("longitude", "is", null);
  query = query.order("time_generated", { ascending: false, nullsFirst: false }).limit(limit);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  if (error) throw error;
  // Preserve every returned message, including heartbeat/state rows with no GPS.
  return data ?? [];
}

export function rawLocations(rows) {
  return rows.map(row => ({ ...row, lat: row.latitude, lon: row.longitude }))
    .filter(validLocation).reverse();
}
