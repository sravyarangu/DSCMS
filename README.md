# Digital Spare and Consumables Management System (DSCMS)

This workspace contains the frontend and backend for the Digital Spare and Consumables Management System (DSCMS). It uses a React/Vite frontend and an Express/Mongoose API. No users, inventory, transactions, or other operational data are seeded.

## Requirements

- Node.js 20.19 or later
- MongoDB (local or hosted)
- An SMTP account to enable password reset email

## Configure and run the backend

From `backend\`, install packages, copy `.env.example` to `.env`, then set `MONGODB_URI`, a random `JWT_SECRET` of at least 32 characters, and `FRONTEND_URL`. For password reset and workflow email, also configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`.

```powershell
npm install
npm run create-admin
npm run dev
```

`npm run create-admin` prompts for account details and an un-echoed password, and provisions the first Administrative account. It does not expose a public registration API. Store `.env` securely and never commit it.

User accounts support a separate username, role, department, employee details, and Control Systems/subsystem assignments. Existing user records can be backfilled once after taking a database backup:

```powershell
$env:RUN_USER_SCHEMA_MIGRATION = 'true'
npm run migrate-users
Remove-Item Env:RUN_USER_SCHEMA_MIGRATION
```

Development test users are created only when `NODE_ENV=development`, `ALLOW_DEV_TEST_USERS=true`, and the MongoDB database name contains `dev`, `development`, or `test`. The seed script prompts privately for each password and uses non-deliverable `example.invalid` test emails. Never point it at a production database.

The guarded development seed creates these login IDs (the username is the lowercase ID): `SUP001` (Supervisor), `ENG001` and `ENG002` (Engineers), and `APP001` (Approver). It also creates `ADM001` (Administrative) and `AUD001` (Read-only/Auditor). There are no shared/default passwords: enter and distribute unique passwords privately when prompted. For a real database, create these accounts through **Generics → Access Control** after the first Administrative account is provisioned, and assign valid email addresses. The `Approver` role is view-only; Item Request decisions are made by the Engineer Custodian identified for the selected System/Subsystem.

Seeded Engineers have no System/Subsystem assignments. Approve the required System and Subsystem masters, then use **Access Control → Edit User → Assigned systems / Assigned subsystems** before importing workbooks. Configure at least one real, active Engineer Custodian per subsystem represented in the Excel data.

If the Engineer role has a saved custom permission record, grant `itemRequest.approve`, `itemRequest.reject`, and `itemRequest.return` under **Access Control → Role Permissions** so the assigned Custodian can decide requests.

## Configure and run the frontend

From `frontend\`, install packages, copy `.env.example` to `.env`, and set `VITE_API_URL` if the API is not at `http://localhost:5000/api`.

```powershell
npm install
npm run dev
```

Open the Vite URL (by default `http://localhost:5173`). The browser keeps only an HTTP-only session cookie; no JWT is stored in local storage.

## Implemented

- Database-backed login, logout, current-session endpoint, protected dashboard routes, and single-use expiring password reset tokens.
- Change Password verifies the current password, enforces the password policy, records an audit event, rotates the current session, and invalidates older sessions. Password-reset emails use the configurable SMTP environment variables above.
- Administrative System, Subsystem, and Health Condition masters are available at **Generics → System / Inventory Masters**. Records require approval before being used for imports; each Subsystem is linked to a parent System.
- Control Systems Inventory Data Upload provides Standard and Section III `.xlsx` templates, preview validation, row-level errors, duplicate detection, atomic MongoDB imports, retryable import history, and searchable MongoDB-backed records. Administrative users and Supervisors can import; other roles have read-only access scoped to their system assignments where applicable.
- MongoDB inventory and stock-transaction schemas, protected aggregation APIs, and server-side role checks.
- Database-backed Purchase Order records with searchable MongoDB vendor, currency, and user lookups; role-gated create/update/delete/search; and PDF/DOCX attachments stored with the purchase order.
- Receipt of Items drafts, approval/rejection, and authorized posting; consumable receipts update stock, while asset receipts create linked equipment records.
- Item Requests for consumables, Equipment Issue for tracked assets, and Consumable Item Issue use separate approval workflows. Item Requests require a System/Subsystem; the active Engineer Custodian mapped by the uploaded workbook is the only user who can approve, reject, or return that request. The requester and active Administrative users receive in-app and email notices after the custodian decides; email requires SMTP configuration. Administrative users post an approved issue. Other issue workflows retain their configured approval rules.
- Equipment Details and database-backed Item Help lookup.
- Dashboard summary, section/system item-count distribution and percentage, recent transactions, loading/error/empty states, and a responsive inventory dashboard for Process, Instrumentation, and Control System.
- CSV generation from database records is available for Items, Location/Tags, Equipment Stock Details, Vendors, Purchase Orders, Item Requests, Items Issued, Equipment Stock Summary, Consumable Stock Summary, and the latest 500 Audit Trail records.
- In-app and SMTP email alerts are generated for spare quantities at/below their minimum and for imported Control Systems records nearing/past shelf-life end. The monitor runs at startup and every six hours by default; `INVENTORY_ALERT_INTERVAL_HOURS` changes the interval and `SHELF_LIFE_ALERT_DAYS` changes the 30-day warning window. Shelf life is a duration from the earliest `receiptDate` of a `Posted` Receipt linked through the workbook PO Ref to a Purchase Order (for example, `15 years`). Supported integer units include years, months, weeks, and days. Missing posted receipts and unrecognized durations create review alerts; the system never estimates expiry from Year of Installation.
- Engineers assigned to an imported System/Subsystem and Supervisors in the Control System section can update an inventory record's Health condition. `Bad` is built in and does not require Health Condition master approval; other values must be active and approved. Setting an item to Bad alerts active Administrative users, the mapped Custodian, and active Supervisors whose section is Control System. Changing the status away from Bad deactivates that condition alert. Custom saved role permissions must include `inventory.condition.update`.
- Explicit not-configured states remain for modules that do not yet have working APIs, including stock transfers.
- Available stock counts only approved spare/consumable quantities net of reservations; in-service items are excluded.

Pending approvals count pending stock transactions. Password reset returns a configuration error until SMTP is configured. Add Health Condition values only after the approved canonical list is confirmed; no condition values are seeded by the application.

Purchase Order options are read from active MongoDB `Vendor`, approved Country & Currency, and `User` records. Administrative users manage currency records at **Generics → Country & Currency Master**; records can be added individually or imported from a CSV with columns `Country Name,ISO 4217 Currency Code,Currency Name,Currency Symbol`. Imports and edits remain pending until an Administrator approves them. Duplicate country-code combinations are rejected, while the same ISO code can be used for multiple countries. Only active, approved currencies are offered for new Purchase Orders. Existing Purchase Orders keep their Currency ObjectId; their current currency can still be retained when editing the order, and referenced currency codes cannot be changed or deleted. Attachments are limited to PDF/DOCX files up to 10 MB.

Before importing multiple countries that share one currency code, run the migration from `backend` after taking a database backup:

```powershell
$env:ALLOW_CURRENCY_MASTER_INDEX_MIGRATION = 'true'
npm run migrate-currency-master
```

The migration only replaces the old unique-code index with a unique country-and-code index; it does not change Currency documents or Purchase Order references. Legacy currency records without a country remain available to their existing Purchase Orders but must be completed and approved before they appear in new-order currency choices.

Password changes/resets, Country & Currency CSV imports, Control Systems inventory imports, and receipt/issue approval and posting require MongoDB transactions, so use a replica-set or sharded MongoDB deployment. Only approved receipt posting changes consumable stock. Asset receipt posting creates one equipment placeholder per unit (up to 1,000 per receipt); it does not add assets to consumable stock. Posted Equipment Issues mark tracked equipment as issued; Consumable Item Issues and Item Requests create auditable stock transactions.

Control Systems inventory imports also require MongoDB transactions. Uploads accept `.xlsx` files up to 5 MB with at most 5,000 data rows. System, parent-linked Subsystem, and Health Condition values are checked against active approved master records; built-in `Bad` is accepted without a Health Condition master entry. Global master setup issues are summarized once with affected row numbers. A mismatched Subsystem shows the approved names and a suggestion where appropriate without changing the uploaded cell. Location is checked against active Control System storage locations. Custodian must match an active Engineer User ID assigned to the row's System and, when subsystem assignments are configured for that Engineer, that Subsystem. The ID is resolved to the Engineer's name and saved with both values. The preview can apply a default Engineer or per-row override only to blank Custodian cells; an explicit Excel User ID is never replaced. The Standard template retains all 23 confirmed columns. Installed Qty, Spare QTY, and Minimum Spare Qty remain separate; Excel-imported quantities are inventory reference data and do not become transaction-backed available stock. Section III `Qty` is retained separately as workbook data.

For an Item Request, choose a System and Subsystem that has been imported and select its Custodian. If multiple Engineers appear as Custodians in that subsystem's workbook rows, choose the Engineer ID that owns the requested work. Item Request item lines still use the active Consumable Item master and stock ledger; posting deducts approved, unreserved ledger stock, not the workbook's `Spare QTY`.

Pages still marked **Not configured** include Equipment Request, Consumable Item Transfer, Item Return, Item Return Accept, Location of Item Map, MIS report history, and several generic master-data pages (DBA, categories, Items, Area, Location/Tags, Vendors). The direct legacy shortcuts for Inventory Master, Receipts, Issues, and Stock Transfers are placeholders; use the implemented navigation pages instead.

To create the `Control system` and child `Cryo` master records for a development/test database, use the guarded idempotent seed script. It creates pending records only; an Administrative user must approve the System before approving the Subsystem. It does not seed Health Conditions and must not be used against production:

```powershell
$env:NODE_ENV = 'development'
$env:ALLOW_DEV_CONTROL_SYSTEM_MASTER_DATA = 'true'
npm run seed-control-system-masters
Remove-Item Env:ALLOW_DEV_CONTROL_SYSTEM_MASTER_DATA
```

The script also refuses to run unless the configured MongoDB database name contains `dev`, `development`, or `test`.
