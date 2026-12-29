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

## Configure and run the frontend

From `frontend\`, install packages, copy `.env.example` to `.env`, and set `VITE_API_URL` if the API is not at `http://localhost:5000/api`.

```powershell
npm install
npm run dev
```

Open the Vite URL (by default `http://localhost:5173`). The browser keeps only an HTTP-only session cookie; no JWT is stored in local storage.

## Implemented

- Database-backed login, logout, current-session endpoint, protected dashboard routes, and single-use expiring password reset tokens.
- MongoDB inventory and stock-transaction schemas, protected aggregation APIs, and server-side role checks.
- Database-backed Purchase Order records with searchable MongoDB vendor, currency, and user lookups; role-gated create/update/delete/search; and PDF/DOCX attachments stored with the purchase order.
- Receipt of Items drafts, approval/rejection, and authorized posting; consumable receipts update stock, while asset receipts create linked equipment records.
- Item Requests for consumables, Equipment Issue for tracked assets, and Consumable Item Issue use separate approval workflows. Stock or equipment status changes only when the approved issue is posted.
- Equipment Details and database-backed Item Help lookup.
- Dashboard summary, section/system item-count distribution and percentage, recent transactions, loading/error/empty states, and a responsive inventory dashboard for Process, Instrumentation, and Control System.
- Explicit not-configured states for modules that do not yet have working APIs, including master-data maintenance, reports, and stock transfers.
- Available stock counts only approved spare/consumable quantities net of reservations; in-service items are excluded.

Pending approvals count pending stock transactions. Password reset returns a configuration error until SMTP is configured. Master-data CRUD interfaces are not yet available; populate required master collections through an authorized database provisioning process. This implementation follows the pasted URD summary; a separate URD file was not included in the workspace.

Purchase Order options are read from active MongoDB `Vendor`, `Currency`, and `User` records. No master records are seeded; populate the vendor and currency collections and provision users before creating purchase orders. Attachments are limited to PDF/DOCX files up to 10 MB.

Receipt and issue approval/posting require MongoDB transactions, so use a replica-set or sharded MongoDB deployment. Only approved receipt posting changes consumable stock. Asset receipt posting creates one equipment placeholder per unit (up to 1,000 per receipt); it does not add assets to consumable stock. Posted Equipment Issues mark tracked equipment as issued; Consumable Item Issues and Item Requests create auditable stock transactions.
