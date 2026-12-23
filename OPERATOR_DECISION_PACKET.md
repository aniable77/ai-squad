# Combinze first-public-beta — operator decision packet

**INTERNAL HANDOFF — NOT A RELEASE AUTHORIZATION OR LEGAL OPINION**

**Repository visibility:** The GitHub repository is currently public. These handoff files are excluded from the deployed GitHub Pages artifact, but they remain viewable in the public repository and its branches. Do not place credentials, secrets, private personal information, or confidential provider material here. The responsible adult repository owner should decide whether the repository should remain public before adding more detailed operational material.

Prepared 2026-12-22 from the current GitHub PR heads and documented read-only environment checks. This packet is designed to let the responsible adult/operator make the remaining operational decisions in one review. A single blanket “yes” must not be treated as a substitute for the individual decisions, factual confirmations, qualified privacy/legal review, or post-change verification listed below.

## 1. What engineering has prepared

| Workstream | Current artifact | Verified state | What is not claimed |
|---|---|---|---|
| First-beta app and consent-first analytics | [PR #186](https://github.com/aniable77/ai-squad/pull/186) | Application-code head `3f15a095f00392a96b5b76cdece7133a8f7a6106` passed Frontend `51192719604`, isolated Pages artifact `51192719524`, and Chromium smoke `51192719492`. Current PR head `f9d71098ce3e6baa52241f8c33a584c6ab6b557a` adds review-document clarifications only; its Frontend `51211210097` (#1527), Pages artifact `51211210120` (#249), and Chromium smoke `51211210000` (#873) all passed. Pages outputs are CI artifacts only, not deployments. Application code is unchanged. | Open/draft/mergeable; not merged or deployed. Mocked analytics tests do not prove live PostHog delivery or legal sufficiency. |
| Guarded account deletion integration | [PR #192](https://github.com/aniable77/ai-squad/pull/192) | Draft; exact head `47845de2fa6829cf8414dd7bffd3560a85349017`; frontend run `50959994894` and browser smoke run `50959994870` passed. | Not production-ready or deployed. Staging-only and synthetic tests do not prove the complete live user lifecycle. |
| Privacy & Terms review package | [PR #195](https://github.com/aniable77/ai-squad/pull/195) | Current head `41a31b9b9e3eda26a620a4920b422d18db03ad56`; exact-head Frontend/legal-artifact validation `51223659557` (#1552) completed successfully. The updated inventory and handoff include the all-11 exact Worker settings and operator decisions. The inventory records live Workers AI routes, the complete 11-Worker source/observability scan (117 `console.error` calls; 111 exception/reconciliation arguments), and current backup evidence: Supabase Free plan, D1 schema/bookmark readback, R2 disabled, zero Workflows/schedules, and no off-site copy or restore drill. | Internal drafts only. No public policy or live Worker remediation; operator facts and qualified privacy/legal review remain incomplete. |
| Billing scaffold | [PR #193](https://github.com/aniable77/ai-squad/pull/193) | Draft; exact head `a071d605cd1605a0d8050bbcfd27e6af52f12f32`; billing tests run `51180930792` and frontend run `51180930810` passed; targeted disposable-PostgreSQL tests passed. | No live Stripe sandbox acceptance, production migration, payment object, or entitlement lifecycle. Billing is not required for the free-first beta and should remain off. |
| Gate 3 supporting technical review | [PR #187](https://github.com/aniable77/ai-squad/pull/187) | Current head `c44cbb21faccf573c321d45309fd2ee207c53b78`; exact-head Frontend validation `51214534696` (#1545) passed. The brief now includes the all-11-Worker error/observability scan and the fresh backup/recovery recheck. | Supporting/internal review material only; not final policy approval or release authorization. |
| Launch-gate record and operator packet | [PR #196](https://github.com/aniable77/ai-squad/pull/196) | Prior packet head `1144b285500c340400e1cb6e13f7749fef24f27c` passed Frontend validation `51213353278` (#1541). This subsequent documentation refresh changes only the privacy-package evidence row; verify the current PR head's Checks before treating this new packet head as validated. | Documentation-only; no production action was performed. |

The PR heads and workflow runs listed for implementation workstreams were re-read on 2026-12-22. Fixed SHAs and run IDs apply only to the exact heads shown. PR #196 is a documentation branch that has received subsequent updates; treat any check from a superseded documentation head as stale and verify the live Checks timeline against its current head. Passing CI means only that the checked source and isolated tests passed; it is not approval to merge, deploy, publish policies, change production data, or accept payments.

## 2. Decisions the responsible operator must make

### Operator response received — conversation-reported only

The project owner shared an affirmative response attributed to the responsible adult/operator on 2026-12-22. The report is tracked in [OPERATOR_RESPONSE_RECORD_2026-12-22.md](https://github.com/aniable77/ai-squad/blob/docs/launch-readiness-dec22-current-gates/OPERATOR_RESPONSE_RECORD_2026-12-22.md). It records reported yes/GO intent, but does not independently authenticate the sender or close the exact operational-evidence, backup/restore, staging-acceptance, or qualified privacy/legal-review requirements. Keep the formal sign-off table below as pending until the relevant evidence and reviews are recorded. No production change has been performed by the reported response.

Record each item explicitly. “Yes” to one item does not imply “yes” to another.

### A. Product scope for the first beta

- [ ] Confirm the first beta remains free, with checkout disconnected and Stripe billing disabled.
- [ ] Confirm which sign-in methods are intended to be offered. The proposed beta pauses new username/password signup while preserving existing-account login; Google OAuth must be verified in the intended staging Auth project before it is described as working.
- [ ] Confirm the intended launch audience and regions. Do not set an age threshold or guardian-consent approach without qualified review.
- [ ] Confirm whether account deletion is a required first-beta capability or whether launch must wait until the guarded workflow passes hosted staging acceptance and its cross-service data handling is verified. Do not advertise deletion before that verification.

### B. Production security and operational changes

- [ ] Approve or reject a controlled production deployment of the username-signup pause guard. Before deployment, verify the exact function bundle, backup/rollback path, and a safe test proving new signup is paused while existing login still works. Production is currently version 3 without the guard; staging is version 6 with the guard.
- [ ] Approve or reject the prepared production database least-privilege remediation. The production `public.squad_memories` privilege finding is critical: broad direct grants include `TRUNCATE`, which is not constrained by RLS. The migration must be reviewed against current grants, backed up, applied by the authorized database owner in a controlled window, and followed by effective-privilege and application regression checks. Staging migration results do not authorize production changes.
- [ ] Confirm the production Worker logging remediation and the other Worker snapshot reviews have been checked against each deployed Worker/version. Repository snapshots alone do not change deployed Workers.
- [ ] Confirm who owns the staging OAuth setup and provide an operator-owned staging Google OAuth client plus two controlled disposable test identities. Staging Google OAuth is currently disabled; the real two-account, cross-device, and two-user RLS acceptance tests cannot be completed without this setup.

### B1. Exact production-versus-staging database verification (read-only, 2026-12-22)

This is the latest direct metadata readback from the connected production and staging Supabase databases. It did not change either database.

| Object | Production client-role privileges | Staging client-role privileges |
|---|---|---|
| `conversations` and `projects` | `authenticated` has row CRUD **plus** TRUNCATE, REFERENCES, TRIGGER, and PostgreSQL 17 MAINTAIN. `anon` has no direct grants. | `authenticated` has SELECT/INSERT/UPDATE/DELETE only; no TRUNCATE, REFERENCES, TRIGGER or MAINTAIN. `anon` has none. |
| `squad_memories` | Both `anon` and `authenticated` have SELECT/INSERT/UPDATE/DELETE **plus** TRUNCATE, REFERENCES, TRIGGER, and MAINTAIN. RLS does not constrain these non-row-level powers. | `authenticated` has row CRUD only; `anon` has no direct grants; no client role has TRUNCATE, REFERENCES, TRIGGER or MAINTAIN. |
| `admin_members` | `authenticated` SELECT only; `anon` none. | Same. |
| `app_control` | `anon` SELECT; `authenticated` SELECT/UPDATE; both roles also currently have MAINTAIN. | Only the intended SELECT/UPDATE grants; no client MAINTAIN. |
| `username_signup_attempts` | No direct table grants to `anon` or `authenticated`. However, both roles have USAGE/SELECT/UPDATE on `username_signup_attempts_id_seq`. | The table and sequence are absent from this staging schema. |

All six production application tables have RLS enabled; that does not remove object privileges such as TRUNCATE, MAINTAIN, REFERENCES, or TRIGGER. Production's current migration history does not contain the four proposed hardening migrations; staging's migration history does. Production also still has broad default privileges for future `postgres`-owned public tables, sequences and functions. Staging's `postgres` defaults have been hardened. The managed `supabase_admin` defaults remain broad and cannot be altered by project migrations; do not attempt to impersonate or change that managed role. The detailed review reports no current application relations owned by `supabase_admin`; treat its defaults as a future-object ownership concern.

The four prepared migrations are:
1. `20261221203113_harden_public_table_privileges.sql`
2. `20261221214126_harden_public_sequence_privileges.sql`
3. `20261221225716_harden_public_function_privileges.sql`
4. `20261221225818_revoke_global_public_function_execute.sql`

Exact source commit and blob hashes for the four files are pinned in [PRODUCTION_DB_CHANGE_MANIFEST_2026-12-22.md](https://github.com/aniable77/ai-squad/blob/docs/launch-readiness-dec22-current-gates/PRODUCTION_DB_CHANGE_MANIFEST_2026-12-22.md). Recheck the PR #186 head and file hashes immediately before any production operation.

Migration 4 has a wider scope than the `public`-schema changes: it removes PostgreSQL's built-in global `PUBLIC EXECUTE` default for future functions created by `postgres` in every schema. It does not change existing functions or defaults for other owner roles. Per-schema defaults (including the current explicit Storage defaults for `anon`, `authenticated`, and `service_role`) remain additive. A staging-only attempt to runtime-probe a new Storage-schema function was denied by `permission denied for schema storage`; a follow-up read-only check confirmed no probe object remained, and no permission was widened. Before any production use, the database owner should inventory extension-managed functions and RLS/helper dependencies and confirm least-privilege explicit grants. Storage behavior is catalog-read only, not runtime-probed in staging.

| First-beta app and consent-first analytics | [PR #186](https://github.com/aniable77/ai-squad/pull/186) | Application-code head `3f15a095f00392a96b5b76cdece7133a8f7a6106` passed Frontend `51192719604`, isolated Pages artifact `51192719524`, and Chromium smoke `51192719492`. Current PR head `f9d71098ce3e6baa52241f8c33a584c6ab6b557a` adds review-document clarifications only; its Frontend `51211210097` (#1527), Pages artifact `51211210120` (#249), and Chromium smoke `51211210000` (#873) all passed. Pages outputs are CI artifacts only, not deployments. Application code is unchanged. | Open/draft/mergeable; not merged or deployed. Mocked analytics tests do not prove live PostHog delivery or legal sufficiency. |

The latest production Supabase security issue readback returned one warning: leaked-password protection is disabled. This is separate from the table-privilege migrations and was not changed by them. The current plan has a limitation; do not upgrade or enable a paid feature without the account holder's explicit decision.

### B2. Production username-signup pause status (read-only, 2026-12-22)

- Production `username-signup` is ACTIVE at version 3 and its live source has **no** beta-pause guard; it can proceed to Auth user creation after request validation.
- Staging `username-signup` is ACTIVE at version 6 and its live source has `USERNAME_SIGNUPS_ENABLED = false`, returning HTTP 403 before account creation.
- The same pause guard is proposed in draft PR #186; existing username/password login is a separate frontend/Auth flow and remains in the beta source.
- No production signup request, new user creation, Edge Function deployment, or Auth setting change was performed by this inspection.

The operator's production decision is separate from the app code review: approve or reject the controlled production function update, identify the exact target project, require a backup/rollback plan, and post-deploy verify the pause response while confirming existing-account login still works. Staging source inspection is not production proof.

### B3. Legacy Workers, deployed logging, and backup readiness

- [ ] For the legacy Maker and four specialist Workers, choose one disposition: **keep and secure**, **retire only after dependency verification**, or **temporarily restrict under a documented plan**. The current main frontend does not reference them, but a short metrics window does not prove there are no external/older clients. If retained, review end-user authentication, durable rate limiting, budgets and controlled source/deployment management. Do not disable routes or rotate shared secrets based only on absent recent metrics.
- [ ] Review Worker redaction per exact deployed source/version. The live scan of 11 Workers found 117 `console.error` calls: 111 pass error/reconciliation objects, three carry allowlisted `ph.status`, and three are static-only. Production router: 31 raw error arguments, persistent invocation logging at 100% sampling, query redaction on; PR #188 candidate remains undeployed. Staging deletion Worker: active version 12, 12 raw arguments across 15 calls, persistent logging at 100%, query redaction off; PR #189 snapshot and PR #192 integration source are not deployed. Five legacy specialists/Maker have master Observability off; staging router/chat/Stick Clash Arena return `observability: null`; five specialist Workers return conflicting top-level `observability.enabled=false` with nested `logs.enabled=true`; all 11 return `logpush=false`. A bounded Dec 15–22 UTC aggregate usage query returned 200 Workers events, all for account-deletion staging; no individual log contents were retrieved. None of the PRs has changed a deployed Worker. Confirm each live source and settings before a separately authorized rollout; do not inspect raw visitor logs.
- [ ] Approve an independent backup and restore design before any production database migration or account-deletion release. Supabase organization Free plan is confirmed; Supabase docs say daily automatic database backups are for paid tiers, and no manual export is verified. All three D1 databases have Time Travel-capable storage and current bookmarks, but the Cloudflare plan-specific retention limit remains unverified and no restore was tested. R2 listing returns 403 (not enabled), the account has zero Workflows and all 11 Worker schedules are empty. No independent off-site copy, retention/cadence, RPO/RTO, or restore drill exists. D1 exports can interrupt query service; Time Travel is not an off-site backup.
- [ ] Confirm whether the first beta can proceed without account deletion. The current PR #192 is draft; its tests are synthetic/mocked. The newest staging Worker source has not been deployed to staging and real hosted Google OAuth deletion acceptance has not passed. If deletion is required at beta, defer release until those items and cross-service retention/reconciliation decisions are closed.

### C. PostHog / analytics

- [ ] Decide whether optional analytics is needed for the beta. If no, keep it disabled. If yes, approve the consent-first approach only after qualified review.
- [ ] Confirm ownership of the exact production app origin before adding it to the currently empty PostHog authorized-app URL list.
- [ ] Decide whether approximate GeoIP enrichment is necessary. It is currently enabled and attaches approximate location fields; source-level diagnostic prints were removed in active function version 2, but platform pipeline-log retention/access/export/deletion remain unverified.
- [ ] Identify actual internal/test accounts through an operator-controlled process. The current dynamic cohort matches zero people; do not add guessed identities. Verify exclusion in the relevant PostHog products.
- [ ] Review actual PostHog project-member access in the provider UI and verify production build token/host configuration without disclosing secrets.

### D. Privacy & Terms facts and review

| Gate 3 supporting technical review | [PR #187](https://github.com/aniable77/ai-squad/pull/187) | Current head `c44cbb21faccf573c321d45309fd2ee207c53b78`; exact-head Frontend validation `51214534696` (#1545) passed. The brief now includes the all-11-Worker error/observability scan and the fresh backup/recovery recheck. | Supporting/internal review material only; not final policy approval or release authorization. |

The operator must supply or confirm the following before final policy text can be approved:

- [ ] Legal operator/entity name and responsible privacy contact.
- [ ] Monitored support/privacy/security contact and any required contact address.
- [ ] Operating jurisdictions, intended audience, minimum age, and guardian-consent/enforcement approach.
- [ ] Actual provider/model names, subprocessors, processing regions, data-use/training terms, retention, and deletion behavior.
- [ ] Retention and cleanup ownership for Supabase data, Cloudflare D1 quota/feedback/error records, Worker logs, PostHog events/profiles/logs, and backups/recovery copies.
- [ ] How verified access, correction, export, and deletion requests are received, authenticated, fulfilled, and tracked.
- [ ] User-content processing license, AI-output terms, complaint/safety handling, suspension/appeal rules, and policy-change/acceptance process.
- [ ] Formal reviewer identity/role, review date, conditions, and outcome.

A qualified privacy/legal reviewer must separately approve the audience/age approach, consent basis, jurisdiction-specific disclosures, user rights, retention/deletion wording, content license, consumer terms, disclaimers, and final Privacy Notice and Terms. Operator approval alone does not substitute for this review.

## 3. Work that can proceed after the operator supplies the inputs

Once the operator provides the staging OAuth setup and the decisions above, engineering can complete the remaining controlled acceptance work:

1. Reconfirm the exact PR heads and rerun CI after any requested edits.
2. Run real staging Google OAuth and two-disposable-account tests for account isolation, cloud sync, and cross-device persistence.
3. Run the account-deletion hosted staging acceptance with disposable accounts, verifying reauthentication, ownership checks, cross-service cleanup, retries/failure recovery, and no arbitrary-user deletion.
4. Execute any approved production security changes only through the responsible operator/database owner, then verify effective grants, signup behavior, login, and application regression checks.
5. Verify PostHog settings and the final consent flow against the operator's choices without exposing secrets or inspecting real user content.
6. Have the qualified reviewer approve the completed policies against the verified deployed behavior.
7. Perform final production smoke tests and record an explicit release authorization before any public release.

## 3A. Supporting operator-review material

The following internal review documents provide the detailed evidence behind the checklist. They do not themselves authorize changes. They are excluded from the Pages artifact, but the GitHub repository is public and the source files are publicly viewable:

- [Gate 3 operator review brief](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/OPERATOR_GATE3_REVIEW_BRIEF.md)
- [Detailed privacy/terms decision register](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/PRIVACY_TERMS_REQUIREMENTS_INTERNAL.md)
- [Production database privilege remediation review](https://github.com/aniable77/ai-squad/blob/polish/first-public-beta-ui/SECURITY_PRIVILEGE_REMEDIATION_REVIEW.md)
- [Production backup and restore review](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/BACKUP_AND_RESTORE_REVIEW_DESIGN.md)
- [Legacy Maker/specialist Worker disposition review](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/LEGACY_WORKER_DISPOSITION_REVIEW.md)
- [Account-deletion production review design](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/ACCOUNT_DELETION_PRODUCTION_REVIEW_DESIGN.md)
- [PR #185 source-branch integration review](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/PR185_SOURCE_BRANCH_INTEGRATION_REVIEW.md)

## 4. Deliberately excluded from this beta decision

- Account recovery remains a separate future project and is not reintroduced as a first-beta blocker.
- Billing remains optional and default-off. Do not spend time activating payments for the free-first beta.
- No production user records, account deletion, payment objects, production migrations, live policy publication, or production deployments are part of this packet.

## 5. Sign-off record

| Decision | Responsible party | Outcome / conditions | Date |
|---|---|---|---|
| Beta scope and free-first offer | Responsible adult/operator | [PENDING] | [PENDING] |
| Production security changes | Responsible operator + database owner | [PENDING] | [PENDING] |
| Analytics and provider settings | Responsible adult/operator | [PENDING] | [PENDING] |
| Privacy facts and operational contacts | Responsible adult/operator | [PENDING] | [PENDING] |
| Privacy Notice and Terms | Qualified privacy/legal reviewer | [PENDING] | [PENDING] |
| Final release decision / execution clearance | Authorized operator | GO decision reported by project owner; technical execution remains NOT YET CLEARED pending the listed gates and supervised verification. | 2026-12-22 (decision report) |

**Operator decision reported by project owner: GO. Technical release execution: BLOCKED / NOT YET CLEARED.** The reported GO is recorded in `OPERATOR_RESPONSE_RECORD_2026-12-22.md`; it does not prove that the production privilege fix, backup/restore, Worker redaction, hosted staging acceptance, or qualified privacy/legal review has been completed. Do not represent the service as launched or execute a production change until the exact remaining prerequisites and supervised verification are evidenced.


## Late Dec 22 — exact Worker settings and aggregate-ingestion update

This addendum supersedes the earlier “fields not returned” wording in this packet.

A direct Script Settings readback now covers all 11 deployed Workers:
- Production router: Observability enabled, 100% sampled persistent invocation logs, query-string redaction on.
- Account-deletion staging: Observability enabled, 100% sampled persistent invocation logs, query-string redaction off.
- Staging router, staging chat, and Stick Clash Arena: `observability: null`; no explicit Observability object returned. Do not infer effective collection state solely from that absence.
- Builder, Creator, Maker, Researcher, and Thinker: top-level `observability.enabled=false` but nested `logs.enabled=true`. These conflicting values require deliberate resolution; do not infer which wins.
- AI Squad backend: Observability enabled, 100% sampled persistent invocation logs, query-string redaction off.
- All 11 return `logpush=false`. Logpush is separate from Workers Logs collection.

A content-free aggregate usage query for 2026-12-15 00:00:00 through 2026-12-22 23:59:59 UTC returned 200 `cloudflare-workers` events, all attributed to `combinze-account-deletion-staging` (100 in each of the Dec 21 and Dec 22 UTC buckets). No other service appeared in that interval's breakdown. No individual log entries, prompts, attachments, or user payloads were opened. This is bounded ingestion evidence, not proof of permanent logging behavior.

Privacy package PR #195 is now at exact head `41a31b9b9e3eda26a620a4920b422d18db03ad56`; exact-head Frontend/legal-artifact validation `51223659557` (#1552) completed successfully. PR #195 remains open, Draft and mergeable; the policies remain internal drafts only.

No Cloudflare settings or Worker code, routes, bindings, secrets, schedules, deployments, log contents, databases, PostHog settings, public policy, or user data were changed by this readback or documentation refresh.


## Owner clarification — GO decision recorded (2026-12-22)

The project owner has explicitly clarified: **“Launch is a yes go.”** The operator decision is therefore recorded as **GO (reported by project owner)** in the operator response record. This supersedes the earlier ambiguity around whether the reported GO was tentative.

The technical release state is separate. Current evidence still shows the production Supabase privilege migrations are unapplied, production signup pause is undeployed, Worker redaction/settings work is not deployed, independent backup and tested restore evidence are absent, hosted staging OAuth/account-isolation acceptance is outstanding, and required Privacy & Terms facts plus qualified review are incomplete. Thus this packet records the GO decision while keeping technical execution blocked until those prerequisites are closed and verified. No production operation is performed by the decision record.

## Latest Supabase production/staging privilege recheck — 2026-12-22

A fresh read-only comparison was performed against production project `xijmhboevhtjqlirdsoc` and staging project `dkpxnlfzmpbszodjfljl`. The checks read migration history, effective privileges, public sequence inventory, and Supabase security issue summaries. No DDL, data write, migration, or project setting was changed.

### Migration history

- Production migration history still does **not** contain any of the four proposed privilege-hardening versions (`20261221203113`, `20261221214126`, `20261221225716`, `20261221225818`).
- Staging migration history contains all four versions. This is evidence that the migrations were recorded in staging, not production.

### Current effective grants

- Production `conversations` and `projects`: `authenticated` retains CRUD plus TRUNCATE, REFERENCES, TRIGGER, and MAINTAIN.
- Production `squad_memories`: both `anon` and `authenticated` retain CRUD plus TRUNCATE, REFERENCES, TRIGGER, and MAINTAIN.
- Production `app_control`: `anon` has SELECT plus MAINTAIN; `authenticated` has SELECT/UPDATE plus MAINTAIN.
- Production `admin_members`: `authenticated` has SELECT only. `username_signup_attempts` has no direct table privileges for `anon` or `authenticated`.
- Production has exactly one sequence in `public`: `username_signup_attempts_id_seq`, owned by `postgres`. Both `anon` and `authenticated` currently have USAGE, SELECT, and UPDATE; `service_role` retains USAGE.
- Staging confirms the intended reduced app-table grants: authenticated CRUD on conversations/projects/Squad Memory, SELECT on admin_members, anon SELECT and authenticated SELECT/UPDATE on app_control, and no client TRUNCATE/REFERENCES/TRIGGER/MAINTAIN. Staging has no `username_signup_attempts` table or public sequence, so it cannot directly verify removal from that production-only sequence. The existing rollback-only disposable-sequence probe remains the staging test evidence for the sequence revoke.

### Supabase security issue readback

- Production security checks completed. The only warning returned was **Leaked Password Protection Disabled**, which remains a separate plan-limited Auth setting. The one informational RLS-without-policy finding is `public.username_signup_attempts`; that is intentional for a server-only table because `anon` and `authenticated` have no direct table grants.
- Staging security checks completed with no reported security issues.

### Interpretation and remaining gate

This readback reconfirms that production retains the exact privilege exposure the four migrations are designed to address, while staging reflects the expected reduced table grants. It does not authorize or perform production execution. Before any production change, the database owner must still review the exact files and target, confirm an independently recoverable backup and rollback plan, approve a change window, supervise the migration, then verify effective table/sequence/function privileges and application smoke tests. Migration 4's cross-schema effect on future `postgres`-created functions remains subject to extension/helper-function dependency review; the Storage-schema runtime probe was not completed in staging and must not be described as passed.

No production or staging schema, grant, user record, application data, secret, Auth setting, Worker, Edge Function, PostHog setting, or deployment was changed by this recheck.

### Default-ACL catalog comparison — same read-only recheck

A direct `pg_default_acl` / `aclexplode` comparison for objects created by `postgres` further confirmed:

- **Production, `public`:** default table privileges include the broad client-role grants for `anon` and `authenticated`; default sequences include USAGE/SELECT/UPDATE for both; schema-scoped function defaults include EXECUTE for both. The implicit PostgreSQL global `PUBLIC EXECUTE` default is not represented as a row in this schema-scoped ACL output and must be considered separately.
- **Staging, `public`:** the catalog contains no `anon`, `authenticated`, or `PUBLIC` default entries for tables or sequences. Function defaults are limited to `postgres` and `service_role`; the global function default ACL contains only `postgres` EXECUTE. This is consistent with the staged table, sequence, per-schema function, and global function migrations.
- **Staging, `storage`:** explicit schema defaults for `anon`, `authenticated`, and `service_role` remain present, including function EXECUTE. The global function revoke did not erase those per-schema entries in the catalog. However, the separate Storage runtime probe was blocked by schema permissions; this is catalog-level evidence only, not an extension-upgrade or runtime acceptance test.
- The catalog query was read-only. It did not change defaults, extensions, schemas, or grants.

The cross-schema global function change therefore has a clear remaining review requirement: before any production use, the database owner must inventory extensions and helper/RPC functions that may be created by `postgres` in any schema, and explicitly grant only the callers they require. Do not widen Storage permissions to make a test pass.

## Production username-signup pause — live/source comparison

A read-only comparison checked the current `main` frontend/function files, the draft PR #186 source, and the deployed production/staging Edge Function metadata and source.

- **Current `main` frontend:** still shows the `Create account` control and signup mode, and calls the production `username-signup` endpoint. Current `main/index.html` blob: `27caa0141ea98a87eaa1f49301fb175424625556`.
- **Deployed production function:** `username-signup` is ACTIVE version 3, `verify_jwt=false`, and contains no `USERNAME_SIGNUPS_ENABLED` pause guard. Its source continues through the signup rate-limit RPC to `admin.auth.admin.createUser(...)`. It is not paused.
- **Deployed staging function:** ACTIVE version 6, `verify_jwt=false`, with `USERNAME_SIGNUPS_ENABLED = false`; the guard returns HTTP 403 before reading the request body or creating the service-role client. Its current origin allowlist uses a production-origin fallback for any non-staging project URL.
- **Draft PR #186:** the UI presents the pause notice, removes the new-account switch and direct signup endpoint call, and retains the existing `signInWithPassword` login path. Its Edge Function source hard-codes the pause guard false (signup disabled), explicitly recognizes the known staging and production project URLs, and sets the allowed-origin list empty for an unknown project URL. Function file blob: `0f21924ef5d2d19ef8c5dd385b086a36fb6c1477`.
- The frontend validator checks that the pause guard is before request-body reading and service-role client creation, that the UI no longer exposes signup, and that existing username login, Google, and guest mode remain. The browser suite uses synthetic/intercepted Auth and Worker requests; it verifies existing-account login does not call either signup endpoint, but it is not a live production or hosted staging acceptance test.
- Production and staging function metadata both report `verify_jwt=false`; the endpoint is therefore intentionally unauthenticated at the JWT layer. The pause is enforced in the server-side function source when deployed, not by UI hiding or CORS alone.

**Current production status:** both the production UI and production Edge Function still permit the existing username/password signup flow. PR #186 is open/draft and has not been merged/deployed. The proposed pause remains a critical release action requiring the responsible operator to recheck the exact source and target project, approve a change window and rollback path, supervise the production Edge Function deployment and frontend release, then verify new signup returns 403 while existing-account login and Google/guest access still work. No production signup test, deployment, user creation, or Auth setting change was performed by this comparison.

## PostHog consent and capture review — 2026-12-22

A read-only comparison reviewed current `main`, the PR #186 beta source, its privacy validator, and current PostHog documentation for the Web SDK.

### Production `main` versus draft

- Current `main/index.html` initializes PostHog from the document head without checking an analytics-consent choice. It configures automatic pageviews, page-leave capture, and Web Vitals, and the Auth listener identifies a signed-in UUID or resets on sign-out. This is the deployed-source posture until an approved release changes it.
- Draft PR #186 injects the project token and regional API host at build time, fails closed if either is missing/invalid, and defers creating/requesting the PostHog SDK asset until `combinze_analytics_consent_v1` is explicitly or previously stored as `granted`. Pending/denied consent does not initialize the SDK or send a PostHog asset, event, or flag request. An explicit choice is handled by the Combinze UI and persisted in local storage; the user can later change it in Settings.
- The draft initializes with `opt_out_capturing_by_default: true` and `opt_out_persistence_by_default: true`, then opts in only after confirming the saved choice is still granted. It sets `advanced_disable_flags: true` so initialization does not make the `/flags` request; that also disables remote configuration, so Web Vitals, autocapture, recording, and other desired features must remain explicitly configured. The draft explicitly keeps DOM autocapture, performance/Web Vitals, console logging, and session recording off; pageviews are manually sent once after consent; page-leave capture remains enabled; and custom events are metadata-only. Identity uses the stable Supabase user UUID only after consent.
- The consent notice discloses the PostHog asset-host request, event types, IP receipt, raw-IP discard, GeoIP enrichment categories, account-ID linkage, disabled performance/recording, and the ability to change consent.
- PR #186 now includes a `before_send` consent check: if the current stored/runtime choice is no longer `granted`, it returns `null` before a newly captured event enters the SDK queue. This is defense-in-depth for captures that reach the SDK after withdrawal; it does **not** purge events that were already admitted to the queue while consent was granted. The privacy validator asserts this capture-time guard.

### Consent-withdrawal queue residual

PostHog's current data-collection documentation explicitly warns that events already queued on the device can still be sent after a user opts out. The Web SDK reference documents `shutdown()` as a best-effort queue flush, not a discard operation; the documentation search did not identify a supported browser API to purge the already-queued batch. Thus the PR #186 `before_send` check only suppresses future captures reaching that hook after the choice changes; it cannot retroactively remove earlier events already in memory or in flight. The current draft also calls `reset()` and `opt_out_capturing()`, which stop subsequent capture and reset identity but do not establish a queue-purge guarantee.

Treat this as a documented residual for qualified privacy review: a small amount of metadata captured while consent was granted may still be transmitted after the user withdraws consent if it was already queued. Do not tell users or reviewers that withdrawal guarantees unsending events already captured. Do not use `shutdown()` as a supposed remedy because it flushes queued events. If a strict guarantee is required, obtain a provider-supported queue-discard mechanism or redesign/review the capture/transport model before publication.

### Documented tradeoff and review boundary

Current PostHog guidance recommends loading the SDK opted out rather than gating the script itself. It warns that gating prevents counting visitors who ignore or dismiss the banner and prevents the SDK from handling a later choice during that session. Combinze's draft deliberately chooses the stricter no-PostHog-request-before-choice posture instead; the tradeoff is that pending/denied visits are absent from PostHog visitor metrics. The app's own local consent UI can still record a later allow choice and load the SDK at that time. This is a product/privacy decision, not a claim that one approach is a universal legal requirement; retain it pending the responsible operator's and qualified privacy review.

The draft's `advanced_disable_flags: true` also means PostHog feature flags, surveys and remote project configuration are not available through that SDK instance unless a separately reviewed change re-enables/supplies the needed configuration. The current reviewed frontend does not rely on PostHog feature flags for core access or safety behavior. Do not remove this setting without reviewing whether new remote-config-dependent features have been introduced.

### Validation

- PR #186 current source head after the PostHog capture-time consent guard and wording correction: `722fa0533f0ea474c5533d99b738bf4d1531ca35`.
- Exact-head Frontend validation run `51226581987` (#1563) completed successfully. Its validation job included the PostHog privacy validator and passed.
- Prior-head checks for `b9e8f81f4211cfefe911892bd9d163ac2a093d85`: Frontend #1563 (`51226581987`) passed, staging Pages artifact #252 (`51226581997`) passed, and Chromium browser smoke #875 (`51226582002`) passed. After the follow-up wording-only source/test correction, current head `722fa0533f0ea474c5533d99b738bf4d1531ca35` passed Frontend #1566 (`51226826065`) and staging Pages artifact #255 (`51226826060`); current Chromium browser smoke #877 (`51226826047`) was still in progress at this packet update. The Pages artifact is a CI artifact only and was not deployed.
- PR #186 remains open and Draft; no change is in production. The consent-first code, privacy guard, and regression assertion are proposed source changes only.
- PostHog settings were not changed. No event data was queried or altered, no visitor recordings were opened, and no production or staging deployment was performed.

Relevant current PostHog references: [data collection and consent](https://posthog.com/docs/privacy/data-collection), [JavaScript Web SDK reference](https://posthog.com/docs/libraries/js/1.x.x), and [JavaScript SDK configuration](https://posthog.com/docs/libraries/js/config).

### Follow-up precision and exact-head CI — latest source head

The latest PR #186 source head is `722fa0533f0ea474c5533d99b738bf4d1531ca35`. Its only change after `b9e8f81f4211cfefe911892bd9d163ac2a093d85` clarified in a source comment and validator message that `before_send` is a capture-time filter before queue insertion, not a way to purge previously queued events.

Exact-head CI:
- Frontend validation #1566 (`51226826065`) — success; the updated privacy validator passed.
- Staging Pages artifact #255 (`51226826060`) — success; the artifact was built and validated but not deployed.
- Chromium browser smoke #877 (`51226826047`) — in progress at the time of this update, during Playwright installation. Its result must be checked before claiming the browser suite passed on this exact head.

PR #186 remains open and Draft. The code is not deployed to production.

## Cloudflare Worker exception-log redaction — live source and draft verification

A fresh read-only Cloudflare content/version read was compared with GitHub source. No Worker source, deployment, binding, secret, route, setting, or log record was changed.

### Production Agent Router

- The active `combinze-agent-router` deployment is version **27**, version ID `a42d6a6b-b2ae-4104-b15d-50d93b6a2150`, at 100% allocation; the active deployment record was created 2026-12-16 06:48:37 UTC.
- Its deployed `worker.js` module was hashed in the Cloudflare execution environment with SHA-256. The result exactly matches a SHA-256 calculated from the current `main/worker.js` contents: `2cdd8323c432c4dc8d185747688483b89f5154bec2c3d9a40439839d61019caf`. Both byte lengths are 33,628. This establishes that the deployed module matches the current `main/worker.js` at this check; it does not mean the redaction patch is deployed.
- The live Worker settings readback still shows Observability enabled, persistent invocation logs enabled at 100% sampling, query-string redaction enabled, traces disabled, and Logpush false. Query-string redaction does not suppress exception objects in `console.error`.
- The current live/main source has 32 `console.error` calls: 31 include a caught error/exception argument and one carries the allowlisted `ph.status` metadata.

### PR #188 production-router candidate

- PR #188 remains open, Draft and mergeable at head `d4ebb65f35720800af2a2186366b454ef77f10ad`.
- The source patch changes only logging arguments in `worker.js`: all 32 calls now meet the validator contract of a static message, with one allowlisted `ph.status` value; no raw exception object or dynamic exception argument remains. The related validator and workflow are the other changed files.
- Frontend/source validation run `50942297029` (#1254) passed on this PR head.
- GitHub compare confirms the branch is four commits ahead of `main`, with only three changed files: `worker.js`, `scripts/validate-worker-error-logging.mjs`, and the workflow. The source patch does not change routes, request handling, budgets, or AI behavior. It is a source-only candidate; no deployed Worker changed.

### PR #189 other-Worker review snapshots

- PR #189 remains open, Draft and mergeable at head `8bec3f805a82e80b553547b7c16cae101dd3124c`.
- A fresh parser pass across all eight snapshot source files counted **85 `console.error` calls** and found **zero invalid argument lists**. Exactly two calls preserve the explicitly allowlisted `ph.status`; the rest are static-message-only.
- Counts by snapshot: account-deletion staging 15; staging router 32; staging chat 32; Builder 1; Creator 1; Maker 2; Researcher 1; Thinker 1.
- Worker snapshot validation run `50947877793` (#1) and Frontend validation `50947877723` (#1273) passed on that exact head.
- The snapshots were retrieved on 2026-12-21 and are explicitly marked **review-only / do not deploy**. They do not include live bindings/configuration, and the staging deletion Worker must remain pinned to staging and only be exercised with disposable test identities. Do not substitute staging router/chat snapshots for the production router.

### Release boundary

These checks establish source correctness and test evidence only. Production Agent Router still runs the unredacted version 27 source until a separate exact-scope, operator-reviewed Worker deployment is carried out and verified. PR #188/#189 are not deployment authorization. No raw visitor logs were opened. No Worker, log, binding, setting, secret, route, deployment, user data, or production/staging environment was mutated during this verification.

## D8 — current backup entitlement and destination recheck (2026-12-22)

A fresh Supabase organization readback confirms Combinze remains `free` / `tier_free`. Current Supabase guidance (updated Oct 30 / Nov 12, 2026) confirms:
- Free projects have **no automatic daily database backups**.
- Pro daily backups retain 7 days; Team 14 days; Enterprise up to 30 days.
- Free projects should use regular CLI exports and maintain off-site copies.
- Database backups exclude Storage object bytes.

References: [Supabase Free-plan backup FAQ](https://supabase.com/kb/faqs/platform/free-plan-backups), [Supabase Database Backups guide](https://supabase.com/docs/guides/platform/backups).

The current D1 inventory still returns three databases on the production storage version. The Time Travel bookmark endpoint returns a current bookmark for all three:
- `combinze-usage-ledger` — `e628e6ff-36fb-4279-b81e-5fcead4e7e7b`
- `combinze-account-deletion-staging` — `c1814892-8d9e-494c-8bed-81c4cc19098d`
- `combinze-chat-staging` — `902c446d-5765-4b76-a58c-6487badebb1b`

The current [Cloudflare D1 Time Travel guide](https://developers.cloudflare.com/d1/reference/time-travel/) (updated Dec 8, 2026) specifies 7 days on Workers Free or 30 days on Workers Paid. The actual Workers plan remains **unverified**: the Cloudflare subscription/billing endpoint returns 403 because the connected session lacks `Billing Read`. Do not infer a plan or retention window from current bookmarks. No restore was tested.

R2 bucket listing still returns HTTP 403 / code 10042 (“Please enable R2 through the Cloudflare Dashboard”). Current [R2 getting-started guidance](https://developers.cloudflare.com/r2/get-started/) says enabling R2 involves a Dashboard subscription/checkout step, even though included free monthly usage exists. Account eligibility, terms and usage require an account-owner decision; no subscription, checkout, bucket, Workflow or Worker schedule was created. The connector also lacks Billing Read scope, so account subscription details cannot be independently confirmed.

**D8 remains Pending.** There is no exported, encrypted, off-site Supabase dump; no D1 export or independent copy; no verified restore drill; no approved destination, retention, key custody, cadence, RPO/RTO or named restore owner. D1 Time Travel is same-account recovery, not a portable off-site backup. D1 exports can interrupt queries while running and must be scheduled only in an approved low-traffic window with active polling.

Supporting runbook update: [PR #187 — BACKUP_AND_RESTORE_REVIEW_DESIGN.md](https://github.com/aniable77/ai-squad/blob/docs/privacy-terms-requirements/BACKUP_AND_RESTORE_REVIEW_DESIGN.md), latest documentation head `0e38c3138a40e14a6659dfe1d06c113f9f50434b`. This new supporting-doc head has no exact-head Actions run or combined status returned yet; earlier #1545 applies only to its previous head. No database, D1, R2, subscription, billing, backup, restore, or production/staging configuration was changed by the recheck.

## Staging Google OAuth and account-isolation acceptance — exact setup boundary

The staging Supabase project URL was read directly as **https://dkpxnlfzmpbszodjfljl.supabase.co**. The last recorded live staging OAuth probe returned “Unsupported provider: provider is not enabled”; the connected Supabase tool surface cannot read or change social-provider credentials/configuration. Reconfirm the provider state in the Supabase Dashboard before treating this as current.

### Keep the three redirect settings distinct

The PR #186 browser code calls signInWithOAuth with provider "google", redirectTo set to location.origin + location.pathname, and query parameter prompt=select_account. Therefore:

1. **Google Authorized JavaScript origin:** the stable HTTPS origin of the actual hosted staging frontend only (scheme + hostname + optional port; no app path). The CI Pages artifact is not deployed and is not a staging hostname. The responsible operator must identify/provision the stable staging URL before the origin can be entered.
2. **Google Authorized redirect URI:** the callback URL displayed by the staging Supabase Dashboard under Authentication → Sign In / Providers → Google. It belongs to Supabase Auth, not the app. Its expected project-specific shape is https://dkpxnlfzmpbszodjfljl.supabase.co/auth/v1/callback; use the exact callback shown in the Dashboard rather than relying on the example shape.
3. **Supabase Auth Redirect URLs allowlist:** the exact hosted staging app URL produced by location.origin + location.pathname (including the app path). This is where the browser returns after Supabase completes the Google callback. It is not the Google-to-Supabase callback URI. Set the Site URL separately as the approved fallback.

Current Supabase references: https://supabase.com/docs/guides/auth/social-sign-in/auth-google and https://supabase.com/docs/guides/auth/redirect-urls. The Google client should be a separate Web application OAuth client for staging; do not reuse production credentials. Keep its client secret only in the Supabase staging provider configuration/approved credential manager, never in Git, PR text, the browser, logs, or this chat.

### Controlled acceptance checklist

After the responsible operator has provisioned the stable staging origin and enabled Google only in the staging Supabase project:
- [ ] Confirm the Google OAuth web client uses the staging app origin and exact staging Supabase callback URI.
- [ ] Confirm the staging Supabase redirect allowlist includes the exact app URL generated by the current redirectTo code.
- [ ] Use two operator-controlled disposable Google identities; do not use customer or production user accounts.
- [ ] Complete sign-in for identity A, verify the provider is Google and record only a non-sensitive test reference.
- [ ] Create synthetic staging-only conversation/project/memory state under A; sign out.
- [ ] Sign in as identity B on the same browser and verify none of A's cloud rows appear or can be modified.
- [ ] Repeat across a second clean browser/device to validate account switching and cross-device persistence.
- [ ] Sign out B, sign back in as A, and confirm A's own state persists without B's state leaking.
- [ ] Verify RLS/ownership from both sessions with read-only/controlled test operations; capture aggregate outcomes, not user content or tokens.
- [ ] Test cancelled authorization, an unapproved redirect, and provider error handling; confirm no partial session or wrong-account cache survives.
- [ ] Keep the production OAuth client and production provider settings untouched.

PR #186 now has a Frontend validator assertion that the Google handler uses provider "google", returns to location.origin + location.pathname, and requests prompt=select_account. This is a source assertion only; it does not prove provider configuration, hosted OAuth, or RLS isolation.

**Current blocker:** the stable hosted staging frontend origin and operator-owned Google OAuth client/configuration are not available in the connected project evidence. Until those exist, real staging OAuth and two-account acceptance cannot be completed. Do not substitute the Pages CI artifact or call a mocked browser test a hosted OAuth test. No OAuth client, provider setting, secret, account, database row, or production/staging deployment was changed by this review.

## Supabase RLS policy comparison for staging identity acceptance — 2026-12-22

A fresh read-only pg_policies/catalog comparison was run against production project `xijmhboevhtjqlirdsoc` and staging project `dkpxnlfzmpbszodjfljl`. No user rows were read and no database changes were made.

- Both environments have RLS enabled (but not FORCE RLS) on `conversations`, `projects`, `squad_memories`, `admin_members`, and `app_control`.
- Both environments expose the same owner-scoped authenticated CRUD policy pattern on `conversations`, `projects`, and `squad_memories`: SELECT/DELETE `USING auth.uid() = user_id`; INSERT `WITH CHECK auth.uid() = user_id`; UPDATE has both `USING` and `WITH CHECK auth.uid() = user_id`.
- `admin_members` has authenticated SELECT only where `auth.uid() = user_id`.
- `app_control` allows public SELECT for emergency status and authenticated UPDATE only when a matching admin-membership row exists; the UPDATE policy has both USING and WITH CHECK.
- Production `username_signup_attempts` has RLS enabled and no client policy; its direct table grants remain absent. Staging does not contain this production-only table.

This is policy-catalog evidence only, not a real two-user acceptance test. It does not prove Auth session separation, actual cross-user reads/writes, cloud sync, or device switching. Production also retains the separately documented excessive object grants (including TRUNCATE/MAINTAIN) despite RLS; RLS does not constrain those privileges.

The controlled staging acceptance still requires two operator-controlled disposable identities after the staging Google provider is enabled and the stable staging frontend origin/redirects are configured. Test that A's conversations/projects/memories are invisible and unmodifiable as B, and vice versa, on the same browser and across a separate clean browser/device. Do not use production identities or expose user content in test output.

## Account deletion source review and current-beta drift — 2026-12-22

PR #192 ([account-deletion integration proposal](https://github.com/aniable77/ai-squad/pull/192)) was rechecked against current beta source and its exact branch history.

### Branch and CI status

- PR #192 head: `47845de2fa6829cf8414dd7bffd3560a85349017`; original base snapshot: `4001eafda0eed3d3a2577ac76f03702ef40cf8fd`.
- Current beta head: `27e98dcacb05b44fbfa20082ff3e2e7545e733fe`.
- Fresh compare reports **15 commits ahead / 85 commits behind**. PR metadata still reports mergeable, but the branch is out of date and has not been reconciled with today's beta branch.
- Exact PR-head Frontend validation #1358 (`50959994894`) and Chromium browser smoke #816 (`50959994870`) both passed on the old PR head. They do not validate a rebased/current-base integration.
- The current beta frontend validator now asserts the Google OAuth current-app redirect and `prompt=select_account`; PR #192's validator predates that assertion. The current beta browser suite also has newer checks for consented page-exit analytics disclosure, mobile export wording, and signed-in project/chat/memory delete plus sync-concurrency handling. The PR #192 browser suite contains the synthetic account-deletion scenario but not those newer assertions. Preserve them during integration.
- The PR #192 browser source still contains the newer high-level beta behaviors (signup paused, consent-first PostHog with capture-time consent guard, Google account-selection prompt); branch drift is therefore principally an integration/history/test-suite problem, not evidence those features are absent from the HTML.

### Code review — safeguards present

A source-only review of `worker.js`, `index.html`, the production D1 migration, staging Worker, validators and test suites confirmed:
- Supabase verifies the bearer session at `/auth/v1/user`; the Worker binds the verified subject to a signed, session-scoped JWT AMR event and requires an allowed interactive method no older than five minutes.
- Exact production Supabase project URL, explicit publishable key, service-role secret, Combinze origin, JSON content type/body cap, per-account limiter, and exact typed destructive confirmation are required.
- Admin-membership lookup fails closed, and all administrator accounts are blocked pending an explicit admin-transfer policy decision.
- One hashed-user-key operation lock serializes concurrent requests. D1 account-linked usage/feedback cleanup is validated before the Auth admin deletion call. Uncertain Auth/D1 outcomes retain a support reference and a locked reconciliation state rather than silently permitting retry.
- Browser code verifies a successful Auth deletion response before clearing account-scoped chats/projects/memory/saved prompts, removing remembered identifiers, invalidating in-flight account sync, and locally signing out.
- Regression suite includes invalid/missing origin, bad session, stale/future/wrong AMR, admin protection, rate-limit failures, missing migration, oversized/malformed requests, concurrent duplicate requests, Auth timeout/202/failure cases, D1 cleanup failures, and completion-record reconciliation cases. These are synthetic/unit/browser mocks, not hosted customer-account tests.

### Remaining unresolved account-deletion decisions

- **Reconciliation identity:** the ledger keeps only a purpose-prefixed SHA-256 user key. An operation reference cannot directly resolve the Auth subject. The separate reconciliation design remains a proposal; choose a least-privilege private correlation mechanism, approve key/access/audit controls, and define its retention before implementation.
- **Operation-ledger retention:** completed/failed pseudonymous references have no approved retention/destruction period. Define status-specific retention, unresolved-operation holds, and auditable deletion.
- **Admin policy:** current code blocks every administrator, not only the last administrator. An explicit owner/operator policy is needed for admin transfer and any exceptional case.
- **D1 and platform cleanup scope:** the flow deletes Auth-owned relational rows via cascade plus the targeted D1 usage/feedback rows and browser-local account keys. Guest records, provider backups, Worker logs, analytics and other provider-side remnants follow separate policies; no complete account-wide erasure guarantee is established.
- **Hosted acceptance:** staging Google provider/configuration and stable app origin are not available. No real OAuth deletion run with disposable accounts has passed.
- **Staging deployment:** deployed account-deletion Worker remains at version 12 with 12 raw error/reconciliation console arguments and query-string redaction disabled. PR #192 staging source is not deployed; CI only performs health and negative-route checks, not a valid deletion.
- **Production deployment:** the proposed production D1 operation migration is unapplied, and no production Worker configuration/deployment, independent backup/restore, rollback runbook, or supervised execution has been completed.

Account deletion remains a draft capability and is not reintroduced as a first-beta blocker by this review. Do not merge or deploy PR #192 until it is reconciled with the current beta, the newer frontend/browser checks are preserved, and the unresolved operator/privacy/hosted-acceptance items are decided. No production/staging schema, D1, Auth account, Worker, binding, secret, route, provider setting, visitor record or user data was changed by this review.

### Complete public-schema relation inventory — latest privilege scope check

A further read-only production/staging `pg_class` inventory checked ordinary and partitioned tables, views, materialized views, foreign tables, and sequences, with effective `anon` and `authenticated` privileges for every supported table operation (including PostgreSQL 17 `MAINTAIN`).

- Production `public` currently contains exactly six ordinary tables—`admin_members`, `app_control`, `conversations`, `projects`, `squad_memories`, and `username_signup_attempts`—plus one sequence `username_signup_attempts_id_seq`. No public views, materialized views, foreign tables, or partitioned tables were returned by this query.
- The four proposed migrations' current scope therefore covers every relation and sequence returned in the production `public` inventory at this check.
- Production effective grants re-confirmed the previous findings: `app_control` has MAINTAIN for both browser roles; `conversations` and `projects` have authenticated TRUNCATE, REFERENCES, TRIGGER, and MAINTAIN; `squad_memories` has broad grants to both `anon` and `authenticated`; and the signup-attempt sequence has client USAGE/SELECT/UPDATE.
- Staging `public` contains the five shared app tables, no signup-attempt table/sequence, and no other relation types returned by the query. The staged table privileges show no client TRUNCATE/REFERENCES/TRIGGER/MAINTAIN and only the intended row-level CRUD/read/update grants.
- This is a bounded catalog inventory at the time of the query, not a guarantee future migrations won't add public objects. Add any future app table, view or sequence to the least-privilege review before exposure.
- The fourth migration's scope is intentionally wider: the implicit global default for future `postgres`-created functions across schemas. PostgreSQL documents that per-schema defaults are additive to global defaults and per-schema REVOKE cannot remove a privilege granted globally; the global revoke is therefore required. Existing functions are unchanged. Staging catalog evidence shows explicit `storage`-schema defaults remain, but Storage runtime behavior was not probed successfully because schema permissions denied the test.
- Reference: [PostgreSQL ALTER DEFAULT PRIVILEGES](https://www.postgresql.org/docs/current/sql-alterdefaultprivileges.html).

No production or staging grant, schema, object, function, data, or configuration was changed by this query.

## Existing PostgreSQL function EXECUTE grants and extension-upgrade scope — latest read-only recheck

A read-only `pg_proc`/ACL and `pg_extension` comparison was run against production and staging. It did not modify a function, extension, default ACL or grant.

### Current Combinze-owned public functions

Production has four `public` functions owned by `postgres`:
- `combinze_is_admin()`: SECURITY INVOKER; EXECUTE explicitly available to `authenticated` and `service_role`, not `anon`.
- `combinze_admin_overview()`: SECURITY DEFINER with empty pinned search_path; EXECUTE available only to `service_role`, not `anon` or `authenticated`.
- `reserve_username_signup_attempt(text)`: SECURITY DEFINER with empty pinned search_path; EXECUTE available only to `service_role`.
- `rls_auto_enable()`: SECURITY DEFINER with `search_path=pg_catalog`; EXECUTE available only to `service_role`.

All four have explicit EXECUTE ACL entries. The public default-privilege migration does not revoke or alter existing functions; it changes defaults only for functions created after it. The staging public-function test already recorded in the engineering evidence created a disposable function inside a transaction and rolled it back; its new grant state reflected the hardened future defaults (no browser-role EXECUTE, explicit service-role EXECUTE).

### Installed extension functions

The same three extensions are installed in both projects and all are owned by `postgres` in schema `extensions`:
- `pgcrypto` 1.3 — 36 functions, all with explicit ACLs.
- `uuid-ossp` 1.1 — 10 functions, all with explicit ACLs.
- `pg_stat_statements` 1.11 — 3 functions, all with explicit ACLs.

Their effective EXECUTE permissions are the same in production and staging: 48 of the 49 functions are executable by `anon`, `authenticated`, and `service_role`; the remaining `pg_stat_statements_reset` signature is not executable by those client roles. These are explicit ACL entries on the installed functions, not reliance on the current default. The existing grants therefore remain unaffected by changing future defaults.

### Default-ACL difference and remaining extension review

- Production has explicit `public` per-schema defaults granting EXECUTE to `anon`, `authenticated`, and `service_role`, plus PostgreSQL's built-in global `PUBLIC EXECUTE` default.
- Staging has the public-schema defaults reduced to `postgres` and `service_role`, and its global function default contains only `postgres` EXECUTE. The explicit `storage` schema defaults for `anon`, `authenticated`, and `service_role` remain; there is no separate `extensions` function default ACL in either database.
- Migration 3 removes browser-role and PUBLIC defaults for future `postgres`-created functions in `public`. Migration 4 removes the implicit global PUBLIC default for future `postgres`-created functions in every schema, including `extensions`.
- This does **not** change current extension function ACLs. It does mean a future extension install/upgrade that creates a *new* function as `postgres` in `extensions` will not receive the old implicit PUBLIC EXECUTE. The extension installation/upgrade script or the operator may need an explicit grant for the roles that are meant to call it.
- Both projects currently have the same installed extension versions and explicit function ACL shape. No extension upgrade was attempted, and no future extension script was inspected or executed. Before the production global-default migration, the database owner should review planned extension upgrades and verify their function grants in staging after the defaults are applied. Do not restore a broad global EXECUTE default merely to make an extension upgrade succeed.

Reference: [PostgreSQL ALTER DEFAULT PRIVILEGES](https://www.postgresql.org/docs/current/sql-alterdefaultprivileges.html).

No production or staging function, extension, schema, grant, default ACL, user row, secret, provider setting or deployment was changed by this audit.


## Worker exception-log validator hardening and exact-head CI — 2026-12-22

### Production Agent Router candidate — PR #188

- Current PR head: `29f6eaeaa85a0e7664629ba8388716eb5c2085e8`.
- Exact-head Frontend validation run [51235008180](https://github.com/aniable77/ai-squad/actions/runs/51235008180) (#1584) completed successfully. Both the existing frontend validator and the Worker error-logging privacy step passed.
- The candidate removes raw caught-exception arguments from the 31 affected production-router `console.error` calls. The allowlisted numeric `ph.status` field remains; all 32 calls validate.
- The scanner now ignores comments/string/template text while checking template expressions, direct calls, comments-separated calls, optional chaining, computed `console["error"]` calls, and indirect logger references. Its nine regression fixtures passed.
- The reviewed `worker.js` diff changes only logging arguments; it does not alter route behavior, authorization, responses, bindings, or configuration.
- PR #188 remains open and Draft. The live production router remains on the unredacted deployed version; this PR has not been deployed.

### Other Worker review snapshots — PR #189

- Current PR head: `66193061203fa89e148ddb6a7841435ada995099`.
- Exact-head Frontend validation run [51235203552](https://github.com/aniable77/ai-squad/actions/runs/51235203552) (#1585) completed successfully.
- Dedicated Worker snapshot validation run [51235203547](https://github.com/aniable77/ai-squad/actions/runs/51235203547) (#2) completed successfully. JavaScript syntax checks passed; the strengthened scanner validated all 85 `console.error` calls across eight review-only snapshots, and all nine scanner regression fixtures passed.
- The staging account-deletion snapshot is review-only. The live staging Worker remains version 12; its previous read-only audit found 12 raw error/reconciliation arguments across 15 calls, persistent invocation logging at 100% sampling, and `redact_query_string=false`. Source redaction does not change those live settings.
- PR #189 remains open and Draft. The other seven snapshots are not a deployment package and must be reconciled individually against their deployed Worker versions before any separately authorized change.

### Release boundary

Both PRs remain review candidates. No Worker source, deployment, route, binding, secret, observability setting, log, database, visitor data, or user configuration was changed during this work. Production-router and staging-worker live logging remediation remain outstanding until a responsible operator reviews the exact candidates and separately authorizes the relevant deployments/settings changes.


## Exact-head recheck — 2026-12-23 UTC

This read-only checkpoint supersedes older PR-head/run references above wherever they differ. Every workflow result below is tied to the exact SHA shown; CI success is not deployment or production approval.

| PR | Exact current head and base | Exact-head checks | Current boundary |
|---|---|---|---|
| [#186](https://github.com/aniable77/ai-squad/pull/186) | `27e98dcacb05b44fbfa20082ff3e2e7545e733fe` on `polish/first-public-beta-ui`, based on `main` `2a26e4f0e3b2f80a3589a30d12a65d621609b134` | Frontend `51228203962`, isolated Pages artifact `51228203819`, Chromium browser smoke `51228203965` — all completed successfully. | Open, Draft, mergeable; not merged or deployed. The Pages result is an artifact only. Hosted Google OAuth, two-identity cloud-sync/RLS acceptance, production privilege remediation, signup-pause deployment, and qualified privacy/legal review remain separate gates. |
| [#192](https://github.com/aniable77/ai-squad/pull/192) | `47845de2fa6829cf8414dd7bffd3560a85349017`, originally based on `4001eafda0eed3d3a2577ac76f03702ef40cf8fd` | Frontend `50959994894` and Chromium `50959994870` passed on this old head. | Open, Draft. A fresh comparison with current beta `27e98dcacb05b44fbfa20082ff3e2e7545e733fe` is diverged: this proposal is 15 commits ahead and 85 behind, with the old snapshot as merge base. Its prior tests do not validate a current-base integration. Do not merge until reconciled and retested. |
| [#193](https://github.com/aniable77/ai-squad/pull/193) | `a071d605cd1605a0d8050bbcfd27e6af52f12f32` on `feature/monthly-billing-current-main`, based on current `main` | Stripe billing scaffold tests `51180930792` and Frontend validation `51180930810` — both completed successfully. | Open, Draft, mergeable. No live Stripe sandbox acceptance or production lifecycle is evidenced. Billing remains optional and off for the free-first beta. |
| [#195](https://github.com/aniable77/ai-squad/pull/195) | `41a31b9b9e3eda26a620a4920b422d18db03ad56` on `docs/privacy-terms-drafts-dec22-refresh` | Frontend/legal-artifact validation `51223659557` — completed successfully. | Open, Draft, mergeable. Internal review package only; not public policy or legal approval. |
| [#196](https://github.com/aniable77/ai-squad/pull/196) | `8a35cb385c924816bc76c608a4262445bee0d396` on `docs/launch-readiness-dec22-current-gates` | Frontend validation `51235338773` — completed successfully on this pre-update packet head. | Open, Draft, mergeable. This checkpoint itself changes the packet, so its new commit must receive its own exact-head validation before being described as validated. |
| [#187](https://github.com/aniable77/ai-squad/pull/187) | `47f09123ca2dd7fc65141c703587a5c7cff486d0` | Frontend validation `51228556389` — completed successfully. | Open, Draft, mergeable. Supporting internal technical evidence only. |
| [#188](https://github.com/aniable77/ai-squad/pull/188) | `29f6eaeaa85a0e7664629ba8388716eb5c2085e8` | Frontend/source validation `51235008180` — completed successfully. | Open, Draft, mergeable. Production-router source candidate only; deployed Worker unchanged. |
| [#189](https://github.com/aniable77/ai-squad/pull/189) | `66193061203fa89e148ddb6a7841435ada995099` | Frontend validation `51235203552` and Worker snapshot log validation `51235203547` — both completed successfully. | Open, Draft, mergeable. Review-only snapshots; not deployment artifacts. |

The old [PR #185](https://github.com/aniable77/ai-squad/pull/185) remains open/Draft and GitHub reports it non-mergeable. It is a historical source proposal and must not be merged, retargeted, rebased, or force-pushed. PR #192 is the newer beta-based account-deletion review, but it is still behind the current beta and remains optional for first-beta scope.

At this recheck, `main` remains at `2a26e4f0e3b2f80a3589a30d12a65d621609b134`; PR #186 is still separate and Draft. The passing beta-source checks do not mean the beta is on the public production site.

**Disposition unchanged:** operator decision = **GO (reported by project owner)**; technical release execution = **BLOCKED / NOT YET CLEARED**. No production migration, Edge Function or Worker deployment, OAuth configuration, PostHog setting change, billing activation, Pages deployment, public policy publication, secret change, or user-data operation was performed by this read-only recheck or packet update.


### Follow-up — exact packet-head CI and Pages allowlist check (2026-12-23 UTC)

- The preceding PR #196 head `3c02773ec443f4becf3d19cc98c8c8a2a1490a70` passed exact-head Frontend validation run [51388034964](https://github.com/aniable77/ai-squad/actions/runs/51388034964).
- Read-only inspection of `scripts/stage-pages.mjs` confirms the explicit public Pages allowlist contains only `index.html`, `admin.html`, `status.html`, `support.html`, `sw.js`, `manifest.webmanifest`, `icon.svg`, `robots.txt`, and `sitemap.xml`. The operator packet, launch-readiness record, response record and production DB manifest are not in the allowlist. This only excludes them from the Pages artifact; the repository itself remains public.
- The check validates the preceding documentation head, not any later packet edit. No production deployment, migration, provider setting, secret, billing configuration, policy publication or user-data operation occurred.


## Hosted staging OAuth probe — exact failure evidence (2026-12-23 UTC)

The separate **Hosted staging browser acceptance** workflow ran against the hosted staging site and the dedicated staging Supabase Auth project at commit `f608b0c14038643739ced42f0ff4dbec5c1c7dcd`:

- Workflow run [51226804897](https://github.com/aniable77/ai-squad/actions/runs/51226804897) — **failed** at the Google OAuth redirect assertion.
- The browser reached the staging Auth `/auth/v1/authorize` endpoint. It returned HTTP `400` with: `Unsupported provider: provider is not enabled`, instead of the expected HTTP `302` redirect to `accounts.google.com`.
- The test did not enter credentials, complete sign-in, create an account, or contact production hosts. It stopped at the provider-availability probe before the hosted guest-flow assertions, so this run is not a passing full hosted-browser acceptance.
- Current beta head `27e98dcacb05b44fbfa20082ff3e2e7545e733fe` is two commits ahead of the tested commit. The intervening changes are limited to `scripts/validate-frontend.mjs` and `scripts/validate-posthog-privacy.mjs`; the hosted page and OAuth smoke-test script are unchanged. The failed provider result therefore remains relevant to the current staging setup.
- This corroborates the outstanding operator prerequisite: enable Google only in the dedicated staging Supabase Auth project, configure an operator-owned staging OAuth client and exact redirect allowlists, then rerun the hosted probe. Keep production OAuth credentials and provider settings untouched.

Do not convert this failed run into a green/skipped result. The strict failure is useful because it prevents a false claim that Google sign-in is configured. It is not a source-code defect that engineering can safely fix without the account owner/operator's provider configuration.

**Current conclusion:** staging Google OAuth is **not enabled**. Hosted real sign-in and two-identity account-isolation acceptance remain blocked. No provider setting, OAuth credential, user account, production/staging database, secret, Worker, deployment or customer data was changed by this check.


## Latest exact-head beta validation and hosted OAuth result (2026-12-23 UTC)

Current beta PR [#186](https://github.com/aniable77/ai-squad/pull/186) head: `52c5ecb3f56aef7733e00843ca5f5ab3e259d5a0`.

- Frontend validation [51420325843](https://github.com/aniable77/ai-squad/actions/runs/51420325843) — passed.
- Isolated staging Pages artifact build [51420325792](https://github.com/aniable77/ai-squad/actions/runs/51420325792) — passed; this is an artifact, not a deployment.
- Chromium browser smoke [51420325816](https://github.com/aniable77/ai-squad/actions/runs/51420325816) — passed.
- Hosted staging browser acceptance [51420315862](https://github.com/aniable77/ai-squad/actions/runs/51420315862) — failed at the real staging Google OAuth provider probe. Supabase Auth returned HTTP 400, `Unsupported provider: provider is not enabled`, where the test expects HTTP 302 to Google's authorization endpoint.

The latest beta commit also corrects the probe's success label: a valid redirect target only verifies that Auth produced a redirect pointing at the Supabase callback URL; it does **not** verify callback execution or a completed login. The browser test now reports that limitation explicitly.

**Conclusion unchanged:** staging Google sign-in is not configured; no sign-in, callback, user creation, or two-identity isolation was verified. An operator must configure the dedicated staging Google provider/client and redirect allowlists, then rerun hosted acceptance. The three passing checks above do not override the hosted OAuth failure. No production provider settings or customer data were changed.
