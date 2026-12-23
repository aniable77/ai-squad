# Production database privilege remediation — operator review packet

**Status: REVIEW REQUIRED — NOT APPLIED TO PRODUCTION**  
**Inspection date:** 2026-12-21  
**Project:** Combinze production Supabase project  
**Scope:** Read-only inventory of public-schema application tables, policies, sequences, functions, and default ACLs. No production database changes were made.

## Executive finding

Production has RLS enabled on all six inspected application tables, and the row policies for conversations, projects, and Squad Memory are owner-scoped. However, RLS is not a substitute for object privileges. Effective grants currently allow anon and/or authenticated to perform operations that row policies do not constrain, including TRUNCATE on user-data tables. The highest-risk finding is public.squad_memories, where both client roles have broad table privileges including TRUNCATE.

Supabase's current RLS guide explicitly says that projects with default client grants must revoke those grants; adding policies does not remove table grants. See [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).

## 1. Production inventory — confirmed read-only

### Effective table privileges

| Table | anon | authenticated | RLS / policy summary |
|---|---|---|---|
| conversations | No table privileges | SELECT, INSERT, UPDATE, DELETE, plus TRUNCATE / REFERENCES / TRIGGER | RLS on; owner-scoped CRUD |
| projects | No table privileges | SELECT, INSERT, UPDATE, DELETE, plus TRUNCATE / REFERENCES / TRIGGER | RLS on; owner-scoped CRUD |
| squad_memories | SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER | Same broad privileges | RLS on; owner-scoped CRUD |
| admin_members | No table privileges | SELECT only | RLS on; a user can read their own membership row |
| app_control | SELECT only | SELECT and UPDATE | RLS on; public emergency-state read, admin-only update |
| username_signup_attempts | No table privileges | No table privileges | RLS on; no client policy; server-side signup rate-limit path only |

All six inspected tables report RLS enabled. The owner policies on conversations, projects, and Squad Memory use auth.uid() = user_id; their UPDATE policies include both USING and WITH CHECK. The admin membership policy is self-row-only. The emergency-control update policy checks membership in admin_members. The signup-attempt table's no-policy lint is expected for a server-only table because client roles have no privileges.

### Other objects and defaults

- **Sequence:** public.username_signup_attempts_id_seq currently grants anon and authenticated USAGE, SELECT, and UPDATE. The production rate-limit function is SECURITY DEFINER and is not executable by either client role; the sequence does not need direct client grants.
- **Existing public functions:** combinze_admin_overview, reserve_username_signup_attempt, and rls_auto_enable are SECURITY DEFINER but are not executable by anon or authenticated. combinze_is_admin is SECURITY INVOKER and executable by authenticated users. No client-executable SECURITY DEFINER function was found in this inventory.
- **Future objects created by postgres:** public-schema default privileges currently grant broad table, sequence, and function privileges to anon, authenticated, and service_role.
- **Future objects created by supabase_admin:** the internal managed role has similarly broad public-schema defaults. A staging attempt to change those defaults returned PostgreSQL 42501 (permission denied). The project migration role cannot remediate this internal role's defaults. Do not attempt to alter, impersonate, or bypass the managed role. This requires an operator/Supabase platform resolution and explicit ownership/grant discipline for future objects.
- **RLS is not forced** on these tables. That is not itself the finding here; the client-role grants and non-row-level privileges are the issue.

## 2. Remediation already prepared in this draft branch

The following reviewed SQL files are present in this draft PR branch:

1. 20261221203113_harden_public_table_privileges.sql
   - Removes all direct privileges from anon, authenticated, and public on the six inspected app tables.
   - Restores only the required grants: authenticated CRUD on conversations/projects/Squad Memory, authenticated SELECT on admin membership, public SELECT and authenticated SELECT/UPDATE on emergency control, and no client grants on signup attempts.
   - Revokes broad future public-table defaults for the postgres owner.
2. 20261221214126_harden_public_sequence_privileges.sql
   - Revokes all client-role privileges from existing public sequences and removes broad future sequence defaults for postgres.
3. 20261221225716_harden_public_function_privileges.sql
   - Removes future public-schema function EXECUTE defaults for anon, authenticated, and public for functions created by postgres.
4. 20261221225818_revoke_global_public_function_execute.sql
   - Removes PostgreSQL's implicit global future-function EXECUTE grant to PUBLIC for functions created by postgres.

The migrations deliberately do not alter Supabase-managed supabase_admin defaults. They do not remove service_role or owner privileges. The existing application and worker flows must continue to use server-only service credentials; no service-role credential may be exposed in browser code.

## 3. Staging verification — confirmed

The dedicated staging Supabase project is ACTIVE_HEALTHY. Its applied migration history includes the public table-privilege hardening, sequence hardening, and both function-default hardening migrations.

Read-only effective-privilege checks on staging confirmed:

- anon has no direct privileges on conversations, projects, Squad Memory, or admin_members.
- authenticated retains SELECT/INSERT/UPDATE/DELETE for conversations, projects, and Squad Memory, with no TRUNCATE, REFERENCES, or TRIGGER.
- admin_members is SELECT-only for authenticated users.
- app_control retains anon SELECT and authenticated SELECT/UPDATE.
- supabase_admin defaults remain broad and unresolved, as expected.
- Staging has no username_signup_attempts table/sequence, so that production-only object is not covered by a live staging sequence check.
- Supabase staging security/performance/health advisors returned no issues at the time of inspection.

This is a staging ACL verification, not a production change, a real two-account ownership test, or proof that Google OAuth/cloud synchronization is accepted.

## 3A. Fresh default-ACL catalog and effective-privilege comparison — 2026-12-22

A further read-only catalog check queried `pg_default_acl` and effective `has_table_privilege` results directly in the connected production and staging projects. No SQL writes were executed.

### Default privileges for objects created by postgres

| Object class / scope | Production catalog | Staging catalog after the prepared migrations |
|---|---|---|
| Tables in `public` | The postgres-owned `public` default ACL contains broad privileges for both `anon` and `authenticated`, including row CRUD, TRUNCATE, REFERENCES, TRIGGER, and MAINTAIN. | No `anon`, `authenticated`, or `PUBLIC` entries remain for postgres-owned `public` table defaults. The `service_role` entry remains. |
| Sequences in `public` | The postgres-owned `public` sequence default ACL gives `anon` and `authenticated` USAGE, SELECT, and UPDATE. | No `anon`, `authenticated`, or `PUBLIC` entries remain for postgres-owned `public` sequence defaults. The `service_role` entry remains. |
| Functions in `public` | The postgres-owned `public` function default ACL contains EXECUTE for `anon` and `authenticated`; PostgreSQL's built-in global default also grants EXECUTE to `PUBLIC`. | The `public`-schema ACL contains only the intended owner / `service_role` entries, and the explicit global default-ACL override records EXECUTE only for `postgres`, removing the built-in `PUBLIC` default for functions created by this owner. |

The production catalog contained no separate global default-ACL rows for tables or sequences; the observed problematic client grants for those object classes were attached to the `public` schema. The Storage schema has its own explicit defaults for Storage API objects. The table/sequence changes are deliberately scoped to `public`, and the function change removes the implicit global `PUBLIC` default while leaving the explicit Storage-schema entries intact. Do not broaden these migrations to Supabase-managed schemas without a separate platform-supported review.

**Cross-schema effect of migration 4:** `ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` affects only future functions created by `postgres`, but it applies in every schema in the database. It does not retroactively change existing functions or default privileges belonging to other owner roles. Per-schema grants are additive and remain in force (including the current explicit Storage-schema defaults for `anon`, `authenticated`, and `service_role`). Before applying the global change in production, inventory extension-managed functions and any future helper/RPC functions created by `postgres`; confirm each required caller has an explicit, least-privilege grant. The current staging probe validates a new function in `public`, not extension upgrades or every schema's function lifecycle. A separate rollback-only attempt to probe a new function in `storage` was blocked by staging's `permission denied for schema storage`; a follow-up read-only catalog check confirmed the probe function is absent. No permission was widened to enable the test. Storage defaults are therefore catalog-confirmed only, not runtime-probed.

### Fresh effective privilege check

The production result still shows the previously documented exposure: `authenticated` has TRUNCATE, REFERENCES, TRIGGER, and MAINTAIN on `conversations` and `projects`; both client roles have those extra privileges on `squad_memories`; and both client roles have MAINTAIN on `app_control`. Production `username_signup_attempts` remains without direct table privileges.

The staging result after the prepared migrations shows:
- `authenticated` has only SELECT/INSERT/UPDATE/DELETE on `conversations`, `projects`, and `squad_memories`; no client TRUNCATE, REFERENCES, TRIGGER, or MAINTAIN.
- `authenticated` has SELECT only on `admin_members`.
- `app_control` retains anon SELECT and authenticated SELECT/UPDATE, without client MAINTAIN or other extra privileges.
- `anon` has no direct privileges on the three user-data tables or `admin_members`.
- The production-only `username_signup_attempts` table and sequence are absent from staging, so staging cannot be used to claim live verification of those two existing production objects. The sequence migration does revoke all existing public sequences from client roles, and the signup function is designed to access the attempts table through its server-side service-role client.

This new readback confirms the intended `public`-schema default-ACL changes are represented in staging and confirms production remains unmodified and vulnerable until the separately authorized migration window. It does not prove hosted two-account behavior, backup recoverability, or production readiness.

### Rollback-only staging probes — 2026-12-22

Because the production signup-attempt sequence is absent from staging, a disposable transaction tested the prepared sequence revocation against a pre-granted sequence:

1. Begin a staging transaction and create `public.combinze_acl_existing_sequence_probe`.
2. Deliberately grant ALL sequence privileges to `anon`, `authenticated`, and `PUBLIC`.
3. Execute the same `REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated, public` statement used by the migration.
4. Read back effective permissions before rollback: anon USAGE/SELECT/UPDATE = false; authenticated USAGE/SELECT/UPDATE = false; service_role USAGE = true.
5. Roll back the transaction.

A second rollback-only staging transaction created `public.combinze_acl_default_function_probe()` under the applied function defaults. Effective EXECUTE was false for anon and authenticated and true for service_role. Both test transactions were rolled back; a separate read-only catalog check confirmed that neither probe object remained.

### Existing production function and sequence privileges — fresh read-only check

The connected production project still reports USAGE, SELECT, and UPDATE on `public.username_signup_attempts_id_seq` for both anon and authenticated; service_role retains USAGE. This production-only sequence finding is unchanged and remains to be remediated by the separately authorized migration.

The fresh existing-function check found:
- `combinze_admin_overview()`, `reserve_username_signup_attempt(text)`, and `rls_auto_enable()` are SECURITY DEFINER, not executable by anon or authenticated, and remain executable by service_role.
- `combinze_is_admin()` is SECURITY INVOKER, not executable by anon, executable by authenticated, and executable by service_role.

The existing production function grants therefore remain consistent with the reviewed application access paths. The staging default-function probe validates future function creation under the prepared defaults; it does not replace the existing-function inventory.

## 4. Required operator review before production execution

Before applying any production migration, the responsible adult/operator and qualified database owner should:

- Review the four migrations and confirm they match the currently deployed application code and intended client access model.
- Confirm a current recoverable production backup and an appropriate change window.
- Do not attempt to alter, impersonate, or bypass the managed `supabase_admin` role. The latest read-only ownership inventory found zero current public relations owned by `supabase_admin` in either production or staging; its default ACLs apply to future objects created by that role and are not, by themselves, a current application-object exposure. Keep future-object ownership explicit, use reviewed grants for project-owned objects, avoid placing extension-created objects in `public` where possible, and seek Supabase support if a future managed-role-owned public object creates a concrete issue.
- Focus the production change review on the confirmed project-owned exposure: existing client grants on user-data tables and the signup-attempt sequence, plus broad future-object defaults for objects created by `postgres`. Confirm the four migrations' exact effects against the current application code before any production execution.
- Confirm that the service_role secret remains server-side only and that signup rate-limit writes continue through the protected server path.
- Approve the exact production execution order and a post-change smoke-test plan.

**No migration in this packet has been applied to production.** No production privileges, data, secrets, Worker, Edge Function, Pages deployment, or payment configuration were changed.

## 5. Post-authorization verification checklist

After a responsible operator approves and applies the migrations, rerun the same read-only checks against production and verify:

- anon has only the intentional app_control SELECT on the inspected app tables.
- authenticated has only the intended row-level CRUD grants on conversations/projects/Squad Memory, SELECT on own admin membership, and SELECT/UPDATE on emergency control.
- No client role has TRUNCATE, REFERENCES, or TRIGGER on the user-data tables.
- No client role has direct privileges on username_signup_attempts or its sequence.
- Existing SECURITY DEFINER functions remain unavailable to client roles; any deliberately exposed RPC has explicit review and grants.
- postgres defaults no longer auto-grant client privileges on future public tables/sequences/functions.
- Confirm the current public-relation ownership inventory still contains no `supabase_admin`-owned application relations. Treat that role's defaults as a future-object ownership/grant guardrail, not a current app-table exposure; do not alter or impersonate the managed role. If a future managed-role-owned public object appears, document its actual privileges and obtain an operator/Supabase-supported resolution.
- Authorized test-account smoke tests confirm conversation/project/Squad Memory CRUD, admin emergency-state read/update, and the protected signup rate-limit path.
- Production advisor results are rechecked after the change.

Do not use a blanket rollback that restores broad client grants. If an approved smoke test reveals a regression, restore only the smallest documented privilege required for that specific operation, with an explicit RLS policy where applicable, and never restore client TRUNCATE/REFERENCES/TRIGGER access.

## 6. Related public-beta gates still open — current snapshot (2026-12-22)

- **PostHog / Gate 1:** PR #186 contains the consent-first frontend implementation, but production `main` still has the legacy analytics client until a separately authorized release. The live project 772685 currently reports raw-IP discard enabled, console-log capture disabled, performance capture disabled, autocapture opted out, and Session Replay disabled. The authorized app URL list is empty; the internal/test cohort currently matches zero people; Revenue Analytics and Marketing Analytics test-account filters remain disabled. GeoIP remains enabled and derives approximate location from incoming event IP; source-level diagnostic prints were removed from active function version 2, but platform-log retention/access/export/deletion remain unverified. Event retention inherits 12 months for events only. Operator and qualified privacy review remain outstanding.
- **Billing / Gate 2:** PR #193 is the current draft billing scaffold, default-off and unmounted. Its latest PR head `0b42a90acaed33c6e974abfe2d92a8a078313ef4` has passing validation, billing tests, and PostgreSQL migration tests. The migration tests used disposable PostgreSQL; no live Stripe products/prices/customers/subscriptions/webhooks/secrets, production Worker route, or production database migration were created or changed. Billing still lacks a complete customer lifecycle, portal/cancellation experience, server-side entitlement enforcement, and the remaining operator-approved commercial decisions. Real payments remain disabled and are not required for the free-first beta.
- **Privacy & Terms / Gate 3:** PR #195 contains internal-only draft policies, data inventory, operator handoff, reviewer checklist, and public-artifact exclusion guard. Its exact PR-head validation passed. The package remains draft and unmerged; no policy is published and no acceptance flow is enabled. The responsible operator's decisions, factual provider/retention review, and qualified privacy/legal review are still required before publication.
- **Staging account acceptance:** The isolated staging Pages and Worker path has passed guest-mode/browser and provider smoke checks, but the live staging Supabase Auth diagnostic returned HTTP 400 `Unsupported provider: provider is not enabled` for Google sign-in. The next step requires an operator-owned staging-only Google OAuth Web client, staging Supabase provider/redirect configuration, and two controlled disposable staging identities. Real OAuth, two-account cloud sync, cross-device persistence, and adversarial two-user RLS acceptance have not passed. Do not use production accounts or credentials.
- **Production database security:** Production readbacks still show excessive client privileges on `conversations`, `projects`, and `squad_memories`, plus direct client privileges on `username_signup_attempts_id_seq` and broad `postgres` defaults for future public tables/sequences/functions. The least-privilege migrations have been applied and verified in staging only; they have not been applied to production. The latest ownership inventory found zero current public relations owned by `supabase_admin` in production or staging, so its managed-role defaults are a future-object ownership guardrail, not a currently observed app-table exposure. Production privilege remediation remains a separate critical release gate requiring responsible operator/database-owner authorization, a recoverable backup, a planned change window, and post-change effective-privilege and application smoke verification.
- **Release authorization / Gate 4:** PR #186 remains open, draft, and unmerged. The code-bearing beta revision immediately before this documentation refresh passed frontend validation, isolated staging Pages build, and browser smoke. This update changes only the internal security-review document; its own PR checks must pass before the documentation change is considered verified. Passing CI or a conflict-free merge state does not itself authorize a merge, production deployment, or public beta. The remaining production database, live staging identity, operator, qualified legal/privacy, and release-authorization gates remain open. **Overall release status remains NO-GO.**

No production migration, OAuth provider configuration, PostHog project setting, Pages/Worker deployment, payment activation, or user-data operation was performed by this documentation update.

## References

- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Postgres roles](https://supabase.com/docs/guides/database/postgres/roles)

## Additional PostgreSQL 17 MAINTAIN privilege finding — 2026-12-21

A follow-up effective-privilege query checked PostgreSQL 17's MAINTAIN privilege on every current public application table. The production results add to the earlier TRUNCATE finding:

| Table | anon MAINTAIN | authenticated MAINTAIN |
|---|---:|---:|
| admin_members | No | No |
| app_control | **Yes** | **Yes** |
| conversations | No | **Yes** |
| projects | No | **Yes** |
| squad_memories | **Yes** | **Yes** |
| username_signup_attempts | No | No |

The same query enumerated all current public tables/views/materialized views/foreign tables: exactly the six application tables listed in this packet were present, and all six are owned by postgres. No current public relation owned by the managed supabase_admin role appeared in that inventory. The broad supabase_admin default ACL therefore remains a future-object ownership concern, not a currently observed supabase_admin-owned public-table exposure in this inventory.

MAINTAIN, like TRUNCATE, is not constrained by row-level policies. The prepared table migration's REVOKE ALL PRIVILEGES FROM anon, authenticated, public removes MAINTAIN along with TRUNCATE, REFERENCES, and TRIGGER; its explicit grants restore only the required application operations.

## Staging transactional default-privilege probe — 2026-12-21

On the isolated staging database, a transaction created a temporary probe table with an identity sequence and a temporary SQL function, checked effective permissions as anon, authenticated, and PUBLIC, then rolled the transaction back. The probe observed:

- New table: no SELECT or TRUNCATE for anon/authenticated.
- New identity sequence: no USAGE, SELECT, or UPDATE for anon/authenticated.
- New function: no EXECUTE for anon, authenticated, or PUBLIC.

The transaction was rolled back, leaving no probe objects behind. This verifies the currently applied postgres default-privilege migrations for new objects created as the project migration role. It does not change or verify the managed supabase_admin defaults, and it does not substitute for production execution/verification.

The production MAINTAIN findings and staging probe are inspection evidence only; no production grants or objects were changed.
