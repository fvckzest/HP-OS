# Working in HP-OS

- Start at [README.md](README.md) for setup and the documentation entry point.
- Maintain HP-OS documentation in [Notion](https://app.notion.com/p/42c13b64432b809dba34d2cddcbe25c7). Write it concisely in ASD-STE100 Simplified Technical English. Keep application and tool files, essential setup instructions, and agent instructions in the repository.
- Update the affected Notion documentation in the same change that adds a capability, settles a decision, or changes behavior. Keep open questions and work in GitHub issues. Record settled rules with a brief reason and a link to the deciding issue.
- During migration, preserve repository documents until their necessary content is verified in Notion. Check existing links and dependencies before removing a document.
- Do not perform visual review unless the user asks for it.
- Explain substantial changes in small, clear steps for a novice coder. Use standardized technical English.

## Verify every change

1. Read [README.md](README.md). Run `git status -sb` and `git log -1 --oneline`. Confirm the target branch and protect existing edits. Check each affected repository separately.
2. Open the affected guide in the LMNL Notion workspace. Check commands against the manifest and launcher. Trace behavior to the owning code and tests. Check intent against the deciding issue. Report conflicts and missing evidence. Do not guess.
3. Update the smallest relevant section in the same change. Use concise ASD-STE100 Simplified Technical English. State the audience, responsible role, branch, revision, review date and scope. Link the source, decision and reason. Distinguish local edits, committed behavior, test results and deployment.
4. Link to one guide per topic. Keep dated evidence and exceptions. Check incoming links before consolidation. Keep open work in GitHub issues. If access fails, report the page, exact pending edit and verification gap. Never include secrets.
5. Run `node scripts/check-docs.mjs`, relevant permitted tests and `git diff --check`. Review the diff and new files. Report the guides changed, checks run and remaining limits. The script cannot check private pages or confirm behavior.

## HP-OS and LMNL development

HP-OS is the active development target for the current ticketing work. Repository-wide, LMNL implementation and integration, hosted and external-provider/email/Wallet/device verification, and release/cutover proof are deferred until the user explicitly declares the cutover window. These deferred checks are not blockers to closing an HP-OS implementation issue once its HP-OS scope, local verification, and documentation are complete. Keep any prepared LMNL pull requests in Draft and unmerged. At the declared cutover window, after current LMNL Events are complete and public sales are closed, mark the changes ready for review, complete required review and acceptance, then merge them as part of the controlled switch. Merging does not open sales; follow the [release and cutover procedure](docs/release-and-cutover.md), agreed in [ticket #12](https://github.com/fvckzest/HP-OS/issues/12). This keeps live LMNL unchanged while its integration and release proof are deferred; see [issue #26](https://github.com/fvckzest/HP-OS/issues/26).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
