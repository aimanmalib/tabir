# 0016. Outside users run their own tenant, not a seat in ours

- Status: accepted
- Date: 2026-12-18

## Context

A second person could use Tabir in two ways: run their own install, or join
our Terminal 3 organisation as a member. As a member, the tenant would add
them with `addOrganisationMember`, fund them with `fundAgent`, and grant
`cf-baca` on a secret named for them (`cf_<member>`). That only makes sense
if the member can seal their Cloudflare token so that we, the tenant, cannot
read it. Otherwise we would be asking people to hand us a token, which is the
exact thing Tabir exists to stop.

We checked the Terminal 3 docs (`docs.terminal3.io/llms-full.txt`, read on
2026-12-18) and the SDK we pin (`@terminal3/t3n-sdk` 5.40.0, `index.d.ts`):

- Sealed values live in a tenant map, `z:<tid>:secrets`. The map belongs to
  the tenant.
- The map owner can write any entry through the control plane
  (`map-entry-set`) and read any entry back (`tenant.maps.entryGet`,
  `map-entry-get`). The map's `readers`/`writers` lists limit contracts, not
  the owner. The docs say it directly: a contract-only map "is not
  tamper-proof against its own owner".
- A contract could store a value a member sends it, under the member's DID.
  The tenant can still read that entry, and can register a new contract
  version that sends it somewhere else.
- The one place where the host fills in a member's own data without the
  contract or tenant seeing it is `http-with-placeholders`. It only fills
  fields from the user profile schema (name, date of birth, verified email
  and similar). There is no field for an API token.
- `{{secret.<name>}}` markers in the `outbox` interface are tenant secrets,
  need operator opt-in, and are sent after the call commits, so a read could
  not return its answer.

So a member cannot seal a secret that the tenant cannot see.

## Decision

- No `tabir ahli` command and no "Try Tabir on your Cloudflare" member page.
- Outside users run their own install with their own tenant. Their tokens
  stay in their tenant, and we never see them. The README section "Run it on
  your own tenant" and the dashboard FAQ already say this.
- The README limitation "Single tenant" now says why: a member's token would
  be readable by the tenant that owns the map.
- No recruiting post for member seats, since there is no member flow to
  offer.

## Consequences

- Every user count on the dashboard and in the submission is our own tenant
  and its four agents. We do not claim outside users.
- If Terminal 3 adds per-member sealed storage (a map the tenant cannot
  read, or profile fields for secrets), the member flow above becomes safe.
  This decision would then be replaced by a new one, with a test that
  mocks `addOrganisationMember`, `fundAgent` and the scoped grant.
