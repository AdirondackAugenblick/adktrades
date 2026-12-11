# Cloud ledger client integration

Development module: `dev/cloud-ledger.mjs`. Inject an authenticated Supabase client; no privileged credentials are required or included. It is deliberately outside the deployed public directory.

Supports opt-in preference, paginated owner ledger reads, stable-ID inserts, revision-filtered corrections and voids, and correction history (latest 200). Each operation requires a verified user and AAL2; database RLS remains authoritative. No local records are uploaded automatically. A conflicting revision returns an error; the client must refresh rather than overwrite.

Ten mocked checks passed: MFA denial before data queries, invalid amount, missing mileage purpose, missing correction reason, zero-row conflict, revision filter, owner filter, pagination bounds and exclusion of voided entries. These are not actual signed-in browser tests. SQL security checks from previous migrations remain separate.

Before production: implement MFA enrollment and challenge screens, session/account-switch handling, explicit local-record migration with duplicate detection, full history pagination, secure backups and restore testing. Test actual browser sessions and API responses for two synthetic accounts. Confirm correct behavior on interrupted connections and concurrent writes. Do not collect real financial or tax records in this development module. Public browser-local bookkeeping is unchanged.
