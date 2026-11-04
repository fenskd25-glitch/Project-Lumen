# Project Lumen

Project Lumen is a source-first toolkit for an event-driven desktop companion. It separates event intake, authorization, activity state, memory provenance, observability, and presentation.

This review distribution contains reusable source components and an SDK patch. It is not a preconfigured desktop application: host composition, accounts, credentials, models, and persistent state are not supplied.

## Components

| Directory | Responsibility |
| --- | --- |
| `src/core` | Attention, identity contracts, activity state, and workflow validation |
| `src/trusted-memory` | Controlled session and memory-source adapters |
| `src/episodes` | Evidence-backed task episode construction |
| `src/lifecycle` | Native schedule integration and explicit approval binding |
| `src/observability` | Request-scoped spans and model-usage accounting |
| `src/desktop` | Selected browser presentation and Windows integration components |
| `patches` | Deferred-tool projection correction for the documented SDK version |

## Review locally

Use Node.js 24 or later. The focused synthetic tests do not require accounts, API keys, model calls, or a running desktop.

```sh
npm test
```

The release audit requires a locally managed privacy policy. Keep this policy outside the source tree and do not commit it.

```sh
node tools/release-audit.mjs --policy <local-policy-file>
```

The packaging script uses an explicit PASS manifest and performs a second audit on the extracted archive. See [release rules](docs/development/releasing.md).

## Status

Source inclusion, component tests, host integration, and deployment are separate states. This distribution only reports its own checks in [acceptance](docs/acceptance/README.md); it does not ship raw interaction records or claim a public installation has been accepted.

## Models and identity

No character identity, persona, memory database, Live2D model, texture, screenshot, sticker, or audio asset is included. Supply independently licensed assets and an explicit runtime configuration when building a host integration.

## License

Retain the upstream copyright and license notices. The root MIT license covers the applicable code lineage; dependency and asset terms are separate. See [third-party notices](THIRD_PARTY_NOTICES.md).
