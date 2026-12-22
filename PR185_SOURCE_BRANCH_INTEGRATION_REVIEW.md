# PR #185 source-branch integration review

> **REVIEW ONLY / NO REBASE / NO RETARGET / NO MERGE.** This document records GitHub's read-only branch comparisons and a safe integration plan. No branch reference or pull-request base was changed.

**Inspection:** 2026-12-21 local / 2026-12-22 UTC  
**PR:** [#185 — guarded self-service account deletion](https://github.com/aniable77/ai-squad/pull/185)  
**Current base:** polish/first-public-beta-ui  
**Current head:** feature/account-deletion-v1 at 3548ffa565bd9e050a715bb7c527b872cc806bd5  
**Current status:** Open, draft, GitHub reports mergeable=false.

## 1. Branch comparison evidence

The GitHub compare endpoint returned:

| Comparison | Status | Feature/head ahead | Base behind / ahead |
|---|---|---:|---:|
| main → polish/first-public-beta-ui | ahead | 429 | 0 behind main |
| polish/first-public-beta-ui → feature/account-deletion-v1 | diverged | 229 ahead | 367 behind target |
| main → feature/account-deletion-v1 | diverged | 293 ahead | 2 behind main |

The PR #185 head therefore is not a simple descendant of its current beta target. The current beta branch also contains a large set of changes beyond main and remains the base of the open draft PR #186. A retarget to main would not be a safe shortcut: the deletion branch itself is also diverged from main and contains substantial changes not present on main.

GitHub reports PR #185 as not mergeable. The connector compare response does not identify the exact conflict paths, so this memo does not claim that any specific path is a confirmed merge conflict. The compare results show that the changed-file surface includes:

- .github/workflows/frontend-validation.yml
- index.html
- worker.js
- scripts/browser-smoke.mjs
- support.html
- sw.js
- scripts/validate-frontend.mjs
- supabase/functions/username-signup/index.ts
- account-deletion migrations, validators, tests, staging schema/Worker and implementation/reconciliation dossiers

The overlap with PR #186, #188 and the current beta branch must be reconciled deliberately.

## 2. Why a blind merge or retarget is unsafe

- PR #186 is still an open draft on polish/first-public-beta-ui. It contains extensive beta UI, PostHog consent, signup, privilege and test changes.
- PR #185 adds account-deletion route/UI/migrations/tests and updates the same worker.js file. It also adds a static-only Worker logging validator. Its worker.js must preserve both the deletion route and all 42 exception-log redactions.
- PR #188 changes worker.js from main with the production-router logging redaction but does not include the account-deletion route.
- PR #189 has review-only Worker snapshots and does not resolve the PR #185 source-branch dependency.
- Retargeting PR #185 to main could omit beta branch changes that its UI and tests currently expect. Merging the entire long-diverged branch as-is could also pull in unrelated changes or create a very broad review.

## 3. Safe integration sequence

1. **Choose the intended release base.** The responsible operator/release owner must decide whether account deletion is intended to be reviewed as a feature stacked on PR #186 or as a later independent change against main. Do not infer this from a green CI run.
2. **Create a fresh integration branch from the chosen, current base.** Keep PR #185 unchanged as the historical proposal until the new branch is reviewed. Do not force-push or rewrite the existing feature branch as a shortcut.
3. **Port only the intended account-deletion changes.** Reconcile the Settings UI, /account/delete route, auth freshness policy, admin blocking, D1 operations, SQL migrations, reconciliation state, staging Worker and tests against the chosen base. Preserve unrelated base changes.
4. **Reconcile worker.js with PR #188.** The final integrated file must retain the account-deletion route and its safeguards plus the static-only logging guard across all 46 console.error call sites. The shared validator must still run from the final target branch's required CI workflow.
5. **Reconcile index.html and supporting files with PR #186.** Preserve the consent-first SDK behavior, beta UI, account-scoped local cleanup, sync isolation and current Pages allowlist boundaries.
6. **Run all checks against the new integration head.** Frontend validation, Worker logger validation, account-deletion unit tests, staging Worker tests, Chromium browser smoke and the hosted disposable-account staging acceptance must pass on the final integrated head. Do not infer a passing result from a different branch commit.
7. **Review the exact final diff and target.** Confirm that only intended files changed, the migrations target the correct project, staging remains isolated, service-role values stay in secrets, and no deployment step runs automatically.
8. **Only then request the exact operator release authorization.** Production migration, secrets/bindings, Worker deployment and Pages deployment remain separate explicit changes.

## 4. Current validation boundary

The latest inspected PR #185 head is 3548ffa565bd9e050a715bb7c527b872cc806bd5. Its worker.js has 46 console.error calls and zero invalid argument lists under the shared static-message/allowlisted-ph.status rule. The validator file and CI invocation are present. No Actions run was returned for this exact PR head by the connected GitHub workflow query; the validator is **not independently CI-verified** on this head.

The previously recorded hosted staging deletion and CI evidence belong to earlier PR #185 commits. They do not replace a successful run on a new integration branch after source reconciliation.

## 5. Additional freshness correction in the current PR #185 source

A further read-only review of the PR #185 draft source and tests found that the earlier freshness parser accepted `auth_time` independently and scanned all AMR entries for any recent allowed method. That could allow a recent `auth_time` or older password/OAuth entry to override a newer recovery or token-refresh event.

The branch source now requires a non-empty signed AMR array, examines only `amr[0]` (the newest entry), requires its method to be in the explicit interactive allowlist, and requires its timestamp to be a positive safe-integer number. It ignores `auth_time`, older AMR entries, `last_sign_in_at` and JWT `iat`. Production-source and staging tests cover fresh-auth_time/recovery, fresh-auth_time/token_refresh, and auth_time-only token cases. The static validator checks the newest-entry rule and test presence.

This correction is prepared in PR #185 source only. The latest connected workflow query returned no Actions run for the inspected PR head, so the updated tests/validator are not CI-verified. The staging Worker currently deployed still runs the previously tested policy; this new parser has not been deployed or hosted-acceptance-tested.

## 7. Refreshed integration PR #192 — current preferred review path

A fresh branch, `integration/account-deletion-beta-final-2026-12-22`, was created from the latest beta tip after additional beta commits made the first integration attempt lag the base. This branch ports the account-deletion feature without copying the old full `index.html` or browser-smoke file; only the targeted Settings block and synthetic deletion test block were applied to the latest beta versions.

Current pull request: [PR #192 — Integrate guarded account deletion into current consent-first beta](https://github.com/aniable77/ai-squad/pull/192).

At PR creation and immediate compare:
- PR #192 is open and draft.
- GitHub reports it mergeable.
- The branch compares **14 commits ahead and 0 behind** `polish/first-public-beta-ui`.
- It includes the latest beta consent-first UI, account-deletion route and Settings action, newest-AMR-only freshness rule, production and staging regression suites, static log validator for both Workers, separate production operation-ledger migration and staging-only D1 schema.
- Its Frontend validation and Chromium browser smoke are running on its own head. Results must be checked before declaring the PR fully validated.

The earlier attempt [PR #190](https://github.com/aniable77/ai-squad/pull/190) is closed and unmerged as superseded; it is not the active review path. The intervening [PR #191](https://github.com/aniable77/ai-squad/pull/191) is also an earlier integration attempt whose head passed Frontend #1342 and Chromium #810, but it lagged the moving beta base. Neither was merged.

**PR #185 remains open/draft and untouched** as the historical source proposal. Do not merge or retarget PR #185, #190 or #191. Review PR #192's exact current diff and CI instead.

### Remaining approval boundaries

- PR #192 is still a draft, not production authorization.
- No production migration was applied, no Worker route deployed, no Supabase service-role secret/binding configured, and no valid staged account deletion was performed.
- The staging Worker source contains the AMR-only correction and static log redaction, but the deployed staging Worker has not been updated with these changes.
- Google OAuth hosted deletion acceptance remains outstanding.
- Review the existing shared `CHAT_LIMITER` policy, the current policy that blocks all admin accounts from self-deletion, the D1 operation-ledger reconciliation/retention design, independent backup/restore evidence and production rollback plan.
## 8. Historical PR #185 disposition

**PR #185 remains draft and not mergeable.** Do not merge, retarget, auto-merge, or deploy it in its present state. The branch comparison and final integration need to be reviewed before a new draft PR is considered ready. No production account, Supabase project, D1 database, secret, Worker setting, route or Pages deployment was changed by this inspection.
