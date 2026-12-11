# Security and privacy

## Public repository

No user tokens, service keys or partner records are needed in this repository. Project URLs and public publishable/anon keys are not secrets, but examples use placeholders to keep onboarding generic.

The earlier review scanned historical tracked blobs and publishable files for common credential patterns with no secret matches. This is not proof of absence of every possible secret; review staged changes and history before each public push. Keep private operational audits, credentials, personal records and unpatched-vulnerability details out of public issues.

## Backend deployment and isolation

- **Raw permission:** after the new migration, raw reads require `device_message.read`; `trace.read`, viewport metadata rights and public signal publication do not authorize raw messages. The `device_message_reader` role grants only this permission. No partner bindings are automatically copied; review existing raw consumers before cutover.
- **Direct signals:** guarded discovery/history enforce typed publication or active moving-object/global trace grants and sample-time bounds. Private raw-only readers do not gain private signal access.
- **Realtime:** a channel carries a whole typed signal, including delayed/corrected samples. The updated proxy denies range-limited private grants and revalidates short server-owned leases. Deploy its matching subscription-refresh configuration and terminate old unlimited subscriptions at cutover. Revocation is bounded by the lease plus broker refresh/expiration grace, not instantaneous.
- **Legacy installation warning:** checked-in new code does not prove deployment. Earlier raw/publication coupling and realtime behavior remain until the backend cutover is completed. Do not rely on the client examples to enforce this separation.
- **Viewport metadata:** existing snapshot/read contracts are retained, not a complete metadata-RLS hardening project. Names, links, source settings and arbitrary config can be visible to existing readers. Never put secrets in them.
- API tokens inherit their user's full authority, not a token-specific scope. Use separate least-privilege principals. The issuer now ignores caller-supplied custom claims and signs only server-owned authority; previously issued JWTs are not retroactively rewritten. Revoking a user API token blocks renewal, not already issued bearer JWTs; examples request 5-minute JWTs.
- Public location and device-state publication are independent. Do not publish a container to onboard one private partner.
- Client filters, obscure IDs/URLs, hidden items, selected columns and display ranges are not permission boundaries. No examples grant write/admin/publish privileges.

## Browser safeguards and exposure

- Tokens/JWTs remain in JS memory: no local/session storage, persisted Auth session or URL credentials. User-token inputs are masked and cleared after connecting.
- Reject secret/service-role keys. Use HTTPS/WSS, except loopback HTTP/WS for development.
- The raw example restores parsed identity/event/GPS/battery data; explicit all-column mode can return authorized packets, IP addresses, commands and event data. Treat its JSON panel as sensitive.
- The direct signal history API uses allowlisted typed projections. Older viewport APIs and existing realtime payloads retain their fields and can expose more device-state details/identifiers. Whole-feed authorization covers that complete payload; reload-only rendering does not hide network data. Do not assume identical field-level minimization between contracts.
- Text-only labels, popups and JSON do not execute data as HTML. Publication payloads trigger guarded reloads, not direct rendering.
- Identity/selection changes abort obsolete reads and close sockets. Read failures/Disconnect clear old displayed locations and raw JSON.
- Verify endpoints: a malicious URL entered into the form can receive the API token. Production deployments should allowlist trusted endpoints, use a strict CSP and bundle reviewed dependencies.
- Third-party CDN scripts can access credentials/data. Versions are pinned, but not vendored/SRI-protected. OSM tile providers see IP and requested map area; follow their [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) or use an approved private service.
- Precise location is personal data. Network captures, screenshots and downloaded copies can disclose it; authorized downloaded copies cannot be recalled.
- No analytics or telemetry logging is added. Demo full-window polling and row guards are not a production SLA/load-control solution.

## Local material

The ignored `tmp/` experiment contains local app/SQL material and is not a deployable artifact. Package only reviewed examples/shared assets, never the working directory wholesale, `.git/`, local settings, or private reports. `npm run serve` binds loopback and is development-only; ignored files can still be fetched if their URL is known.

Ignore rules do not remove tracked/historical secrets. If a real secret or personal dataset was committed, revoke/rotate credentials and assess history removal separately. Report sensitive findings privately to the operator.
