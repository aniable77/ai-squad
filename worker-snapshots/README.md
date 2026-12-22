# Redacted Cloudflare Worker source snapshots

**Review-only material. Do not deploy these files.**

These eight source snapshots were retrieved from the connected Cloudflare account on 2026-12-21 (local date) and had caught exception objects removed from \`console.error\` calls. Other code was preserved as retrieved, apart from line-ending normalization and the log-argument edits described below.

The snapshots are not yet an approved source-of-truth or deployment package. The deployed Workers have bindings and configuration that are not represented here. Do not add secrets, create deployment automation, or upload these files until the responsible operator has reviewed the exact source, bindings, environment isolation, and deployment plan.

| Worker | Environment / role | Existing \`console.error\` calls | Exception-object arguments removed | Allowlisted HTTP-status metadata retained |
|---|---|---:|---:|---:|
| \`combinze-account-deletion-staging\` | Staging-only account deletion acceptance Worker | 15 | 12 | 0 |
| \`combinze-agent-router-staging\` | Staging router | 32 | 31 | 1 |
| \`combinze-builder\` | Legacy specialist Worker | 1 | 1 | 0 |
| \`combinze-chat-staging\` | Staging chat Worker | 32 | 31 | 1 |
| \`combinze-creator\` | Legacy specialist Worker | 1 | 1 | 0 |
| \`combinze-maker\` | Legacy Maker Worker | 2 | 2 | 0 |
| \`combinze-researcher\` | Legacy specialist Worker | 1 | 1 | 0 |
| \`combinze-thinker\` | Legacy specialist Worker | 1 | 1 | 0 |
| **Total** | **Eight snapshots** | **85** | **80** | **2** |

The separate production router \`combinze-agent-router\` is an exact source match for repository \`main/worker.js\`; its proposed redaction is in draft [PR #188](https://github.com/aniable77/ai-squad/pull/188). Its live source contains 32 \`console.error\` calls: 31 pass caught exception objects, and one logs allowlisted HTTP status metadata. The other two inspected Workers, \`ai-squad-backend\` and \`stick-clash-arena\`, had no console logging calls and are not included.

## Validation

\`scripts/validate-worker-snapshot-logging.mjs\` checks every argument position and requires each call to use a static message plus only the explicitly allowed \`ph.status\` field. The dedicated GitHub Actions workflow performs Node syntax checks and runs that validator.

## Important limitations

- Removing error objects from these review snapshots does **not** change the currently deployed Workers. Each deployment remains unchanged until a separately reviewed and explicitly authorized deployment occurs.
- The staging account-deletion Worker must remain hard-locked to the staging Supabase project and only be tested with disposable staging accounts.
- The legacy Maker and specialist Workers have a separate authentication, public endpoint, budget and retirement review. Log redaction alone does not resolve those risks.
- The two staging router/chat scripts are not exact source matches for the production router. Do not substitute one for another.
- This PR does not change any routes, bindings, secrets, log settings, data, or deployed versions.
