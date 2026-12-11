# Viewport-backed trace reference (optional)

A standalone Leaflet example, not an embedded MOUi viewport. The same API can feed Mapbox, OpenLayers, a mobile app, or a partner's own backend.

This supported convenience layer uses existing **viewport-item** read APIs and reader-visible presentation metadata. For direct signal-ID history without a viewport, use [signal-map-example](../signal-map-example/readme.md). See [access levels and trade-offs](../docs/access-levels.md). This example creates no grants or backend permissions.

## Setup

1. Ask the operator for a dedicated Supabase principal and user API token (or use explicitly public location publications without a user token).
2. The operator configures a viewport with `trace.live.v1` items bound to the desired parent traces, saved sample-time ranges, and moving-object read grants. Viewport ownership/viewer metadata grants alone are not telemetry permission.
3. Run `npm run serve` **from the repository root** and open <http://localhost:5173/trace-map-example/>.
4. Enter the Supabase URL, public project key, API token, and viewport's URL path (no leading slash). Select a readable live item.
5. For realtime, first read the warning below, arrange an allowed browser origin with the operator, enter the approved `wss://.../connection/websocket` endpoint, and explicitly check **Enable realtime**.

## What it demonstrates

- Discover caller-readable trace selections with `get_viewport_definition_snapshot`.
- An item binds a parent `source_trace_id`; resolve typed child IDs through `get_viewport_item_signal_bindings`, never assume trace ID = signal ID.
- Paginate guarded location history (`hwm: 0`), render the path and latest marker. Saved disjoint intervals are not joined by a line.
- Read latest authorized device state independently; missing state does not hide locations. `api.mjs` also exports paginated device-state history for custom integrations.
- Subscribe to separate `trace-signals:<trace_signal_id>` location/device-state channels with the same refreshed Supabase user JWT (or anonymous connections for explicitly public signals). The demo isolates the two signal sockets: a proxy denial can disconnect a whole socket, so denied device state must not interrupt authorized locations.
- Treat publications as reload hints; both normal `tgen` messages and coordinate-free `event: "reload"` notices trigger a coalesced guarded reload. Raw publication payloads are **never** rendered or logged.
- Reload after (re)subscription, and poll every 30 seconds even if WebSocket setup fails. Centrifugo history/recovery is not enabled.
- Abort pending reads and disconnect old subscriptions on item/identity changes. Clear private map data on read errors and Disconnect.

## Important realtime limitation

**Disabled by default.** Realtime is a **whole-signal feed**, not a viewport-range feed. The updated server denies range-limited private grants and revalidates short server-owned leases through its subscription-refresh proxy. Deploy the migrations, Edge Function and matching Centrifugo configuration together; old installations do not acquire this behavior automatically.

Only enable realtime for an operator-approved whole feed or an intentionally public signal. Client filtering and saved viewport ranges cannot filter channel contents. Restricted grants use guarded polling only. Revocation is bounded by the lease plus broker refresh/expiration grace; terminate old unlimited subscriptions at cutover.

## Deliberate scope limits

One selected live trace at a time; no replay/simulation, client transforms, route overlays, or MOUi styles. Items with client transform steps are excluded, rather than silently rendering an incorrect transformed trace.

Complete history is reloaded to handle old corrections/deletes and authorization changes, with a 10,000-row demo guard (explicit error, never silent truncation). Use operator-configured narrower saved item ranges for large events. Pagination is not an atomic database snapshot; concurrent ingestion can move offset pages. Polling refreshes samples, not viewport definitions/ranges: reconnect after an operator changes definitions. For production, reconcile definitions periodically, bound query volume, add rate limits/backoff, and implement server-supported snapshot/keyset pagination before claiming gap-free historical exports.

See [wire contracts/onboarding](../docs/api.md) and [security review](../security.md).
