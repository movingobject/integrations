import { rpc, readPages } from "../shared/client.mjs";

// A viewport item is the existing server-side trace/range selector, not a map renderer.
export const loadDefinition = (client, path, signal) =>
  rpc(client, "get_viewport_definition_snapshot", { p_url_path: path }, signal);

export const loadBindings = (client, itemId, signal) =>
  rpc(client, "get_viewport_item_signal_bindings", { viewport_item_id_param: itemId }, signal);

export const loadLocations = (client, itemId, signal) =>
  readPages(client, "get_location_history_by_viewport_item",
    { viewport_item_id_param: itemId, hwm: 0 }, signal);

export const loadDeviceState = (client, itemId, signal) =>
  rpc(client, "get_latest_device_state_by_viewport_item", { viewport_item_id_param: itemId }, signal);

export const loadDeviceStateHistory = (client, itemId, signal) =>
  readPages(client, "get_device_state_history_by_viewport_item", { viewport_item_id_param: itemId }, signal);

export function supportedItems(snapshot) {
  return (snapshot?.items ?? []).filter(item =>
    item.source_driver === "trace.live.v1" && !item.config?.hidden
    && (!item.client_transform_steps || item.client_transform_steps.length === 0));
}
