# HP-OS

HP-OS is a shared operations engine for LMNL-built websites. Its current work covers Events and ticketing.

## Documentation

Maintain HP-OS documentation in [Notion](https://app.notion.com/p/42c13b64432b809dba34d2cddcbe25c7). Write Notion documentation concisely in [ASD-STE100 Simplified Technical English](https://www.asd-ste100.org/). Keep application files, tool files, essential setup instructions, and agent instructions in the repository. Keep open questions and work in GitHub issues.

The migration is in progress. Repository documents remain available until their necessary content is verified in Notion. Use the links below during the transition.

## Current development boundary

Repository-wide, LMNL implementation and integration, hosted and external-provider/email/Wallet/device verification, and release/cutover proof are deferred until the user explicitly declares the cutover window. They are not blockers to closing an HP-OS implementation issue after its HP-OS behavior, local verification, and documentation are complete. Prepared LMNL pull requests remain Draft and unmerged. The [release and cutover procedure](docs/release-and-cutover.md) records the later release evidence.

## Run locally

First install Node.js 22.6 or later, pnpm 12.18.0, and a running Docker-compatible container service with a local Unix socket. The Supabase local stack uses Docker and must stay on the local machine.

For a Codex HP-OS worktree, set the project's setup script to `sh scripts/codex-setup.sh`. It installs the API and HP-OS website dependencies from their lockfiles and reports local ecosystem prerequisites. Leave the cleanup script empty: local database services and their persistent data may be shared with other work. The setup does not copy local environment files or change other repositories.

### Ecosystem development

HP-OS and LMNL are separate Git repositories. A Codex worktree for one does not automatically create a worktree for the other. Run `sh scripts/ecosystem-status.sh` from HP-OS to find its checkout, check Docker, and locate the usual LMNL checkout. If LMNL is elsewhere, set `LMNL_LOCAL_DIRECTORY` to its path before running the status command.

The LMNL checkout has its own dependencies and configuration; follow its README to set those up. Its `pnpm dev` can start local HP-OS when its `HPOS_API_BASE_URL` points to `http://127.0.0.1:3000` and that port is free. For an HP-OS worktree outside the usual sibling directory, set `HPOS_LOCAL_DIRECTORY` in LMNL's local environment to the absolute HP-OS worktree path shown by the status command. If an HP-OS process already occupies port 3000, LMNL will use that running process instead, which may be from a different checkout. LMNL's `pnpm staff:local` starts its separate local staff services and database. Local settings and Site API keys remain private to each checkout.

These instructions help identify and prepare local checkouts. LMNL implementation and integration verification remain deferred until the cutover window described above. Do not run multiple instances against the same fixed ports or apply migrations from competing checkouts at the same time.

```sh
pnpm install
pnpm local
```

The `pnpm local` command starts local PostgreSQL and Supabase Studio for database browsing, applies pending version-controlled migrations, verifies the HP-OS operational schema, binds the Next.js app to `127.0.0.1`, and prints `http://127.0.0.1:3000`. HP-OS creates a dedicated Docker network named `hpos-loopback` and verifies published ports before migration. If an older HP-OS stack uses non-local ports, run `pnpm local:stop` before restarting it. The Supabase CLI prints Studio's local URL during startup. For persistent operator setup, run `pnpm operator help`; the operator command defaults to the local database. Payment account and location references use operator-defined `ref:` aliases that map to configuration held by the Site backend; HP-OS rejects other values so provider credentials cannot be stored in these fields. Site API keys are shown once by the key command and must be stored in the Site backend environment, such as `HPOS_SITE_API_KEY` in a local `.env.local`. Never put them in browser code. Stop the app with Ctrl-C. The local database volume persists; `pnpm local:stop` stops its services without resetting data. Supabase runtime files stay in the ignored `.local-supabase-home/` directory, and CLI telemetry is disabled for these local commands.

For local platform account checks, put the Stripe sandbox secret or restricted key in `STRIPE_SECRET_KEY` and the HP-OS Square application's sandbox access token in `SQUARE_SANDBOX_ACCESS_TOKEN` in the ignored `.env.local` file. Optionally set `SQUARE_SANDBOX_LOCATION_ID` to check that a location is active. Run `pnpm check:platform-sandboxes`; it makes read-only requests to the providers and does not print keys. It accepts only Stripe test keys and uses the Square Sandbox endpoint. A successful check does not establish the Square application's owner, seller authorization, checkout, or platform-fee settlement. Site and seller credentials remain separate. Do not copy live credentials into these sandbox settings.

Run `node --test scripts/local-network.test.mjs` to check port bindings and the benchmark database restriction without a running stack.

In a second terminal, `pnpm test` verifies the local PostgreSQL schema, confirms the generated Supabase Data API is disabled, and checks operator provisioning, connection eligibility evidence, Organization pilot-fee setup, Site isolation, shared connections, Site-wide request limits, key authentication, rotation, and revocation through HTTP. It removes the synthetic Organization records it creates. `pnpm verify:events` checks Event drafts, sales controls against actual Reservations, preserved purchase terms after Event edits, restored availability after Reservation release, public discovery, explicit checkout pricing, quote and Order retries, payment-attempt idempotency, safe provider closure and replacement rules, verified payment reports, interrupted and retried Ticket issuance, buyer Order/Ticket access, lost-email recovery and revocation, verified delivery-email correction, current-email staff lookup, preserved corrected Buyer profile and attendee field, stale claimed recovery-link rejection, manual Ticket lookup, Admission eligibility and rejection precedence, same-key replay, concurrent scans, and last-capacity protection against synthetic local data. `pnpm verify:group-wallet` runs the focused Issue #125 HTTP/PostgreSQL regression suite for public quantities 1, 2, and 8; scaled pricing, accepted terms, and Reservations; interrupted and duplicate-safe complete issuance; per-Ticket page, Wallet, and one-time Admission behavior; capacity races; private one-Ticket checkout; Site-isolated Wallet reads; pass-visible Event changes, Admission, cancellation, archival, and full-refund Wallet versions; and the exclusion of partial-refund, email-correction, and clock-only Wallet work. It cleans every synthetic Site and Organization on success or failure. `pnpm verify:recovery` covers the combined HP-OS recovery state and restart-safe local processing. `pnpm verify:private-access` covers private Event requests, approval decisions and tokens, approved-attendee preservation, private checkout, and one-purchase fencing. `pnpm verify:historical-connections` checks replacement connection assignment, frozen historical mapping and provider references, historical refund reporting, application process restart visibility, and cross-Site rejection against synthetic local data. `pnpm verify:diagnostics` starts short-lived local Next.js servers and invokes the actual `/v1` and scheduled routes to check response/log correlation, redaction, and the `500` versus `503` failure contract. `pnpm typecheck` checks TypeScript; `pnpm build` creates the production build. These local commands do not prove LMNL, provider, email, Wallet/device, hosted, or cutover behavior; see the [local recovery and private-access evidence](https://app.notion.com/p/42e13b64432b8133b78be9c97d2bd52c).

`pnpm benchmark:events` requires the default local database and consumes global Ticket numbers even after cleanup. It measures the supported 1,000 paid Order and 8,000 issued Ticket Event fan-out target, including mutation duration, the harness-held Event-lock interval, checkout and claim overlap, rollback, retries, and job counts. It uses synthetic local data and removes its fixture after the run.


Event, quote, unpaid Order, payment-attempt state transitions, verified payment reports, Ticket issuance recovery, Reservation-backed sales controls, and Admissions have local PostgreSQL API coverage. Prepared LMNL checkout work remains Draft; HP-OS local checks do not call Square. Physical-device scan behavior, hosted LMNL behavior, live checkout, and actual fee settlement are deferred repository-wide as later release proof, not as HP-OS issue-closure gates. Local PostgreSQL checks do not establish hosted database, provider, device, or production readiness. The 10% Organization pilot-fee value must be configured explicitly; tax and buyer-fee inputs must also be explicit before a quote is available.

Next.js manages `next-env.d.ts` and the `.next/` directory locally; both are excluded from Git so generated development and build changes do not block pulls. `pnpm typecheck` runs `next typegen` before TypeScript checking, which regenerates the required definitions even in a fresh checkout. Keep `next-env.d.ts` in `tsconfig.json` so TypeScript can load those definitions.

## Repository layout

The public HP-OS website lives in `web/` as a separate Next.js application. Run it locally with `pnpm --dir web dev` and open `http://127.0.0.1:3100`. For a separate deployment, set the deployment project root to `web/`. The HP-OS API remains in the repository root.

The API and website have separate dependency lockfiles. After dependency changes, run `pnpm audit --prod` at the repository root and in `web/` to check each production dependency set.

Application code lives in `src/`: `src/app/` contains Next.js pages and routes, and `src/server/` contains HP-OS server logic. The `@/` import alias points to `src/`. Operational commands and verification scripts live in `scripts/`; database configuration and migrations live in `supabase/`. During the documentation migration, `docs/` retains repository guidance that must be checked against Notion.

Tool configuration, dependency files, `README.md`, and `AGENTS.md` remain at the root. Generated TypeScript cache data lives in `.next/cache/`. macOS `.DS_Store` metadata is excluded from Git.

## Find the current guidance

| Need | Source |
| --- | --- |
| Customer organization, Site data separation, payment connections, and Site payment execution | [Ownership](docs/ownership.md) |
| Meanings and relationships of event and ticketing terms | [Domain language](https://app.notion.com/p/42d13b64432b810e9151dd4fc169c22c) |
| Event rules | [Events](docs/features/events.md) |
| Ticketing rules | [Ticketing](docs/features/ticketing.md) |
| API components, endpoints, fields, and data formats at a glance | [API reference](docs/api/api-ref.md) |
| Exact Site-to-HP-OS request, response, permission, and error rules | [API contract](docs/api/api.md) |
| Agreed first-release language, hosting, and database approach | [Technology](docs/technology.md) |
| Environment variables, local setup, and verification | [Local development and verification](https://app.notion.com/p/42e13b64432b81cdaacae411680c24fd) |
| Required LMNL release evidence and cutover procedure | [Release and cutover](docs/release-and-cutover.md) |
| Current questions and work | [First-release Wayfinder issue](https://github.com/fvckzest/HP-OS/issues/1) and its linked tickets |
| Dated source evidence | [Research](docs/research/) |
| Local recovery and private-access evidence boundary | [Recovery evidence](https://app.notion.com/p/42e13b64432b8133b78be9c97d2bd52c) |
| Planned API and workflow test coverage | [API workflow testing coverage research](docs/research/local-api-workflow-testing-coverage.md) |
| Initial LMNL legacy data and dependency inventory | [LMNL data inventory](https://app.notion.com/p/42e13b64432b81d4a421c7d311b82a97) |

During migration, repository documents retain settled guidance until it is verified in Notion. GitHub issues hold open questions and current work; resolution comments preserve the full decision discussion. Research records evidence and does not establish HP-OS behavior by itself.

[Issue #9](https://github.com/fvckzest/HP-OS/issues/9) settles data separation and payment execution: provider credentials and calls remain on Site backends; HP-OS owns operational records, authoritative amounts, connection assignments, and fee terms. The detailed rules are in [Ownership](docs/ownership.md#data-separation-and-payment-execution). Provider integration and fee settlement remain unverified.

[Issue #10](https://github.com/fvckzest/HP-OS/issues/10) defines the first API contract. Its settled credential boundary is that HP-OS retains no Site or organization external service credentials; Site backends execute credential-dependent integrations, including Apple Wallet signing. See [external service credentials](docs/ownership.md#external-service-credentials) and the [API contract](docs/api/api.md).

## Keep the guidance current

Update the affected Notion documents when a decision settles or behavior changes. State rules briefly, explain why, and link to the deciding issue. Update this README when the setup instructions or documentation entry point change. Preserve repository documents until their necessary content has been verified in Notion.

Give each document a clear audience and purpose. Update an existing guide when it can answer the question; do not create a page for each task. Keep current rules and instructions concise. Record open work in GitHub issues, and link to dated research or test evidence instead of copying it into a guide. Before removing or consolidating content, verify that its necessary information and links are preserved.
