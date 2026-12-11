# Partner API and onboarding

## Authentication

The operator privately supplies the Supabase project HTTPS URL, a **public** publishable/legacy anon key, a dedicated least-privilege user API token, and optionally an approved Centrifugo URL/origin. Never use an operator/admin user's token for a partner.

```http
POST /functions/v1/api-token-manager
apikey: <PUBLIC_PROJECT_KEY>
Content-Type: application/json

{"action":"issue","apiToken":"<USER_API_TOKEN>","jwtExpiresInSeconds":300}
```

The response contains `jwt` (also available as legacy `access_token`) and `expires_in` (seconds). The JWT subject is the Supabase user UUID and its database role is `authenticated`. It inherits the user's permissions, not token-specific scopes. Caller custom claims are ignored; only server-owned authority is signed.

REST/RPC requests use `apikey: <PUBLIC_PROJECT_KEY>`, `Authorization: Bearer <USER_JWT>`, and `Accept-Profile: v03` / `Content-Profile: v03` as appropriate. The examples configure Supabase JS with `db.schema: "v03"` and an `accessToken` callback. This is not a Supabase Auth refresh-token session; do not fabricate one with `setSession`.

The helper requests 5-minute JWTs, renews before expiry, deduplicates concurrent exchanges and keeps secrets only in memory. A normal Supabase Auth session can instead supply its current JWT in a production integration. Restart connections on identity changes.

Some existing installations retain gateway JWT verification: a current legacy public anon JWT is then also needed in `Authorization: Bearer <ANON_JWT>` before the issue handler is reached. The helper supplies it when its public key is a legacy anon JWT. An `sb_publishable_...` key is not a JWT and is never sent as a bearer token. A publishable-key-only issue flow requires the operator to review the gateway configuration; the handler authenticates issuance by user API token and management actions by user JWT. A gateway rejection is not a reason to expose a service key.

## 1. Raw messages

Read the RLS-protected parent `v03.device_message`, never directly addressed partitions. The [raw example](../map-app-example/readme.md) supports parsed event/GPS/battery fields and explicit all-column inspection.

The new `device_message_reader` role carries only `device_message.read`. Bind it to:

- `moving_object` / moving-object ID: raw samples from temporally assigned devices, honoring sample-time grant ranges and exclusive assignment ends.
- `device` / exact device ID: authorized source samples even without a moving-object assignment.
- `global` / `*`: all devices within the grant's sample-time bounds; trusted administrative use only.

A global `system_admin` retains raw read access. `viewer`, `trace.read`, `device.read`, viewport rights and public location/state publication do **not** grant raw access after the migration. Raw reads require an authenticated principal; the former anonymous parent-table location projection is removed. No user/partner grants are automatically copied. Existing raw integrations require explicit reviewed rights at cutover.

Client filters and selected columns minimize a request but do not constrain the principal's backend authority.

## 2. Direct trace signals

```text
moving object + data container -> trace
                                  -> location.v1 signal
                                  -> device_state.v1 signal
```

A container is a physical storage hint, not a principal scope. Private signal reads require `trace.read` in moving-object scope (or an applicable global grant), plus the sample-time ranges. Public location and device-state publication remain independent. Direct reads do not need a viewport.

### Discovery

```js
await client.rpc("list_readable_trace_signals", {
  p_mo_id: null,             // optional exact moving-object filter
  p_after_signal_id: 0,
  p_limit: 100               // 1..200
});
// { signals: [{trace_signal_id, trace_id, signal_type, mo_id, can_subscribe}],
//   has_more, next_after_signal_id }
```

Only supported authorized location/state signals are returned. Historical-only readers can discover their signals even without live eligibility. Follow `next_after_signal_id` while `has_more`; it is not a sample cursor.

### Typed samples

```js
await client.rpc("get_trace_signal_samples", {
  p_trace_signal_id: 123,
  p_time_from: "2020-01-01T00:00:00Z",
  p_time_to: "2020-01-02T00:00:00Z",
  p_after_time: null,
  p_after_id: null,
  p_limit: 1000              // 1..1000
});
// { samples: [{sample_id, time_generated, tgen, td, data}],
//   has_more, next_cursor: {time_generated, sample_id} | null }
```

The request window is finite, at most 31 days, and **half-open [from,to)**. Existing grant intervals retain their inclusive bounds. Unknown/unreadable signals return the same empty page, not another table or a privileged fallback.

On the next page, send `next_cursor.time_generated` as `p_after_time` and `next_cursor.sample_id` as `p_after_id` **unchanged**. IDs are decimal strings; cursor timestamps retain six fractional digits. Do not round them through JS Number/Date. A scalar JSON page avoids PostgREST table-result row caps. Paging is not a snapshot during concurrent corrections.

`tgen` is Unix seconds UTC, possibly fractional; `td` is received minus generated time in seconds. Use `new Date(tgen * 1000)` for display, not for forwarding the exact cursor.

Location `data` contains an allowlisted projection of `lat`, `lon`, `alt`, `speed`, `course` and `observation_kind`. Coordinates are WGS84 degrees; altitude is metres, source GPS speed km/h, heading degrees. GPS and located checkpoint observations may share one signal; observations are not authoritative race results.

Device-state `data` contains allowlisted `batt`, `gsm_signal`, `satellite_ct`, `gps_status`, `last_seen` and `communication_status`. Device-state rows must also match a non-muted device assignment at their sample time. Raw command responses, arbitrary JSON and physical identifiers are not returned by this direct projection.

## 3. Viewport-backed selection

The [viewport reference](../trace-map-example/readme.md) discovers existing names, grouping, saved ranges and presentation config, then uses independently guarded item telemetry APIs. Read access is not management/edit permission.

| RPC | Arguments | Result |
| --- | --- | --- |
| `get_viewport_definition_snapshot` | `{p_url_path: "partner-map"}` | `{viewport, items, map_objects_revision}` or null |
| `get_viewport_item_signal_bindings` | `{viewport_item_id_param: 123}` | typed child signal bindings |
| `get_location_history_by_viewport_item` | `{viewport_item_id_param: 123, hwm: 0}` | authorized location rows |
| `get_latest_device_state_by_viewport_item` | `{viewport_item_id_param: 123}` | zero or one state row |
| `get_device_state_history_by_viewport_item` | `{viewport_item_id_param: 123}` | authorized state rows |

These existing APIs retain inclusive saved-item ranges and their existing projections. Paginate their table results with PostgREST ranges. `hwm` excludes equal/older generated timestamps, so incremental-only loads cannot discover old corrections/deletes. The direct signal API above has a separate exact keyset contract.

Viewport definitions are optional presentation data, not a new telemetry privilege. Existing backend metadata exposure still needs independent review; omitting an example does not stop callers using APIs their principal can already access.

## Centrifugo

Channels are `trace-signals:<trace_signal_id>`, not parent trace/object/device IDs. Use the same user JWT as the Centrifuge **connection token**, refreshed through `getToken`. Anonymous public-feed connections omit both options. Clients do not call the subscribe proxy or a subscription-token endpoint.

```js
// Synthetic examples, not partner data:
{ trace_signal_id: 123, tgen: 1700000000, trec: 1700000002, lat: 47.5, lon: 19.0 }
{ trace_signal_id: 123, event: "reload" }
```

Publications are reload hints in these examples. The existing realtime wire payload can contain more fields than the new direct-history projection (particularly device-state identifiers/status). Whole-feed approval covers the complete wire payload, not only the fields displayed here. No channel history/recovery is configured: reload guarded state after every (re)subscription and retain polling.

The updated subscribe/refresh proxy grants whole-feed access only to typed public publications or active unrestricted-sample-time `trace.read` bindings. Raw-only and range-limited private readers cannot subscribe to whole feeds. Permissions/publications are checked again through short server-owned leases, capped by grant/publication expiry. Revocation is not instantaneous; allow the lease and broker refresh/expiration grace. No client subscription-refresh token is needed.

`device_message.read` does not grant `raw_telemetry:*` diagnostics or publishing/admin rights.

## Operator checklist

1. Deploy the reviewed backend migrations before dependent examples. Review existing raw consumers and arrange explicit `device_message_reader` grants; the migration grants no partner identities and removes the old public/raw coupling.
2. Deploy updated Centrifugo authorization and `sub_refresh` configuration together. Existing open sockets must be disconnected/restarted at cutover so old unlimited subscriptions do not survive.
3. Use separate least-privilege partner principals. Grant `viewer` in moving-object scope for signals, and `device_message_reader` separately only where intended. Review sample-time ranges and current grant-validity bounds independently.
4. For viewport-backed integration, configure a dedicated partner viewport if useful. Never place secrets/internal notes in reader-visible metadata.
5. Review independent publications; do not publish entire containers merely to onboard one private partner.
6. Add the partner's exact browser origin to Centrifugo's allowed origins. Origins protect browsers, not authorization.
7. Test private/public/raw isolation, outside-range samples, token renewal, revocation during open sockets, reconnect and fallback from the actual partner origin.
