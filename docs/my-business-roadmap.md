# My Business: lightweight, complete, optional

The directory remains usable without bookkeeping. The initial browser ledger is a prototype, not a durable accounting system. Do not solicit sensitive tax documents until security and professional obligations have been addressed.

## Release order

1. Account-bound ledger: private per-owner records, explicit opt-in, validated dates, amounts in integer cents, separate distance units, business-purpose notes, account/category separation, export, recoverable backups, and conflict-safe import of existing browser entries. Do not upload local records automatically. Keep cash, bank and card accounts distinct.
2. Accounting core: balanced postings, invoices and payments without double counting, transfers, refunds, owner contributions/draws, liabilities, equipment/assets, opening balances, reconciliation, audit history and period closing. Simple everyday UI; accounting controls appear only when relevant. Report cash flow and profit/loss separately, with basis and period identified. No automatic tax deduction claims.
3. Advisor collaboration: contractor initiates a request, chooses a verified advisor, explicitly grants read or edit access to a particular business, and can revoke future access. No universal administrator access through the application. Require strong authentication for financial data; use MFA for advisor access. Maintain audit records of access, grants, revocations and modifications. No automatic transfer of tax documents or records.
4. Tax preparation: reviewed category worksheet, mileage/vehicle expense review without double counting, asset/depreciation schedule, manual and validated exports. Direct TXF and QuickBooks import compatibility require version-specific integration testing. Preparation and filing are separate from basic directory use.
5. Receipts: private file storage with per-business permissions, file limits, retention and deletion controls; no public URLs. Review security, privacy, applicable tax preparer data safeguards and disclosure requirements before enabling sensitive document intake.

## Acceptance gates

- Owner A cannot read, insert, modify or delete owner B's records; unauthenticated and unrelated authenticated accounts cannot access financial data.
- Advisor cannot access anything before a verified grant, cannot exceed its scope, and loses access after revocation. Previously downloaded records cannot be recalled.
- Server-enforced authorization, not UI-only controls. Separate financial tables from public directory tables; explicit grants and row-level security on exposed tables. Never expose privileged service keys.
- Test duplicate imports, concurrent updates, reconciliation, cent-level totals, corrections and balanced postings. Verify restore from backup and export fidelity.
- Review database security advisors, end-to-end tests using synthetic accounts, deployment health and data-handling notices before collecting real records.
- Initial deployment uses existing infrastructure where feasible; check storage/backup quotas before offering guarantees about cost or retention.

## Independent core engine

Keep road-network validation and the private Logic Engine API moving independently. Bookkeeping must not become a prerequisite for finding work, publishing a directory listing or understanding a Logic Score.
