# movingobject.co integration

Three supported integration levels for [movingobject.co](https://movingobject.co). Supabase supplies identity and guarded persisted reads; Centrifugo supplies live trace-signal notifications.

| Level | Example | Contract |
| --- | --- | --- |
| Raw messages | [map-app-example](map-app-example/readme.md) | `device_message.read`, parsed or all authorized raw columns |
| Trace signals — recommended for independent apps | [signal-map-example](signal-map-example/readme.md) | `trace.read` or typed public publication, direct signal discovery/history, optional Centrifugo |
| Viewport-backed map selection | [trace-map-example](trace-map-example/readme.md) | Existing viewport definitions/item histories plus independent telemetry authorization |

These are additive capabilities, not an automatic privilege ladder. Raw-only access does not grant trace history; trace access does not grant raw messages. Viewport visibility alone does not grant private telemetry. See [access levels and trade-offs](docs/access-levels.md).

## Documentation

- [Data model](docs/data-model.md) — moving objects, devices, containers, traces, typed signals, samples and viewports.
- [Access levels and trade-offs](docs/access-levels.md) — choosing raw, signal-first or viewport-backed integration.
- [API and onboarding](docs/api.md) — authentication, discovery, history, pagination and realtime contracts.
- [Validation and acceptance](docs/validation.md) — local checks, deployment status and partner acceptance checklist.
- [Security and privacy](security.md) — permissions, credential handling and data exposure.

The example-specific setup guides are linked in the integration table above.

## Run

Node 18+ for tests; Python 3 for the static server. No install/build step.

```sh
npm test
npm run serve
```

Open <http://localhost:5173/map-app-example/>, <http://localhost:5173/signal-map-example/> or <http://localhost:5173/trace-map-example/>. Serve **this repository root**, not an example subdirectory; shared modules need it. Do not use `file://`. Version-pinned CDN dependencies require internet access.

Obtain the project's Supabase URL, public publishable/anon key, and a dedicated partner user API token privately from the operator. Public keys are not secrets or data permissions. Anonymous access is supported only for explicitly public trace signals. Never commit user tokens or include them in a public site's bundled JavaScript.

## Backend deployment prerequisite

The movingobject.co backend upgrade was completed on 2026-12-13: separate raw permissions, guarded direct signal reads and server-revalidated realtime are active. Other installations still need the matching backend migrations/runtime. Existing raw consumers require explicit approved raw grants; signal or publication rights do not grant raw access. The examples do not deploy, grant rights, publish data, or retry denied reads using stronger credentials.

Read [API/onboarding](docs/api.md), [validation/acceptance](docs/validation.md), and [security/privacy](security.md) before sharing or deploying.
