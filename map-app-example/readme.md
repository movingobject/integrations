# Raw device data example

Raw-message access is a retained integration option, not replaced by trace access.

From the repository root run `npm run serve`, then open <http://localhost:5173/map-app-example/>. Enter the operator-provided Supabase URL, public project key, user API token, and data container.

The token is exchanged by `api-token-manager` for a 5-minute authenticated JWT, renewed on demand. Queries use the RLS-protected **parent** `v03.device_message`, filtered by `data_container`. Do not query `device_message_<container>` partitions directly: their browser grants are revoked.

## Available reads

- **Newest GPS sample:** fetch a message with non-null coordinates and show it on the map when the coordinates are valid.
- **Last 1000 raw messages:** fetch the newest messages by generated time, including non-GPS events/heartbeats. All returned rows remain available in the expandable JSON panel; only valid GPS coordinates appear on the map.
- The default parsed projection restores device name, event, latitude/longitude, altitude, speed, satellites, GPS status and battery from the original example, plus device ID and receive time.
- Check **Include all raw columns** to request `.select("*")`, including authorized packet/protocol contents, IP addresses, commands and arbitrary event data. This is intentionally opt-in because it can disclose sensitive technical/personal information. Fields and row access still depend on backend grants/RLS.
- Optionally enter an exact **Device ID** filter. Client-side container/device filters and column choices narrow a request; they are not authorization boundaries.
- Points are not joined across devices. These are raw messages, not cleaned moving-object histories.
- Empty results do not prove the token has access; RLS can legitimately return zero rows.
- Disconnect/reload clears in-memory credentials, raw JSON and map data; no local/session storage is used. It does not revoke the token or previously issued JWTs.

## Authorization

After deployment of the new raw-permission migration, authenticated raw reads require **`device_message.read`**. The seeded **`device_message_reader`** role carries only that permission. Bind it to a moving object for temporally assigned samples, or to `device` with the exact device identifier for source data even without assignments. A trusted global raw grant covers all devices within its sample-time bounds. `system_admin` retains raw read access; viewers, trace readers and device-metadata readers are not upgraded automatically.

A moving-object-scoped raw grant does not reveal every device in a container: only assigned samples within the grant's ranges. Public location/state publication no longer grants any raw-message reads, and anonymous parent/partition grants are removed. Check effective deployed grants before onboarding. Existing raw integrations require explicit rights at cutover; this example grants none.

Raw and trace rights are now separately enforced by the new backend code; this requires deployment, not just changing examples. For viewport-independent high-level reads, see the [direct signal example](../signal-map-example/readme.md). See [access levels](../docs/access-levels.md).

The original API-key field is now actually exchanged and used; authentication and parent-table fixes are retained. See [API/authentication](../docs/api.md) and [security](../security.md).
