# Validation and acceptance

## Implemented and checked locally

- `npm test`: 25 integration-client tests, including independent raw/signal contracts, lossless microsecond/bigint cursors, pagination guards, UTC windows, token exchange/lifecycle and realtime subscription isolation.
- Disposable PostgreSQL tests in the backend repo exercise both new migrations twice for idempotency and development mirrors independently: raw scopes/sample ranges, legacy permissive-policy and anonymous-column/partition bypass prevention, no automatic grants, trace/raw/public isolation, exact keysets, typed state eligibility/projection and service-only live leases.
- Existing trace-batch and viewport device-state SQL regression suites pass.
- A real disposable Centrifugo v6 instance plus the actual updated Edge handler verifies initial allow/deny, server-side subscription refresh, revoked-subscription expiration and survival of unrelated subscriptions. All fixtures use loopback and synthetic data.
- Eight Deno authorization/claim/cache tests and the issuer HTTP compatibility/ownership tests pass; both Edge Functions type-check and Centrifugo configuration validates. Warm loopback benchmarks preserve two database calls per exchange and reduce cached subscription lookups to zero. No per-position work is added; high-fan-out renewal invocation budgets still need review.
- MOUi's 225 existing model tests and production build pass with the raw-role/device-scope editor change.
- Browser fixtures exercise raw JSON/non-GPS retention/all-column opt-in/text safety/cleanup and direct signal discovery/history/state without viewport requests. Earlier viewport fixtures/public location checks also passed.
- JavaScript syntax, Markdown local links/casing and `git diff --check` are checked. Markdown prose remains one paragraph/list item per source line.

## Deployment status

The linked pre-change migration history was up to date. The current dry run lists authentication-only hardening followed by two partner migrations, all still pending. **The API issuer's claim-hardening/compatibility fix is deployed independently; realtime authorization/configuration, partner migrations and UI changes are not deployed.** No partner bindings, publications or telemetry were changed. Realtime activation requires coordinated broker refresh configuration/restart, not just uploading its Edge Function.

Existing raw consumers need explicit reviewed `device_message_reader` grants at cutover. Old anonymous raw-location clients must use the guarded signal APIs after the raw policy migration. Old installations retain their preceding access behavior until deployment; new direct RPCs will be missing before then.

## Private partner acceptance still required

1. Review exact intended raw device/object scopes and sample ranges; do not blanket-upgrade trace readers.
2. Deploy the reviewed backend migrations, realtime handler/configuration and UI together with the agreed raw-grant cutover. Terminate old unlimited subscriptions.
3. Test with dedicated partner tokens from approved partner origins: raw-only/trace-only/viewport-only isolation, denied unrelated objects, outside-range samples and independent publications.
4. Verify token renewal/revocation, grant/publication changes while subscribed, lease/expiration grace, reconnect catch-up and fallback.
5. Audit effective deployed metadata/table privileges separately; these changes do not claim a complete RLS rewrite of every existing resource.
