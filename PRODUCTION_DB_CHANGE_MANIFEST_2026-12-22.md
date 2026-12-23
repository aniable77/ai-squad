# Production Supabase privilege remediation — exact-file review manifest

**INTERNAL CHANGE-REVIEW AID — NOT A DEPLOYMENT INSTRUCTION OR EXECUTION APPROVAL**

## Source pin

- Repository: `aniable77/ai-squad` (public repository; this file is publicly viewable).
- Source PR: [PR #186](https://github.com/aniable77/ai-squad/pull/186), open and draft at the time of review.
- Exact source commit: `3f15a095f00392a96b5b76cdece7133a8f7a6106`.
- The PR branch head was re-read and matched this commit before these file hashes were recorded.
- Exact-head validation: Frontend run [51192719604](https://github.com/aniable77/ai-squad/actions/runs/51192719604), isolated Pages artifact build [51192719524](https://github.com/aniable77/ai-squad/actions/runs/51192719524), and Chromium browser smoke [51192719492](https://github.com/aniable77/ai-squad/actions/runs/51192719492) all completed successfully. Those checks validate source/tests and isolated preview behavior; they do not authorize or perform production changes.

The blob SHA values below identify the exact file contents retrieved from that commit. Re-read the current PR head and file hashes immediately before any eventual production change; do not use this manifest if the PR head or file contents have moved.

## Four-file migration set

| Order | Migration file | Git blob SHA | Purpose and reviewed scope |
|---|---|---|---|
| 1 | `supabase/migrations/20261221203113_harden_public_table_privileges.sql` | `d624a75f6848c36a888269d34c468503a21ba092` | Removes direct grants from `anon`, `authenticated`, and `public` on the listed existing public application tables; then restores the documented application grants for conversations/projects/memories, admin_members, and app_control. Leaves username_signup_attempts without client grants. Hardens postgres-owned future public-table defaults. |
| 2 | `supabase/migrations/20261221214126_harden_public_sequence_privileges.sql` | `87bab4bb94fb0117804484a0968ddc805bddb35d` | Revokes all privileges on existing public-schema sequences from `anon`, `authenticated`, and `public`, and hardens postgres-owned future public-sequence defaults. |
| 3 | `supabase/migrations/20261221225716_harden_public_function_privileges.sql` | `a15003735b41ee530eeec78bd7aff7060712df8c` | Removes default EXECUTE for `anon`, `authenticated`, and `public` on future postgres-owned functions in the public schema. Does not itself rewrite grants on existing functions. |
| 4 | `supabase/migrations/20261221225818_revoke_global_public_function_execute.sql` | `2c62c12a770a59623502012c986964d5e8bfe517` | Removes PostgreSQL's global default EXECUTE-to-PUBLIC grant for future functions created by postgres across schemas. The SQL comment notes that schema-specific default ACLs remain separately controlled; this broader global-default scope requires explicit database-owner review. |

## Boundaries and preconditions

- These files have passed staging privilege checks and rollback-only probes as documented in the security review. Staging does not prove production backup/restore readiness or production application compatibility.
- No production migration was applied as part of preparing this manifest.
- Before any production execution, the authorized database owner must review every SQL file at the exact pinned source commit, decide whether the order and scope are acceptable, identify the target production project, and directly supervise the operation.
- Require a verified independent backup and isolated restore evidence, written rollback steps, an exact maintenance window, a named executor, and an incident/abort decision path.
- After execution, independently read back effective grants and default ACLs, verify required service-role/server-side paths, and run application regression checks. Preserve evidence of the before/after state.
- Do not attempt to alter Supabase-managed `supabase_admin` defaults or impersonate that managed role.
- Keep production unchanged until all prerequisites are confirmed by the responsible adult/operator and database owner.

## Operator review checklist

- [ ] Exact source commit and four blob SHAs rechecked immediately before use.
- [ ] Each migration reviewed and explicitly accepted by the authorized database owner.
- [ ] Target production project ID confirmed in the operator's own authenticated console.
- [ ] Independent backup completed and restore drill evidenced.
- [ ] Rollback runbook and abort conditions approved.
- [ ] Exact maintenance window and named executor recorded.
- [ ] Post-change grants/default ACL readback and application regression plan approved.
- [ ] Post-change evidence captured and reviewed before any release decision.

**Current state: prepared for review only; production application is not evidenced.**
