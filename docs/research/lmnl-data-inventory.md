# LMNL data inventory: initial read-only pass

Started December 6, 2026 for [Redesign and migrate LMNL data for CRUD and Notion](https://app.notion.com/p/42e13b64432b81309e80eab4d6cf5e9a) and [Preserve and Transfer LMNL Event History](https://app.notion.com/p/42d13b64432b81da9611c775816674f4). This is an inventory, not permission to retire or reuse a project. No production records, configuration, or files were changed or exported. Counts are a point-in-time snapshot and do not establish which records are still operationally needed.

## Sources and boundaries

- Read-only Supabase project metadata and aggregate SQL counts for the [LMNL Website project](https://app.notion.com/p/42d13b64432b8149a8fcc2a9ae454c34). The project reported `ACTIVE_HEALTHY`; database queries succeeded. Table-list row estimates all appeared as zero despite nonzero exact SQL counts, so the counts below use `count(*)`.
- Legacy LMNL application source at [`1bffe4a89109f9fe897509894253ab5c00bfff67`](https://github.com/fvckzest/LMNL/tree/1bffe4a89109f9fe897509894253ab5c00bfff67). The local `main` and `origin/main` point to placeholder commit `c1b52d68`; the v3.5 working tree is a separate rebuild with local modifications. Neither local branch nor legacy source alone proves what is currently deployed or connected to this project.
- The v3.5 rebuild separately documents staff Supabase Auth and `staff_members`, and an HP-OS integration. Its staff setup is explicitly separate from the live legacy admin. Do not assume either local development database is the hosted legacy project.

## Initial data counts

The project contains 56 public tables. A single aggregate query counted each table without reading personal records. Nonempty tables were:

| Area | Tables and exact row counts |
| --- | --- |
| Events and ticketing | `events` 6; `tickets` 286; `requests` 595; `attendance_verification_sources` 66. |
| Community and contacts | `community_credits` 56; `community_businesses` 1; `emails` 280; `profiles` 1; `user_identities` 1; `admin_users` 2. |
| Website content and inquiries | `portfolio_entries` 4; `portfolio_media` 4; `service_inquiries` 11; `service_products` 2; `artist_interest` 1; `blog_posts` 2; `website_intake_submissions` 1; `search_discovery_read_model` 77. |

The remaining 38 public tables had zero rows at the time of the query. The project also contained 3 Auth users and 4 Storage objects. Those counts describe different records and must not be added together as people or activities.

Of the 6 Events, 2 have database status `active` and public visibility, and 4 have status `archived` and private visibility. Database status alone does not prove an Event is currently live. All 56 community credits contain an Event ID. All 286 Tickets contain an Event ID; none contain a Request ID. Of those Tickets, 68 have `is_used` set. This is a count of recorded used flags, not a verified attendance total. The 66 attendance verification sources reference 2 distinct Events; they are not a count of unique people.

## Dependencies to preserve and investigate

- **Operational records:** Legacy source uses Events, Requests and Tickets for event administration, buyer access, ticket issuance and admission. It also reads Events and Tickets alongside Square catalog data. Preserve original identifiers, payment and ticket references, QR state, and relationships in the protected source backup; do not copy buyer, payment, or Ticket data into Notion or HP-OS without a separate decision.
- **Community and content:** Legacy code references community credits and businesses, profiles and identities, attendance verification, emails, services, artist inquiries, blog posts, portfolio entries and media, and website intake. Establish which CRUD and public features still depend on each before designing a replacement.
- **Auth:** The project has Auth users and an `admin_users` table; legacy code checks Supabase identity and admin authorization. Verify providers, accounts, grants, policies, and the active application's configuration before changing identity infrastructure. The counts above contain no account details.
- **Storage:** Read-only Storage metadata lists public bucket `portfolio-media` with 4 objects and private bucket `admin-assets` with 0 objects. The legacy portfolio preview code uploads to the configured portfolio bucket and saves public URLs. Database backup alone does not preserve object contents; inventory and independently preserve files and URL dependencies.
- **Integrations:** Legacy source names Square, Resend, Discord, and Apple Wallet. Actual account configuration, current callbacks, and external records were not checked. Supabase reported no deployed Edge Functions at the time of this inventory; scheduled jobs, webhooks, other consumers, and external hosting configuration remain unverified.

## Next work before any slot change

1. Identify the currently deployed LMNL application and exact production connection, all users and services depending on this project, and which Event and content records remain active. Review exact schema, relationships, policies, functions, and storage object references without publishing personal data.
2. Preserve an untouched, access-controlled database backup and separately preserve Storage objects and external dependencies. Restore independently and verify representative data, relationships, and access; no backup or restore was performed in this pass.
3. Design and test the replacement CRUD and a repeatable migration from a staging copy, reconcile counts and relationships, and document rollback. Curated Notion history is separate from the operational backup and must use reviewed identities and accurately labelled source counts.
4. Keep the legacy project and slot in place until replacement behavior is verified and Cory explicitly approves the change, as required by the linked task. HP-OS cutover and hosted verification remain subject to the repository-wide release boundary.
