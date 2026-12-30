# Digital Spare and Consumables Management System (DSCMS)

This workspace contains the frontend and backend for the Digital Spare and Consumables Management System (DSCMS). It uses a React/Vite frontend and an Express/Mongoose API. No users, inventory, transactions, or other operational data are seeded.

## Requirements

- Node.js 20.19 or later
- MongoDB (local or hosted)
- An SMTP account to enable password reset email

## Configure and run the backend

From `backend\`, install packages, copy `.env.example` to `.env`, then set `MONGODB_URI`, a random `JWT_SECRET` of at least 32 characters, and `FRONTEND_URL`. For password reset, also configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`.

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
- Item Requests for consumables, Equipment Issue for tracked assets, and Consumable Item Issue use separate approval workflows. Stock or equipment status changes only when the approved issue is posted.
- Equipment Details and database-backed Item Help lookup.
- Dashboard summary, section/system item-count distribution and percentage, recent transactions, loading/error/empty states, and a responsive inventory dashboard for Process, Instrumentation, and Control System.
- Explicit not-configured states for modules that do not yet have working APIs, including reports and stock transfers.
- Available stock counts only approved spare/consumable quantities net of reservations; in-service items are excluded.

Pending approvals count pending stock transactions. Password reset returns a configuration error until SMTP is configured. Add Health Condition values only after the approved canonical list is confirmed; no condition values are seeded by the application.

Purchase Order options are read from active MongoDB `Vendor`, `Currency`, and `User` records. No master records are seeded; populate the vendor and currency collections and provision users before creating purchase orders. Attachments are limited to PDF/DOCX files up to 10 MB.

Password changes/resets, Control Systems inventory imports, and receipt/issue approval and posting require MongoDB transactions, so use a replica-set or sharded MongoDB deployment. Only approved receipt posting changes consumable stock. Asset receipt posting creates one equipment placeholder per unit (up to 1,000 per receipt); it does not add assets to consumable stock. Posted Equipment Issues mark tracked equipment as issued; Consumable Item Issues and Item Requests create auditable stock transactions.

Control Systems inventory imports also require MongoDB transactions. Uploads accept `.xlsx` files up to 5 MB with at most 5,000 data rows. System, parent-linked Subsystem, and Health Condition values are checked against active approved master records; global master setup issues are summarized once with affected row numbers. A mismatched Subsystem shows the approved names and a suggestion where appropriate without changing the uploaded cell. Location is checked against active Control System storage locations. Custodian must match an active Engineer User ID assigned to the row's System; assignments stored as names, ObjectIds, or populated System objects resolve to the approved System master. The preview can apply a default Engineer or per-row override only to blank Custodian cells; an explicit Excel User ID is never replaced. The Standard template retains all 23 confirmed columns. Installed Qty, Spare QTY, and Minimum Spare Qty remain separate; neither Installed Qty nor Spare QTY is posted as available stock. Section III `Qty` is retained separately as workbook data.

To create the `Control system` and child `Cryo` master records for a development/test database, use the guarded idempotent seed script. It creates pending records only; an Administrative user must approve the System before approving the Subsystem. It does not seed Health Conditions and must not be used against production:

```powershell
$env:NODE_ENV = 'development'
$env:ALLOW_DEV_CONTROL_SYSTEM_MASTER_DATA = 'true'
npm run seed-control-system-masters
Remove-Item Env:ALLOW_DEV_CONTROL_SYSTEM_MASTER_DATA
```

The script also refuses to run unless the configured MongoDB database name contains `dev`, `development`, or `test`.
