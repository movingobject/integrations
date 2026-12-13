# Validation and acceptance

## Implemented and checked locally

- `npm test`: 25 integration-client tests, including independent raw/signal contracts, lossless microsecond/bigint cursors, pagination guards, UTC windows, token exchange/lifecycle and realtime subscription isolation.
- Disposable PostgreSQL tests in the backend repo exercise the capability migrations twice for idempotency and development mirrors independently: raw scopes/sample ranges, legacy permissive-policy and anonymous-column/partition bypass prevention, no automatic grants, trace/raw/public isolation, exact keysets, typed state eligibility/projection and service-only live leases.
- Existing trace-batch and viewport device-state SQL regression suites pass.
- A real disposable Centrifugo v6 instance plus the actual updated Edge handler verifies initial allow/deny, server-side subscription refresh, revoked-subscription expiration and survival of unrelated subscriptions. All fixtures use loopback and synthetic data.
- Eight Deno authorization/claim/cache tests and the issuer HTTP compatibility/ownership tests pass; both Edge Functions type-check and Centrifugo configuration validates. Warm loopback benchmarks preserve two database calls per exchange and reduce cached subscription lookups to zero. No per-position work is added. Normal renewals run in a private co-located auth service rather than invoking a cloud function per subscription; high-fan-out auth CPU/memory and metadata miss rates still need review.
- MOUi's 229 model tests and production build pass with the raw-role/device-scope editor change.
- Browser fixtures exercise raw JSON/non-GPS retention/all-column opt-in/text safety/cleanup and direct signal discovery/history/state without viewport requests. Earlier viewport fixtures/public location checks also passed.
- JavaScript syntax, Markdown local links/casing and `git diff --check` are checked. Markdown prose remains one paragraph/list item per source line.

## Deployment status

The movingobject.co backend cutover completed on 2026-12-13. Raw-permission separation, direct signal RPCs, the hardened issuer and matching subscription/renewal runtime are deployed; obsolete ACL storage was retired after acceptance. Public location/state subscriptions, private/malformed denial, three-minute connection survival and post-renewal reload delivery were checked. Publication and telemetry records were not changed. Dedicated partner acceptance and any separate frontend asset rollout remain operator responsibilities.

Existing raw consumers need explicit reviewed `device_message_reader` grants, with intended object/device scopes and sample ranges. Old anonymous raw-location clients must use guarded signal APIs. Other installations retain their preceding access behavior until their own coordinated backend deployment; examples alone never upgrade permissions.

## Private partner acceptance still required

1. Review exact intended raw device/object scopes and sample ranges; do not blanket-upgrade trace readers.
2. Confirm the target installation has the reviewed backend/runtime and approved raw grants; if not, perform its coordinated cutover first and terminate old unlimited subscriptions. The movingobject.co backend is upgraded; deploying an example grants no additional rights.
3. Test with dedicated partner tokens from approved partner origins: raw-only/trace-only/viewport-only isolation, denied unrelated objects, outside-range samples and independent publications.
4. Verify token renewal/revocation, grant/publication changes while subscribed, lease/expiration grace, reconnect catch-up and fallback.
5. Audit effective deployed metadata/table privileges separately; these changes do not claim a complete RLS rewrite of every existing resource.
