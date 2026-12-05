# Security policy

Tabir exists so that AI agents can read Cloudflare without holding a Cloudflare token. A report that shows an agent, the
host or the repository getting hold of a sealed token, or an agent calling a contract function its grant does not
allow, is the most useful report we can receive.

## Reporting a vulnerability

Use [private vulnerability reporting](https://github.com/aimanmalib/tabir/security/advisories/new). It reaches only the
maintainer. Please don't open a public issue, and don't include real tokens, zone names or IP addresses in the report.

## In scope

- The `tabir-cf` contract: its path allowlist, input checks, purge zone list and error messages.
- The `tabir` CLI: sealing (`tabir rahsia meterai`), the token scan (`tabir periksa-rahsia`) and how agent keys are stored.
- The posture guard and the `siasat` triage agent, including prompt injection through DNS record content.
- The dashboard generator, which must never publish a zone name, IP address or record content.

## Out of scope

- The Terminal 3 network, TEE and SDK themselves. Please report those to Terminal 3.
- Cloudflare's API.
- Findings that need the owner's tenant key or an agent key already in an attacker's hands.

## Supported versions

Only the latest release on `main` receives fixes.
