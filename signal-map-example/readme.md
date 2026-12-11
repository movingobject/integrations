# Direct trace-signal map

A standalone example for partner-owned maps and applications. It never fetches a viewport, item definitions, roster, styles, or MOUi configuration.

## Setup

1. Ask the operator to deploy the partner trace-signal read API, updated Centrifugo authorization and subscription-refresh configuration.
2. Obtain the Supabase URL/public project key and a dedicated partner user API token. Private signals require a moving-object-scoped `viewer`/`trace.read` grant; public signals can be read anonymously. Raw-message access is not required.
3. Run `npm run serve` from the repository root and open <http://localhost:5173/signal-map-example/>.
4. Optionally filter discovery by moving-object ID. Enter a UTC time window using ISO timestamps with `Z` or a numeric timezone offset. The API accepts a maximum 31-day window, with exclusive end.
5. Connect and select a readable location or device-state signal. The default window is the last 24 hours; old events need explicit historical dates.
6. For a live rolling window, check **Follow live**. For optional push notifications, enter the approved WebSocket URL and enable realtime. The operator must allow your exact browser origin.

## Data flow

- `list_readable_trace_signals` returns authorized signal/parent trace/object IDs, signal type and current whole-feed subscription eligibility. It contains no viewport names, roster or presentation settings.
- `get_trace_signal_samples` reads a typed signal directly, enforcing active grants, sample-time ranges and independent location/state publications.
- JSON pages have bounded limits and keyset cursors. The helper forwards bigint sample IDs and microsecond timestamps as **strings**, without lossy JavaScript Number/Date conversion.
- Location points draw a path/latest marker; state signals display their latest authorized sample as text. Device-state projections exclude raw command responses and physical identifiers. Polylines connect observed points; they are not proof of the route traveled between sparse samples.
- The demo reloads its complete requested window every 30 seconds. This catches old corrections/deletions and grant changes; the 10,000-row guard fails explicitly instead of showing a partial history.
- Centrifugo publications are validated reload hints, never directly rendered. Resubscription triggers a guarded reload because server history/recovery is not enabled.
- Identity/selection changes abort obsolete reads and close sockets. Disconnect/read errors clear displayed private data.

## Realtime boundary

A shared `trace-signals:<id>` channel is the **whole typed signal**, not a filtered historical interval. The updated server denies range-limited private principals, and rechecks permitted subscriptions with short server-owned leases. Public feeds and unrestricted sample-time trace grants may subscribe; a finite grant validity end caps the lease.

The realtime wire payload can contain more fields than the direct-history projection, including device-state identifiers/status; whole-feed approval includes that network data even though the demo only reloads guarded projections.

The server-side subscription refresh configuration must be deployed together with the authorization function. Revocation is bounded by the lease and Centrifugo refresh/expiration grace, not instantaneous. Before that deployment, do not assume the previous server's authorization is equivalent. When `can_subscribe` is false or WebSocket authorization fails, guarded polling still works.

Selection metadata is fetched on Connect; reconnect after grants/new signals change. A production integration should reconcile discovery periodically and implement request backoff/load controls. Keyset paging is not an immutable snapshot during corrections/deletes.

See [wire contracts](../docs/api.md), [access levels](../docs/access-levels.md) and [security](../security.md).
