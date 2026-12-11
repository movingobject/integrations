# Three supported access levels

These are additive capabilities, not an automatic privilege ladder.

| Level | Partner receives | Authority | Trade-off |
| --- | --- | --- | --- |
| Raw messages | Parsed or all authorized device-message columns | Separate `device_message.read` | Source diagnostics and independent processing, but more protocol/identity/personal data |
| Trace signals | Authorized typed samples and signal-channel identities | `trace.read` or typed public publication | Independent applications with no viewport presentation dependency |
| Viewport-backed selection | Names, grouping, saved ranges and presentation metadata, plus independently authorized telemetry | Existing viewport-read contract plus signal authorization | Convenient reuse, but stronger configuration coupling and more context exposed |

## Raw and signal rights are separate

The new raw-permission migration seeds `device_message_reader` and adds `device_message.read` to `system_admin` only. It does not upgrade viewers, owners, operators or existing user bindings automatically. Device/moving-object scopes and sample-time ranges constrain raw reads. Trace/publication rights do not authorize the raw parent table after cutover, and raw-only grants do not authorize private trace samples.

This is backend enforcement, not a checkbox or selected-column convention. Existing installations retain their previous behavior until the operator deploys the migration and reviews legacy consumers.

## Signal-first integration

Use [signal-map-example](../signal-map-example/readme.md) for a partner-owned application. Its guarded discovery and sample RPCs use signal IDs and requested time windows directly, with bounded keyset pagination. It never requests a viewport roster, labels, config or styles. Partners provide their own presentation.

Location/state publication is independent. A shared whole-signal realtime feed is not a sample-range-filtered stream; restricted historical readers use guarded polling. Server-owned leases revalidate whole-feed access after the updated realtime deployment.

## Viewport convenience layer

Use [trace-map-example](../trace-map-example/readme.md) when reusing an existing curated map selection is useful. The snapshot returns viewport name/about/config and caller-readable item definitions: display/short names, object/trace references, grouping/order, saved ranges, source settings, transforms and config.

The snapshot does not contain telemetry samples or map-object geometry; it includes an overlay revision fingerprint. Those require separate authorized reads. This example does not request route/map-object overlays. Reading metadata does not grant management, uploads, edits, ownership or unrelated telemetry.

### Benefits

- Maintain the roster, labels and selected time ranges once for both MOUi and partners.
- Faster integration, without requiring the partner to embed your application.
- A dedicated partner viewport can reduce accidental coupling to your main public map.

### Trade-offs

- Configuration, labels, grouping and optional authorized routes make a similar map easier to recreate. Even signal-only access already lets a partner build another map; metadata mainly reduces assembly work.
- Receiving configuration is not receiving MOUi's implementation, write privileges, branding rights or licenses to third-party assets. Agree on attribution, redistribution, caching and retention explicitly.
- Names, image/link references and historical associations can reveal more than coordinates. Never store secrets/internal notes in reader-visible config.
- Viewport edits can change a partner's roster/ranges; internal driver/settings conventions become compatibility concerns.
- A dedicated viewport is not a telemetry authorization boundary. Legacy metadata visibility must still be audited separately.
- More readers increase query/stream/asset traffic. Use bounded windows/pages, appropriate polling and backoff.
- Removing documentation or hiding client controls cannot limit APIs the principal is already authorized to call.
