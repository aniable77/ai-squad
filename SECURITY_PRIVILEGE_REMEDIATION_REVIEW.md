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

## 4. Required operator review before production execution

Before applying any production migration, the responsible adult/operator and qualified database owner should:

- Review the four migrations and confirm they match the currently deployed application code and intended client access model.
- Confirm a current recoverable production backup and an appropriate change window.
- Resolve the supabase_admin future-default ACL issue with Supabase/platform support or an approved managed-role process. Until that is resolved, document which role owns each future public object and ensure new objects receive explicit, reviewed grants.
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
- The supabase_admin default-ACL issue is either resolved by the platform/operator or remains an explicitly documented release blocker.
- Authorized test-account smoke tests confirm conversation/project/Squad Memory CRUD, admin emergency-state read/update, and the protected signup rate-limit path.
- Production advisor results are rechecked after the change.

Do not use a blanket rollback that restores broad client grants. If an approved smoke test reveals a regression, restore only the smallest documented privilege required for that specific operation, with an explicit RLS policy where applicable, and never restore client TRUNCATE/REFERENCES/TRIGGER access.

## 6. Related public-beta gates still open

- **PostHog:** the proposed consent-first frontend is still draft-only; production main still initializes analytics automatically when a build-time token is supplied and enables Web Vitals. The live project still reports IP anonymization disabled, console-log project setting enabled, empty authorized URLs, and no reverse proxy. Authorized domains and test-user filters require operator confirmation.
- **Billing:** PR #1 is a draft monthly-subscription scaffold only. It is not mounted in the live Worker; no approved Price, pricing UI, customer portal, entitlement enforcement, or complete webhook lifecycle is present. The choice between one-time support contributions and monthly subscriptions is unresolved. No checkout/payment collection is enabled.
- **Privacy and Terms:** PR #144 contains internal review drafts only. Operator identity/contact, jurisdiction, age/guardian approach, provider processing, retention, deletion, and qualified legal review remain incomplete. The drafts are not in the public Pages allowlist.
- **Staging identity acceptance:** real Google OAuth, two-account ownership isolation, and cross-device synchronization remain unverified with operator-managed test accounts.
- **Release authorization:** PR #186 remains draft/unmerged. Do not merge, deploy, enable analytics, or activate billing until the responsible adult/operator and qualified reviewers approve the outstanding gates.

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
