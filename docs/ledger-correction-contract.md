# Cloud ledger correction contract

Applied to the ADK Trades Supabase project: business_owner_ledger_foundation, business_ledger_correction_history, business_ledger_require_fresh_correction_reason.

- Financial data remains separate from the directory. Owner-only access, explicit opt-in for writes, AAL2 authentication.
- Each ledger entry starts at revision 1. Updates require a reason of 1–300 characters, increment the revision, and preserve old and new snapshots, actor and timestamp in business_ledger_history. The request reason is cleared from the main record after each correction.
- A void is a recorded correction rather than a deletion. Voided entries remain readable but cannot be edited by owners; ordinary summaries must exclude them. History remains available to the owner, not other contractors. No direct client writes to history or hard deletes.
- Corrections should be submitted with an equality filter on owner, entry ID and previously displayed revision; a zero-row result requires refreshing before retrying. This is an intended UI concurrency contract, not a server-side guarantee that all clients supply an expected revision.
- Use synthetic data only until the sign-in, MFA enrollment/challenge, session expiry, explicit migration, backup/restore and access tests have passed in the actual deployed client. Do not upload browser data automatically. No tax document intake or advisor access yet.

## Verification

Synthetic transactional SQL checks passed for owner corrections, fresh reasons on consecutive updates, old/new snapshots, void audit, no owner hard deletes or audit tampering, cross-owner isolation and AAL1 denial. Fixtures were rolled back. Supabase security advisor returned no findings after the migrations. These checks do not establish full application security, backup availability or compliance. The browser-local ledger remains unchanged; cloud integration is not enabled.

Next: implement and test opt-in account authentication, MFA challenge/enrollment, conflict-safe import and correction UI against synthetic accounts. Add tested backup recovery before collecting financial data. Keep basic directory access independent of bookkeeping.
