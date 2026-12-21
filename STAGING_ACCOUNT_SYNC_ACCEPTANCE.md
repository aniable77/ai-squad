# Combinze staging account and cloud-sync acceptance runbook

Status: prepared for operator execution. This document is internal and is not part of the GitHub Pages public-file allowlist.

## Purpose

Verify real Supabase Auth and cloud-data isolation on the dedicated staging project before a public beta. This is deliberately separate from the Playwright account-switch test, which uses mocked sign-in responses and only proves browser-local cache separation.

## Staging resources already verified

- Supabase staging project: `combinze-staging`, project ref `dkpxnlfzmpbszodjfljl`, region `us-east-1`.
- Cloudflare chat Worker: `combinze-chat-staging`.
- Its D1 usage database: `combinze-chat-staging`, database id `902c446d-5765-4b76-a58c-6487badebb1b`.
- The staging app tables `conversations`, `projects`, and `squad_memories` have RLS enabled with owner-scoped policies. A least-privilege grant migration was applied and verified on staging.
- At the latest read-only inspection, staging had zero Auth users and zero rows in the app tables. No real staging OAuth sign-in has been recorded.
- The staging Worker does not have a dedicated staging Google OAuth client yet verified. Confirm this in Supabase staging Auth before test execution.

## Required operator preparation

1. Use the Supabase dashboard for the **staging project only**. Confirm the Auth site URL and redirect allowlist include the exact staging app URL, `https://aniable77.github.io/ai-squad/`.
2. Confirm Google is enabled as an Auth provider in the staging project. Use a dedicated OAuth client owned by the responsible operator and configure its authorised redirect URI using the callback URL displayed by the staging Supabase Auth dashboard. Do not copy the production OAuth client secret into staging.
3. Add only operator-controlled disposable test identities to the Google OAuth test-user allowlist, if the provider is in testing mode. Keep passwords, client secrets, refresh tokens, and access tokens out of GitHub, screenshots, chat messages, and test logs.
4. Verify the staging public key and Auth URL are the values used by the staging frontend build. Do not point the staging test page or browser at production Supabase.
5. Open two separate browser contexts (or devices) with independent storage. Use test accounts A and B. Do not use a real personal account or a production customer account.

## Acceptance procedure

### A. Account A persistence and cross-context sync

1. Sign in as account A using the staging Google sign-in button.
2. Confirm the signed-in identity is account A and the workspace shows the cloud-sync status as synced.
3. Create a conversation with a unique, non-personal marker such as `STAGING-A-CHAT-20261221-01`.
4. Create a project with a unique marker such as `STAGING-A-PROJECT-20261221-01`.
5. Add a user-approved Squad Memory marker such as `STAGING-A-MEMORY-20261221-01`.
6. Wait until conversation, project, and Squad Memory syncs complete. Refresh the page and confirm all three markers remain.
7. In browser context 2, sign in as account A. Confirm the same three markers appear after cloud sync. This verifies actual cross-context persistence rather than localStorage-only survival.

### B. Account isolation

1. In browser context 1, sign out of account A and sign in as account B.
2. Confirm the active workspace has no Account A conversation, project, or memory marker.
3. Create a distinct B conversation, project, and memory marker.
4. Refresh context 1. Confirm B's markers persist and A's markers remain absent.
5. In browser context 2, sign out A and sign in as B. Confirm only B's markers appear.
6. Sign back into A in a separate context and confirm only A's markers appear.

### C. Owner-scoped access checks

1. While signed in as A, verify A can create, read, update, and delete A's own test conversation, project, and memory.
2. While signed in as B, verify B can create, read, update, and delete B's own test data.
3. Confirm the normal app interface never displays A's markers in B's workspace or vice versa.
4. If the operator performs direct API-level RLS tests, use only staging access tokens and the staging project URL. Verify that B cannot select, update, or delete A-owned rows. Never paste bearer tokens or API keys into test output.

### D. Cleanup and evidence

1. Capture a redacted pass/fail record showing browser context, test account label (A/B only), feature type, and result. Do not capture credentials or token values.
2. Remove only the synthetic marker records from the staging environment once both contexts have passed. Delete disposable staging Auth users only through the staging dashboard after all sync and cleanup checks complete.
3. Re-run the staging table-privilege query and confirm RLS remains enabled and client grants remain least-privilege.

## Pass criteria

All of the following must pass:
- Google OAuth sign-in succeeds for two independently controlled staging identities.
- A's conversation, project, and Squad Memory sync survive reload and appear in a second browser context.
- B's workspace never displays A's data, before or after refresh, sign-out, or account switching.
- B's data similarly remains private from A.
- Both accounts can perform normal CRUD on their own data.
- No test request, Auth user, storage row, D1 record, OAuth configuration, or credential is written to production.

Any cross-account visibility, ambiguous active identity, failed sign-out, stale cloud-sync response, or failure to isolate the project is an automatic fail and release blocker. Stop the test and preserve the redacted evidence; do not retry using production accounts.

## Current status

**Not executed with real accounts.** The repository's Playwright test covers synthetic account-switch/cache isolation only. Staging currently has no test accounts, and OAuth setup and test-account ownership must be confirmed by the responsible project operator.
