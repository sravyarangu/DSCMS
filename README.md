# DSCMS foundation

This workspace contains a React/Vite frontend and an Express/Mongoose API. No users, inventory, transactions, or other operational data are seeded.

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
- Dashboard summary, section/system item-count distribution and percentage, recent transactions, loading/error/empty states, and a responsive inventory dashboard for Process, Instrumentation, and Control System.
- Explicit future-module placeholders for Inventory Master, Receipts, Issues, and Stock Transfers.
- Available stock counts only approved spare/consumable quantities net of reservations; in-service items are excluded.

Pending approvals count pending stock transactions. Password reset returns a configuration error until SMTP is configured. The Inventory Master, Receipts, Issues, and Stock Transfers workflows remain placeholders. This implementation follows the pasted URD summary; a separate URD file was not included in the workspace.
