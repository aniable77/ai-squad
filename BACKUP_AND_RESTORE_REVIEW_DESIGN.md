# Production backup and restore — internal review design

> **DESIGN ONLY / NOT CONFIGURED / NOT A BACKUP.** This is an operator-review plan. No database export, upload, restore, bucket creation, Workflow creation, schedule, provider upgrade, or production change was performed while preparing it.

**Gate:** D8 — independent backups and restore-test evidence  
**Inspection window:** 2026-12-21 local / 2026-12-22 UTC  
**Disposition:** D8 remains **Pending** until a destination, cadence, retention policy, accountable operator, and successful restore-test evidence are approved and recorded.

## 1. Current live inventory

### Supabase projects and plan

The connected Supabase organization readback reports the **Free** plan (tier_free). Both projects reported ACTIVE_HEALTHY during the read-only check.

| Project | Ref | Region | PostgreSQL |
|---|---|---|---|
| Production Combinze | xijmhboevhtjqlirdsoc | us-east-2 | 17.12.0.002 |
| Staging Combinze | dkpxnlfzmpbszodjfljl | us-east-1 | 17.12.0.010 |

Supabase's current documentation says automatic daily backups are for Pro, Team and Enterprise projects. Free projects should regularly export using the Supabase CLI and maintain off-site backups. Storage API objects are not included in database backups. Pro/Team/Enterprise daily-backup retention differs by tier; do not assume an upgrade or a retention period that is not reflected in the connected account. See https://supabase.com/docs/guides/platform/backups.

The previous read-only Supabase inventory found these public application tables in production and staging:

- conversations
- projects
- squad_memories
- admin_members
- app_control
- username_signup_attempts (production only)

The current Supabase CLI db dump documentation says it excludes Supabase-managed schemas such as auth, storage and extension-created schemas. The default dump is schema-only and does not include data or custom roles. Data and role exports must be requested separately. Therefore, a public-schema dump is **not** a complete export of Auth, Storage, OAuth configuration, Edge Function secrets, SMTP, provider configuration or other Supabase-managed state. Inspect the actual dump manifest before treating it as complete. See https://supabase.com/docs/reference/cli/supabase-db-dump.

The previous read-only inventory found no Storage buckets and no custom application schema beyond the listed public tables. Re-run that inventory immediately before the first backup; this finding is point-in-time and must not be relied on indefinitely.

### Cloudflare D1 databases

A current read-only Cloudflare account listing returned three D1 databases. All report the production storage version and therefore support D1 Time Travel.

| Database | Database ID | Created (UTC) | Reported file size |
|---|---|---|---:|
| combinze-usage-ledger (production) | e628e6ff-36fb-4279-b81e-5fcead4e7e7b | 2026-11-28 | 65,536 bytes |
| combinze-account-deletion-staging | c1814892-8d9e-494c-8bed-81c4cc19098d | 2026-12-21 | 73,728 bytes |
| combinze-chat-staging | 902c446d-5765-4b76-a58c-6487badebb1b | 2026-12-21 | 81,920 bytes |

The Workers plan (Free vs Paid) was not confirmed. A historical production bookmark more than 20 days old was previously observed, which is consistent with the 30-day Paid window, but does **not** prove the current subscription. Current Cloudflare docs state Time Travel retention is 7 days on Workers Free and 30 days on Workers Paid. It is always on for supported D1 storage, creates bookmarks automatically, and restoring a bookmark overwrites the database in place. In-flight queries can be cancelled. See https://developers.cloudflare.com/d1/reference/time-travel/.

### Off-site destination and automation

The connected Cloudflare account currently has:

- **No R2 bucket:** the read-only bucket-list request returned 403 with “Please enable R2 through the Cloudflare Dashboard.”
- **No Cloudflare Workflow:** the Workflow list returned zero.
- **No Cloudflare Worker schedule:** the prior schedule inventory found no configured schedules.
- **No Supabase pg_cron job:** the prior database check found no pg_cron.job table in either project.

No maintained off-platform Supabase export or D1 export was verified. There is currently **no evidence of an independent, tested backup destination**.

## 2. What must be backed up

Backups should be organized by service boundary. One SQL dump is not a complete backup of Combinze.

### A. Supabase production database

Prepare separate, clearly labelled artifacts for:

1. **Public schema and application definitions:** tables, indexes, constraints, RLS policies, functions/triggers and relevant schema state from the production project.
2. **Application data:** the production public tables and their rows, captured separately from schema.
3. **Custom roles:** only if the operator confirms that custom roles exist and the export is needed. Do not store passwords, service credentials or other secrets in the backup set.
4. **Migration history and release reference:** copy the repository's supabase/migrations directory and record the exact Git commit deployed at the time of the dump.

The current CLI v3 reference supports explicit project targeting with --remote=<project-ref>; the command prints a Target line and does not ask for confirmation. The operator must verify that line before allowing any export, and must run the current CLI help/version check before using the commands because the CLI evolves.

Illustrative commands for an approved operator-run export (not executed here):

~~~sh
# First verify the installed CLI:
supabase --version
supabase db dump --help

# Schema only:
supabase db dump --remote=xijmhboevhtjqlirdsoc \
  --schema=public \
  --file=production-public-schema.sql

# Application data only:
supabase db dump --remote=xijmhboevhtjqlirdsoc \
  --schema=public \
  --data-only --use-copy \
  --file=production-public-data.sql

# Optional custom roles only, if specifically required and reviewed:
supabase db dump --remote=xijmhboevhtjqlirdsoc \
  --role-only \
  --file=production-custom-roles.sql
~~~

These are starting examples, not a preapproved command sequence. Check the installed CLI's --help first. The public schema currently contains personal data (conversations, project metadata, memories and application state), so the resulting files must be treated as sensitive data, not harmless code artifacts.

**Critical inclusion limitation:** current db dump excludes managed auth and storage schemas and extension-created schemas. It is not a complete Auth/Storage backup. It also does not back up Storage object bytes. Provider-side Auth, OAuth, SMTP, Edge Function, secret, and Storage configuration/object data need separate supported export or recovery arrangements. Do not claim full user-account recovery from the public-schema SQL files.

### B. Cloudflare D1

Back up each D1 database separately, with a separate manifest and file:

- Production: combinze-usage-ledger
- Staging: combinze-account-deletion-staging
- Staging: combinze-chat-staging

Current Cloudflare documentation supports full schema-and-data export via Wrangler:

~~~sh
npx wrangler d1 export combinze-usage-ledger \
  --remote --output=./combinze-usage-ledger.sql
~~~

Repeat with each staging database name and separate filenames. The project does not currently use a checked-in Wrangler configuration as its primary deployment setup, so do not introduce an unrelated Wrangler deployment config just to run exports. For a controlled operator procedure, the current D1 REST POST /export API is also supported: start a polling export, keep polling its bookmark until complete, then download the time-limited signed URL (currently documented as valid for one hour). See https://developers.cloudflare.com/d1/best-practices/import-export-data/.

**Operational impact:** Cloudflare documents that an in-progress D1 export can make that D1 database unavailable to serve queries until the export finishes. An export that is not continually polled can be automatically cancelled. Exports must therefore be planned for an approved low-traffic window, performed one database at a time, and monitored to completion. Do not launch unattended export jobs without handling poll failures, timeouts, partial files and service interruption.

Do not use the legacy D1 snapshot-backup API: it is for legacy alpha databases and has been replaced by Time Travel on the current production storage subsystem.

### C. Code and configuration inventory

Keep code and non-secret configuration in version control:

- exact Git commit hashes for main and every relevant draft/release branch;
- the migration directory and migration-list snapshot;
- Worker source files and their deployment/version IDs;
- Worker bindings, routes, schedules and resource names (but not secret values);
- Pages build allowlist and deployment workflow source;
- Edge Function source and deployed function version metadata;
- PostHog project ID, ingestion host, approved settings snapshot and event/schema configuration (no personal event export unless separately approved).

Do **not** copy secret values into Git, SQL dumps, issue comments, chat, or the backup manifest. Keep only a secret inventory (secret name, owning service, purpose, last-rotation metadata if available). Actual secret values belong in an approved credential manager with restricted access and a separate recovery process.

## 3. Off-site storage, security and retention

The operator must select and approve the destination before any export is run.

Minimum design requirements:

- Store encrypted backup artifacts outside the production provider account/control plane. D1 Time Travel alone is not off-site because it is tied to the same D1 database and Cloudflare account.
- Use client-side or storage-level encryption with a key controlled separately from the backup files. Keep decryption access limited to named operators and protected with MFA.
- Use separate production and staging prefixes/buckets/containers with least-privilege write/read roles. Staging backups must never be mistaken for production backups.
- Enable versioning or immutable retention where available, and prevent the same production credentials used by the application from deleting backup history.
- Do not keep production SQL dumps in the GitHub repository, public Pages artifact, public bucket, or a general-purpose unencrypted folder.
- Compute a SHA-256 checksum and byte length for every artifact. Keep a small manifest with service/project identifier, UTC capture time, exact Git/deployment reference, CLI/API version, file name, checksum, and backup status. Do not include user names, emails, prompts, tokens or exported row contents in the manifest.
- Restrict access, audit retrieval/deletion, and test decryption before relying on the artifact.
- Document retention and deletion in a way consistent with the eventual Privacy Notice. Backups may contain user content that has been deleted from the live application; do not promise immediate erasure from historical backups.

**Retention is not yet approved.** The responsible operator and privacy reviewer must choose retention for daily/weekly copies, pre-release/pre-migration copies, and any monthly archive. Do not choose a period solely for convenience or publish it as a policy until the operator confirms that backups can actually be expired and deleted on schedule.

## 4. Proposed cadence and recovery targets — decisions pending

These are proposed operational targets for review, not an existing service commitment:

| Item | Proposal for operator review | Current status |
|---|---|---|
| Supabase public schema/data export | Before every production migration, account-deletion release, privilege change, or other production data/schema operation; plus a regular full export (proposed daily if operationally feasible, at minimum weekly). | Not scheduled; no off-site export verified. |
| D1 production usage-ledger export | Before any production D1 migration/cleanup/deletion change; plus a recurring export after a tested low-traffic window is selected. | No export destination or recurring job. |
| Staging D1 exports | Before destructive staging tests or migrations; retain only the approved minimum because staging may contain synthetic and disposable test data. | No off-site exports verified. |
| GitHub/source/config snapshot | Tag or record a commit before each approved production release; retain deployment IDs and non-secret binding inventory. | Source is version-controlled; a single backup manifest is not yet maintained. |
| Restore drill | First perform a schema/code-only rehearsal; then a controlled data restore into an isolated disposable target once handling of personal data and target cost/access is approved. | No full restore drill verified. |
| Recovery Point Objective (RPO) | Decide the maximum acceptable user-data loss interval. A daily export implies a longer possible gap than a per-change export; select based on actual product use and operational capacity. | Pending. |
| Recovery Time Objective (RTO) | Decide the maximum acceptable service interruption and time to validate restored data/configuration. | Pending. |

A weekly-only backup could lose up to a week of recent user data. A daily manual export reduces that possible gap but does not eliminate it and requires a reliable operator process. The operator must choose an achievable cadence rather than presenting an unmaintained schedule as protection.

## 5. Restore test design — never restore over production

### Supabase rehearsal

1. Use an isolated local PostgreSQL/Supabase test environment matching the production PostgreSQL major version (currently 17) or a separately approved disposable project. Do not restore into the existing production project.
2. Obtain a known-good encrypted export, verify its SHA-256 checksum and decrypt it only in the restricted test environment.
3. Review the dump contents and exact included schemas before running it. Confirm the absence of managed Auth/Storage schemas is expected and document how those service components would be recovered separately.
4. Before restoring a public-schema dump to a new target, explicitly review the target's default privileges. Current Supabase CLI guidance warns that tables, functions and sequences inherit target-project default privileges and those may be broader than those in the source dump. The documented CLI guidance recommends revoking default privileges for anon and authenticated before restoring; the exact approved privilege script must also preserve the product's intended explicit grants and current RLS model.
5. Restore schema first, then application data, then only approved non-secret role metadata. Do not replay role passwords, service-role keys, OAuth credentials or provider secrets from a dump.
6. Validate table existence/counts, primary/foreign keys, indexes, RLS enablement, policies, grants, sequences, functions/triggers, extensions and migration history. Compare only aggregate row counts or synthetic fixtures; do not expose personal row content in logs or this chat.
7. Re-run Supabase security/performance/health checks. Confirm target project Auth, Edge Functions, OAuth, email and Storage are configured separately as required.
8. Record restore duration, validation results, exceptions, and cleanup of the disposable environment.

### D1 rehearsal

1. Export the production and staging D1 databases separately, with a distinct artifact and checksum for each.
2. First validate the SQL file offline and inspect that it contains the expected schema and table definitions. D1's reserved internal _cf_KV table is platform-managed and must not be treated as ordinary application data.
3. For a true D1 import test, use a **separate disposable D1 database** with the same intended schema. Creating that database is a separate resource change that needs explicit operator approval. Never import the dump into combinze-usage-ledger or either active staging D1 database.
4. Verify table list, indexes, constraints, representative row counts and application queries against the disposable database.
5. Test that a restored production usage ledger preserves the expected global aggregates/configuration and account-scoped rows. Use aggregate checks; do not print user-linked keys or feedback content into CI logs.
6. Delete the disposable D1 target and decrypted local files only after the operator signs off on the test record and artifact handling.

### D1 Time Travel recovery rehearsal

Time Travel restore is destructive and overwrites the selected database in place. It is useful for reverting accidental updates/deletes or migrations inside its retention window; it is not a portable export or a substitute for a separate account/location backup. Because Time Travel does not yet clone/fork a database, do not test restoration against an active production database. Record the current bookmark before a future approved restore, and record the pre-restore bookmark so an authorized operator can undo the restore if necessary.

## 6. Important completeness and restore limitations

- **Supabase Free:** no automatic daily database backup was confirmed for the Combinze organization. The manual CLI export process is not configured or evidenced yet.
- **Supabase managed services:** the current CLI database dump excludes managed Auth and Storage schemas. Storage object bytes, Edge Function code/config, Auth provider settings, SMTP settings and secret values require separate supported recovery arrangements.
- **Supabase restore availability:** restoring a managed platform backup makes the project inaccessible during restore; schedule downtime. Restored database state may not restore Storage objects deleted since the backup.
- **Supabase privileges:** target-project default privileges can broaden access during restore. Recheck table grants, function execute grants, sequence grants and RLS after every rehearsal.
- **Cloudflare D1:** Time Travel retention depends on the actual Workers plan. The current account tier was not verified; do not claim the 30-day Paid window.
- **Cloudflare export:** the REST export process can interrupt D1 query availability while it runs. Do not schedule it in a way that silently takes the service offline.
- **Cloudflare off-site copy:** R2 is not enabled in this account and no D1 backup Workflow exists. No R2/Workflow resource was created.
- **Secrets and external providers:** a database export is not a full platform image. Keep secret values separate and rebuild provider integrations from a reviewed inventory.
- **User deletion:** a live account deletion does not retroactively remove previously exported files. A backup retention policy and secure expiry process must be defined before account deletion is described as comprehensive.

## 7. Approval and evidence checklist

All items remain open:

- [ ] Confirm the backup destination and whether it is genuinely off-site and separately access-controlled.
- [ ] Approve encryption/key custody, operator access, MFA and access audit.
- [ ] Approve the retention schedule and how expired files are securely deleted.
- [ ] Approve the Supabase export contents, including explicit handling of managed Auth/Storage exclusions.
- [ ] Approve a D1 export time window after reviewing the export-induced query outage.
- [ ] Confirm exact Supabase CLI and Cloudflare export tool/API versions and target IDs immediately before the first export.
- [ ] Complete a test schema restore in a disposable PostgreSQL 17 environment.
- [ ] Complete an approved D1 import into a disposable D1 target (not an active database).
- [ ] Record checksum, capture time, commit/deployment reference, row-count manifest and validation result for each artifact.
- [ ] Decide and record RPO and RTO.
- [ ] Approve who owns the recurring operation, who can restore, and who reviews test evidence.
- [ ] Update the Privacy Notice with the actual retention and deletion limits only after the backup policy is operating as described.

## 8. Current disposition

**D8 remains Pending.** The connected read-only checks confirm the Free Supabase plan, three production-storage D1 databases, no R2 bucket, and no Cloudflare Workflow. No full or partial backup export, off-site upload, schedule, restore or restore test was performed. This document is a plan for responsible review, not proof that the data is currently backed up independently.

## 9. Fresh live backup/recovery verification — 2026-12-22

This read-only recheck supplements the inventory above. It does **not** configure a backup, start an export, create a destination, or perform a restore.

### Supabase plan and backup entitlement

A current connected organization readback confirms organization `Combinze` is on `free` / `tier_free`. Both projects are currently `ACTIVE_HEALTHY`: production `xijmhboevhtjqlirdsoc` (PostgreSQL 17.12, `us-east-2`) and staging `dkpxnlfzmpbszodjfljl` (PostgreSQL 17.12, `us-east-1`).

The current [Supabase Database Backups guide](https://supabase.com/docs/guides/platform/backups) says automatic daily backups are provided for Pro, Team and Enterprise projects; it explicitly recommends that Free-tier projects regularly export using the Supabase CLI and maintain off-site backups. Given the actual Free plan readback, do **not** treat Combinze's Supabase production project as having Supabase-managed daily database backups. No manual CLI dump or Management API export was created or verified in this review. The export remains an operator-owned task requiring a secure destination and retention/key-custody procedure.

The documented daily-backup service, where eligible, does not include Storage object bytes. A database dump is also not a complete platform recovery image: managed Auth/Storage schemas, OAuth/SMTP configuration, Edge Function configuration/secrets and external provider state require separate supported recovery records.

### Cloudflare D1 schemas and Time Travel

A current Cloudflare D1 inventory returned the same three databases; all have storage version `production`, which supports D1 Time Travel. A read-only query against each database's `sqlite_master` corrected an inaccurate `num_tables: 0` metadata field in the database-list response and confirmed these application table sets:

| D1 database | Verified application tables |
|---|---|
| `combinze-usage-ledger` (production) | `account_daily_messages`, `analytics_errors`, `budget_settings`, `feedback_submissions`, `usage_daily` |
| `combinze-account-deletion-staging` | `account_daily_messages`, `account_deletion_operations`, `account_deletion_rate_limits`, `analytics_errors`, `feedback_submissions` |
| `combinze-chat-staging` | `account_daily_messages`, `analytics_errors`, `budget_settings`, `feedback_submissions`, `usage_daily` |

The D1 Time Travel bookmark endpoint returned a current bookmark for all three databases. A production-ledger lookup also returned bookmarks for timestamps `2026-12-16T00:00:00Z` and `2026-12-14T00:00:00Z`. A lookup for `2026-11-23T00:00:00Z` returned a Cloudflare internal error (code 7500), so that request does not establish the oldest available recovery point. No restore operation was attempted.

Current [Cloudflare D1 Time Travel documentation](https://developers.cloudflare.com/d1/reference/time-travel/) describes up to 7 days on Workers Free or 30 days on Workers Paid. The actual Cloudflare Workers plan/retention entitlement for this account was not established by these API reads. The successful historical bookmark lookups are evidence that the endpoint resolved those points; they are **not** a proof of the account's plan, the maximum retention window, or a tested restore. Keep the entitlement check open.

D1 Time Travel is same-account/provider recovery, not an independent export. A restore overwrites the selected database in place and can cancel in-flight queries. No D1 export, off-account copy, restore, or restore drill was performed.

### Off-site destination, automation and schedules

The fresh account readback confirms:
- R2 bucket listing still returns HTTP 403 with Cloudflare error code 10042: **“Please enable R2 through the Cloudflare Dashboard.”** No R2 bucket is available as a current backup destination.
- The Cloudflare Workflows list returns zero workflows.
- The Worker Script Schedules endpoint returned an empty schedule list for all 11 deployed Workers.
- No scheduled D1 export or off-site backup workflow was found.

Thus the earlier result is unchanged: there is no verified, maintained off-site backup destination or automated export. A D1 bookmark is not an off-site backup, and an unexecuted export command is not a backup.

### Current disposition after recheck

**D8 remains Pending.** The connected Supabase Free plan means there is no automatic daily Supabase backup entitlement for these projects; the D1 Time Travel service has current bookmarks but its plan-specific retention limit and restore process remain unverified; R2 is not enabled; there are no Workflows or Worker schedules; and no independent export or restore rehearsal has been completed.

Before the next production migration, privilege change, account-deletion release or destructive production operation, the responsible operator/database owner still needs a recoverable, independently stored and checksum-verified backup plus an approved rollback and restore plan. No production or staging database records, schemas, Worker settings, R2 resources, Workflow resources, or provider settings were changed during this read-only verification.

## 10. Additional current entitlement and destination recheck — 2026-12-22

This addendum records another read-only recheck and current provider documentation. It does not activate any product, create an account subscription, export data, or perform a restore.

### Supabase entitlement

A fresh organization readback confirms `Combinze` remains on `free` / `tier_free`. Current Supabase documentation, updated Oct 30 and Nov 12, 2026, confirms:
- Free projects do **not** receive automatic daily database backups.
- Pro projects have 7 days of daily backups; Team 14 days; Enterprise up to 30 days.
- Supabase recommends CLI exports plus off-site copies for Free projects.
- Database backups do not include Storage object bytes.

References: [Supabase Free-plan backup FAQ](https://supabase.com/kb/faqs/platform/free-plan-backups), [Supabase Database Backups guide](https://supabase.com/docs/guides/platform/backups).

No plan upgrade was requested or performed. No manual export was started. A public-schema CLI dump is not a full platform backup and does not itself back up Auth/Storage-managed state, object bytes, OAuth/SMTP configuration, Edge Function configuration or secret values.

### Cloudflare D1 Time Travel entitlement

A fresh D1 inventory still returns the same three databases, each with storage version `production`. The Time Travel bookmark endpoint returned a current bookmark for each:
- `combinze-usage-ledger` — `e628e6ff-36fb-4279-b81e-5fcead4e7e7b`
- `combinze-account-deletion-staging` — `c1814892-8d9e-494c-8bed-81c4cc19098d`
- `combinze-chat-staging` — `902c446d-5765-4b76-a58c-6487badebb1b`

Current [Cloudflare D1 Time Travel documentation](https://developers.cloudflare.com/d1/reference/time-travel/) (updated Dec 8, 2026) specifies up to **7 days on Workers Free** or **30 days on Workers Paid**. Time Travel is always on for supported D1 storage and does not require manual backup scheduling. However, the connected Cloudflare API session cannot read account subscriptions: the billing/subscription endpoint returns 403 because the session lacks the `Billing Read` scope. Therefore the actual Workers plan and maximum retained window remain **unverified**. Do not infer the plan from a bookmark existing or from a historical bookmark lookup. The current bookmark proves only that the endpoint returned a bookmark now; it is not a portable backup or a restore test.

### R2 activation and billing visibility

A fresh R2 bucket-list request still returns HTTP 403 / Cloudflare code 10042: `Please enable R2 through the Cloudflare Dashboard.` No bucket is present or available as an export destination through the current account.

Current [Cloudflare R2 getting-started documentation](https://developers.cloudflare.com/r2/get-started/) says the account owner must enable R2 through the Dashboard's Storage & databases > R2 > Overview flow and complete the subscription/checkout step. R2 has included free monthly usage, but actual account eligibility, billing terms and usage remain an account-owner decision. The current connection also lacks the Cloudflare `Billing Read` permission, so existing subscription details and Worker plan cannot be independently confirmed here. No subscription was created, no checkout opened, no bucket created, and no billing scope was requested.

### Current disposition

D8 remains **Pending**:
- Supabase Free has no automatic daily database backup entitlement.
- There is no manually exported, encrypted, off-site Supabase dump.
- All three D1 databases return current Time Travel bookmarks, but the Workers plan/retention window is unknown and no restore has been tested.
- R2 remains disabled; no external destination, Workflow or Worker schedule was created.
- Retention, encryption/key custody, separate operator access, cadence, RPO/RTO and restore acceptance are still unapproved.

Do not run a D1 export during normal traffic without an approved service window: current Cloudflare export guidance warns that an export can interrupt queries while it is running and requires active polling to completion. Do not use the production database or active staging databases as restore targets. The next actionable step is a responsible account owner's explicit choice of an already-approved independent destination (or an approved R2 activation after reviewing its subscription and usage terms), followed by a separately reviewed export and disposable-target restore procedure.

No production or staging database, D1 records, schema, R2 resource, Workflow, Worker schedule, provider plan, subscription or billing setting was changed by this recheck.
