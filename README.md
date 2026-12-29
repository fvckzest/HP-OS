# HP-OS

HP-OS is a shared operations engine for LMNL-built websites. Its current work covers Events and ticketing.

## Make a first request

1. Start the local API with the setup below. Use a test Site key on the server.
2. Set `HPOS_SITE_API_KEY` in the shell. Run `pnpm sdk:build` and `node examples/first-request.mjs`. The example lists up to five current Events. An empty list is a successful response.
3. Import [OpenAPI 3.1](public/openapi.json) into your API tool. The local API serves it at [openapi.json](http://127.0.0.1:3000/openapi.json). See the [API reference](https://app.notion.com/p/42e13b64432b81d5bdf2d24d3fbeca3c) for the TypeScript client, retries and pagination.

## Find a guide

| Need | Source |
| --- | --- |
| Customer organization, Site data separation, payment connections, and Site payment execution | [Ownership](https://app.notion.com/p/42d13b64432b81e89098f73f06e11732) |
| Meanings and relationships of event and ticketing terms | [Domain language](https://app.notion.com/p/42d13b64432b810e9151dd4fc169c22c) |
| Event rules | [Events](https://app.notion.com/p/42e13b64432b811682fafefd8a2fd02c) |
| Ticketing rules | [Ticketing](https://app.notion.com/p/42e13b64432b817a99eac768be6384b1) |
| API components, endpoints, fields, and data formats at a glance | [API reference](https://app.notion.com/p/42e13b64432b81d5bdf2d24d3fbeca3c) |
| Exact Site-to-HP-OS request, response, permission, and error rules | [API contract](https://app.notion.com/p/42e13b64432b8171a0dbea158e718218) |
| Agreed first-release language, hosting, and database approach | [Technology](https://app.notion.com/p/42e13b64432b81cc8608c76afd0ca434) |
| Environment variables, local setup, and verification | [Local development and verification](https://app.notion.com/p/42e13b64432b81cdaacae411680c24fd) |
| Required LMNL release evidence and cutover procedure | [Release and cutover](https://app.notion.com/p/42e13b64432b812398eacf33b5bea41b) |
| Current questions and work | [Open issues](https://github.com/fvckzest/HP-OS/issues?q=is%3Aissue%20is%3Aopen) · [Original plan](https://github.com/fvckzest/HP-OS/issues/1) |
| Dated source evidence | [Research](https://app.notion.com/p/42e13b64432b8117863be525b29eaa4f) |
| Local recovery and private-access evidence boundary | [Recovery evidence](https://app.notion.com/p/42e13b64432b8133b78be9c97d2bd52c) |
| Planned API and workflow test coverage | [API workflow testing coverage research](https://app.notion.com/p/42e13b64432b81c49075fa26d3fbe49e) |
| Initial LMNL legacy data and dependency inventory | [LMNL data inventory](https://app.notion.com/p/42e13b64432b81d4a421c7d311b82a97) |

Use [Notion](https://app.notion.com/p/42c13b64432b809dba34d2cddcbe25c7) for current guidance. See [AGENTS.md](AGENTS.md#verify-every-change) before editing. Keep application files, tools, setup and agent instructions here.

## Current development boundary

Repository-wide, LMNL implementation and integration, hosted and external-provider/email/Wallet/device verification, and release/cutover proof are deferred until the user explicitly declares the cutover window. They are not blockers to closing an HP-OS implementation issue after its HP-OS behavior, local verification, and documentation are complete. Prepared LMNL pull requests remain Draft and unmerged. The [release and cutover procedure](docs/release-and-cutover.md) records the later release evidence.

## Run locally

Check `git status -sb` and `git log -1 --oneline`. Use `pnpm local` for the local stack. `pnpm dev` uses the configured database, which can be hosted. Check the database target before starting the app or `pnpm worker:local`. The scheduler calls the local app.

First install Node.js 22.6 or later and below 25, pnpm 12.18.0, and a running Docker-compatible container service with a local Unix socket. The Supabase local stack uses Docker and must stay on the local machine. The hosted API uses Node.js 24.

For a Codex HP-OS worktree, set the project's setup script to `sh scripts/codex-setup.sh`. It installs the API and HP-OS website dependencies from their lockfiles and reports local ecosystem prerequisites. Leave the cleanup script empty: local database services and their persistent data may be shared with other work. The setup does not copy local environment files or change other repositories.

### Start the API

```sh
pnpm install
pnpm local
```

- `pnpm local` starts PostgreSQL and Supabase Studio. It checks published ports on the dedicated `hpos-loopback` Docker network before applying pending migrations. It verifies the operational schema and serves the API at `http://127.0.0.1:3000`. The CLI prints the Studio URL.
- Stop the app with Ctrl+C. Use `pnpm local:stop` to stop services and keep the data. Stop an older stack that exposes non-local ports before restarting. Local commands disable CLI telemetry and keep runtime files in the ignored `.local-supabase-home/` directory.
- Run `pnpm operator help` for persistent setup. The default database is local. Use operator-defined `ref:` aliases for payment accounts and locations. HP-OS rejects other values so credentials stay on the Site backend.
- The key command shows each Site API key once. Store it on the Site server, for example as `HPOS_SITE_API_KEY` in `.env.local`. Never put it in browser code.

### Locate the LMNL checkout

The repositories have separate worktrees, dependencies and private settings. Run `sh scripts/ecosystem-status.sh` to locate both checkouts and check Docker. Set `LMNL_LOCAL_DIRECTORY` if LMNL is outside the usual location.

Use the [LMNL v3.5 setup guide](https://github.com/fvckzest/LMNL/blob/v3.5/README.md) for dependencies and the staff startup command (`cd ../LMNL.ART && pnpm staff:local` for sibling checkouts). That command starts separate staff services and a database. LMNL can start HP-OS when `HPOS_API_BASE_URL` is `http://127.0.0.1:3000` and the port is free. Set `HPOS_LOCAL_DIRECTORY` in LMNL to the absolute worktree path from the status command. Check any existing process on port 3000. LMNL can reuse a different checkout. Avoid competing migrations and duplicate servers on fixed ports. Integration checks remain deferred.

### Provider checks deferred until cutover

For platform account checks, put the Stripe sandbox secret or restricted key in `STRIPE_SECRET_KEY` and the HP-OS Square application's sandbox access token in `SQUARE_SANDBOX_ACCESS_TOKEN` in the ignored `.env.local` file. Optionally set `SQUARE_SANDBOX_LOCATION_ID` to check that a location is active. Run `pnpm check:platform-sandboxes`; it makes read-only requests to the providers and does not print keys. It accepts only Stripe test keys and uses the Square Sandbox endpoint. A successful check does not establish the Square application's owner, seller authorization, checkout, or platform-fee settlement. Site and seller credentials remain separate. Do not copy live credentials into these sandbox settings.

### Choose a local check

Before `pnpm test`, stop the development app with Ctrl+C. Keep the local database running. The test starts its own Next.js server in this checkout.

| Question | Command |
| --- | --- |
| Are local documentation links, versions and commands valid? | `node scripts/check-docs.mjs` |
| Do provisioning and Site isolation work? | `pnpm test` |
| Do Events, checkout and Admission work? | `pnpm verify:events` |
| Are group Tickets and Wallet data correct? | `pnpm verify:group-wallet` |
| Are Ticket numbers correct? | `pnpm verify:ticket-numbers` |
| Are fee reports and past connections correct? | `pnpm verify:fees`, `pnpm verify:historical-connections` |
| Can jobs and recovery resume? | `pnpm verify:notifications`, `pnpm verify:recovery` |
| How many database calls does a notification claim use? | `pnpm benchmark:claims` |
| Does the local scheduler stop at its limits? | `node --test scripts/process-backlog.test.mjs` |
| Are private purchases restricted? | `pnpm verify:private-access` |
| Are requests and errors handled correctly? | `pnpm verify:http-request`, `pnpm verify:diagnostics` |
| Do the generated files match the API and pass client tests? | `pnpm api:check` |
| Do the HTTP responses match the contract? | `pnpm verify:contract` on a disposable local database |
| Is the local database available and is work pending? | `pnpm health:local` |
| Do types and the build pass? | `pnpm typecheck`, `pnpm build` |

After a contract change, run `pnpm api:generate` and review the generated specification and client together. The HTTP suites start their own servers and exercise recovery across Sites. Use a disposable database. Ticket numbers can advance during tests.

Run `node --test scripts/local-network.test.mjs` to check port bindings and the benchmark database restriction without a running stack.

<details>
<summary>Local test coverage and cleanup</summary>

`pnpm test` verifies the local PostgreSQL schema, confirms the generated Supabase Data API is disabled, and checks operator provisioning, connection eligibility evidence, Organization pilot-fee setup, Site isolation, shared connections, Site-wide request limits, key authentication, rotation, and revocation through HTTP. It removes the synthetic Organization records it creates.

`pnpm verify:events` checks Event drafts, sales controls against actual Reservations, preserved purchase terms after Event edits, restored availability after Reservation release, public discovery, explicit checkout pricing, quote and Order retries, payment-attempt idempotency, safe provider closure and replacement rules, verified payment reports, interrupted and retried Ticket issuance, buyer Order/Ticket access, lost-email recovery and revocation, verified delivery-email correction, current-email staff lookup, preserved corrected Buyer profile and attendee field, stale claimed recovery-link rejection, manual Ticket lookup, Admission eligibility and rejection precedence, same-key replay, concurrent scans, and last-capacity protection against synthetic local data.

`pnpm verify:group-wallet` runs the focused Issue #125 HTTP/PostgreSQL regression suite for public quantities 1, 2, and 8; scaled pricing, accepted terms, and Reservations; interrupted and duplicate-safe complete issuance; per-Ticket page, Wallet, and one-time Admission behavior; capacity races; private one-Ticket checkout; Site-isolated Wallet reads; pass-visible Event changes, Admission, cancellation, archival, and full-refund Wallet versions; and the exclusion of partial-refund, email-correction, and clock-only Wallet work. It cleans every synthetic Site and Organization on success or failure.

`pnpm verify:recovery` covers the combined HP-OS recovery state and restart-safe local processing.

`pnpm verify:private-access` covers private Event requests, approval decisions and tokens, approved-attendee preservation, private checkout, and one-purchase fencing.

`pnpm verify:historical-connections` checks replacement connection assignment, frozen historical mapping and provider references, historical refund reporting, application process restart visibility, and cross-Site rejection against synthetic local data.

`pnpm verify:diagnostics` starts short-lived local Next.js servers and invokes the actual `/v1` and scheduled routes to check response/log correlation, redaction, and the `500` versus `503` failure contract. `pnpm typecheck` checks TypeScript; `pnpm build` creates the production build. These local commands do not prove LMNL, provider, email, Wallet/device, hosted, or cutover behavior; see the [local recovery and private-access evidence](https://app.notion.com/p/42e13b64432b8133b78be9c97d2bd52c).

</details>

`pnpm benchmark:claims` measures local claims of 1, 10, 50 and 100 synthetic jobs. It rolls back the test data. See [Research](https://app.notion.com/p/42e13b64432b8117863be525b29eaa4f) for the test conditions and results.

`pnpm benchmark:events` requires the default local database and consumes global Ticket numbers even after cleanup. It measures the supported 1,000 paid Order and 8,000 issued Ticket Event fan-out target, including mutation duration, the harness-held Event-lock interval, checkout and claim overlap, rollback, retries, and job counts. It uses synthetic local data and removes its fixture after the run.


Event, quote, unpaid Order, payment-attempt state transitions, verified payment reports, Ticket issuance recovery, Reservation-backed sales controls, and Admissions have local PostgreSQL API coverage. Prepared LMNL checkout work remains Draft; HP-OS local checks do not call Square. Physical-device scan behavior, hosted LMNL behavior, live checkout, and actual fee settlement are deferred repository-wide as later release proof, not as HP-OS issue-closure gates. Local PostgreSQL checks do not establish hosted database, provider, device, or production readiness. The 10% Organization pilot-fee value must be configured explicitly; tax and buyer-fee inputs must also be explicit before a quote is available.

Next.js manages `next-env.d.ts` and the `.next/` directory locally; both are excluded from Git so generated development and build changes do not block pulls. `pnpm typecheck` runs `next typegen` before TypeScript checking, which regenerates the required definitions even in a fresh checkout. Keep `next-env.d.ts` in `tsconfig.json` so TypeScript can load those definitions.

## Repository layout

The public HP-OS website lives in `web/` as a separate Next.js application. Run it locally with `pnpm --dir web dev` and open `http://127.0.0.1:3100`. For a separate deployment, set the deployment project root to `web/`. The HP-OS API remains in the repository root.

Keep the website project free of API credentials and scheduled jobs. Only the separate API project uses [the recovery schedule](vercel.ts). Set `HPOS_DATABASE_URL` and `CRON_SECRET` there. Before release, verify that the API runs recovery every minute and that the website has no scheduled jobs. See [deployment preparation](https://app.notion.com/p/42d13b64432b81108de0efe098c392ad).

The API and website have separate dependency lockfiles. After dependency changes, run `pnpm audit --prod` at the repository root and in `web/` to check each production dependency set.

Application code lives in `src/`: `src/app/` contains Next.js pages and routes, and `src/server/` contains HP-OS server logic. The `@/` import alias points to `src/`. Operational commands and verification scripts live in `scripts/`; database configuration and migrations live in `supabase/`. During the documentation migration, `docs/` retains repository guidance that must be checked against Notion.

Tool configuration, dependency files, `README.md`, and `AGENTS.md` remain at the root. Generated TypeScript cache data lives in `.next/cache/`. macOS `.DS_Store` metadata is excluded from Git.

## Decision history

GitHub resolution comments preserve the full discussion. Dated research records evidence only.

[Issue #9](https://github.com/fvckzest/HP-OS/issues/9) settles data separation and payment execution: provider credentials and calls remain on Site backends; HP-OS owns operational records, authoritative amounts, connection assignments, and fee terms. The detailed rules are in [Ownership](docs/ownership.md#data-separation-and-payment-execution). Provider integration and fee settlement remain unverified.

[Issue #10](https://github.com/fvckzest/HP-OS/issues/10) defines the first API contract. Its settled credential boundary is that HP-OS retains no Site or organization external service credentials; Site backends execute credential-dependent integrations, including Apple Wallet signing. See [external service credentials](docs/ownership.md#external-service-credentials) and the [API contract](docs/api/api.md).

## Keep the guidance current

Write Notion guides in [ASD-STE100 Simplified Technical English](https://www.asd-ste100.org/). Update the relevant guide when a decision settles or behavior changes. Update this README when setup or navigation changes. Keep repository documents until you verify their content and links in Notion.

[Retained documents](docs/) include the [LMNL jobs research](docs/research/lmnl-event-ticketing-jobs.md).
