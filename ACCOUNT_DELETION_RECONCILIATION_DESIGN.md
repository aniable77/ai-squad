# Account deletion reconciliation identity — design proposal

**Status: draft for owner/operator and privacy review. Not approved for implementation or production use.**

## Problem

The account-deletion D1 ledger stores a purpose-prefixed SHA-256 digest of the verified Supabase Auth user ID in `user_key`. This supports per-account serialization without storing a directly identifying Auth subject. However, an operation reference alone cannot identify the Auth subject when an operation is left in `auth_delete_pending` or `needs_reconciliation`.

The existing candidate-enumeration procedure (enumerate Auth IDs and recompute hashes) is possible in principle, but it is operationally awkward, exposes a broad user inventory to the operator performing the search, and does not provide a clean least-privilege lookup.

## Design goals

- An operation reference must resolve to at most one Auth subject in the correct environment.
- The browser, support ticket, and ordinary logs must never receive a raw Auth subject, email, bearer token, or service-role secret.
- A staging reference must never be usable to inspect production, or vice versa.
- Reconciliation must be read-only until an authorized operator and second reviewer approve a documented state transition.
- An unresolved operation must remain locked; age alone must never release it.
- Completed correlation material must have an explicit retention and destruction policy.

## Options

### A. Keep the current hash and enumerate Auth IDs

The operator lists Auth users in the correct project and recomputes the purpose-prefixed SHA-256 digest for each candidate ID until one matches the ledger.

**Advantages:** no schema change, no new secret, and no reversible identity material in D1.

**Disadvantages:** requires broad Auth-user inventory access, scales poorly, increases operator exposure to unrelated identities, and makes a support reference inconvenient to resolve. This can remain a break-glass fallback, but should not be the preferred routine workflow.

### B. Store an authenticated-encrypted Auth subject for operator-only recovery

Add a separate nullable correlation field containing an AEAD-encrypted Auth subject (for example AES-GCM with a fresh random nonce and a versioned key identifier). The encryption key must be a dedicated, environment-specific Cloudflare secret, separate from the Supabase service-role key. Only the Worker encrypts the verified subject. A separate, tightly controlled operator utility decrypts it after the operator has authenticated and verified the environment and operation reference.

**Advantages:** precise lookup by operation reference, no need to enumerate the entire Auth inventory, and raw identity remains encrypted at rest in D1.

**Risks/costs:** creates recoverable identity data; key compromise plus database access could expose subjects; requires key rotation/versioning, nonce uniqueness, access logging, an operator-only decryption path, and a retention policy. The key must never be exposed to browser code, ordinary Worker responses, logs, Git, or support tickets. The operator utility must not be a public route on the customer-facing Worker.

### C. External private support-case mapping

Store the operation reference to Auth-subject mapping in an approved private case-management/operations system with strict access controls, while keeping D1 pseudonymous.

**Advantages:** keeps identity mapping out of the operational database and may reuse existing access/audit controls.

**Disadvantages:** depends on a suitable system, reliable write/consistency behavior, and a documented process that prevents the mapping from being lost or mismatched during partial failures.

## Proposed review direction

Evaluate **B** only if the owner/operator confirms that no suitable audited private case system exists. Otherwise prefer **C**. Keep **A** as a documented break-glass fallback, not the normal workflow.

No option is approved by this document. Do not add a reversible identifier, migration, secret binding, operator endpoint, or production configuration until the owner/operator and privacy reviewer explicitly select and approve a design.

## Required controls before implementation

1. Use a separate key per environment; never share staging and production keys.
2. Use authenticated encryption with a fresh cryptographically random nonce for every encryption. Store an explicit key version; reject unknown versions and authentication failures.
3. Restrict decryption to a separate operator tool or approved secure environment. Do not add a decrypt endpoint to the public Worker.
4. Require operator authentication, least privilege, an operation-reference lookup, environment confirmation, and an auditable reason/ticket reference before decryption.
5. Keep decrypted IDs in memory only; do not print them or persist them in logs, tickets, D1, or chat.
6. After resolving an operation, apply the approved retention policy to the correlation value. Never erase correlation needed by an unresolved operation.
7. Reconciliation remains read-only by default. Any retry, completion transition, or lock release requires evidence and second-person approval.
8. Test wrong-environment keys, tampered ciphertext, unknown key versions, missing keys, duplicate operation references, and key rotation. All failures must fail closed.
9. Confirm that the selected design does not broaden the deletion claim: provider backups, logs, analytics, and unrelated/guest data remain outside this feature's scope.

## Required approval

- Responsible adult/account owner/operator selects the approach.
- Privacy reviewer accepts the identity-at-rest and retention trade-off.
- Operator confirms the secret manager, audit trail, access roles, and break-glass procedure.
- Security reviewer approves implementation and tests.

Until those approvals exist, keep PR #185 draft and keep production untouched.
