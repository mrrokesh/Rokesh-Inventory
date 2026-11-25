# Rokesh Inventory

Full inventory management for goods, services and composite items: purchasing, sales, multi-warehouse stock with FIFO costing, payments, credits, reports, documents and role-based users.

Built as a **multi-tenant SaaS**: each client is an organization on a shared database. You operate all clients from a **Super Admin** console at `/platform`.

- `backend/` – Node.js + TypeScript + Express + PostgreSQL API
- `frontend/` – React + TypeScript + Vite single-page app (routes load on demand)

## Project structure

```
backend/src/
  server.ts, config.ts, db.ts, migrate.ts
  migrations/        numbered .sql files, applied automatically on start
  middleware/        auth (login token, permissions)
  lib/               shared business logic: stock (FIFO), documents, GST, numbering, mailer, workflows…
  routes/
    auth/            sign up, login, users
    catalog/         items, item groups, price lists, customers & vendors
    sales/           estimates, sales orders, invoices, retainers, credit notes, challans
    purchases/       purchase orders, bills, vendor credits, payments, landed costs
    inventory/       adjustments, transfers, stock counts, assemblies, picklists, tasks
    documents/       shared document router, attachments, comments
    reports/         reports, custom reports, schedules, dashboard
    settings/        settings, currencies, email, integrations, notifications, workflows
    modules/         custom modules and public web forms
    platform/        Super Admin console and customer portal
  types/             Express request typings

frontend/src/
  app/               main.tsx (entry) and App.tsx (routes)
  api/               API client (import from '@/api')
  auth/              login state (import from '@/auth')
  config/            brand name and constants
  components/        shared UI: Layout, tables, pickers, modals, icons
  lib/               formatting, lookups, theme, markdown
  pages/<area>/      one folder per area: items, contacts, docs, inventory, reports, settings, portal…
  styles/            styles.css (main stylesheet) and responsive.css (Tailwind utilities + phone/tablet rules)
  types/             shared TypeScript types

docs/user-guide/     help articles, also shown in the app's Help Center
```

Imports in the frontend use the `@/` alias for `src/` (for example `import { api } from '@/api'`).
Styling is plain CSS with CSS variables for light/dark themes. Tailwind v4 utilities are available
(without its CSS reset), so new code can use utility classes next to the existing ones.

Tailwind utilities are marked `!important`, so a utility with the same name as one of our own classes
would override it. Our `.table` and `.grow` are excluded with `@source not inline(...)` in
`styles/responsive.css`. If you add a component class that matches a Tailwind utility name, add it there too.

Every screen is checked for horizontal overflow at 320, 375, 768, 1024 and 1440 px (small phone to desktop):
tables scroll inside their own box, and page headers, dropdowns and modals stay within the screen.
Below 960 px the sidebar becomes a drawer opened by a large (40 px) menu button, and below 860 px the Settings
menu turns into one row of buttons you swipe sideways, scrolled to the current page.

## 1. Database
Create an empty PostgreSQL database (PostgreSQL 13+):

```
createdb -U postgres inventory
```

## 2. Backend
```
cd backend
copy .env.example .env      # then edit DATABASE_URL, JWT_SECRET, and PLATFORM_ADMIN_*
npm install
npm run dev                 # http://localhost:4000 — migrations run automatically
```

On first start, if `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD` are set and no platform admin exists, that Super Admin account is created.

## 3. Frontend
```
cd frontend
npm install
npm run dev                 # http://localhost:5173 (proxies /api to the backend)
```

| URL | Who |
|-----|-----|
| http://localhost:5173/platform | **You** — Super Admin (create clients, plans, suspend orgs, impersonate, trials) |
| http://localhost:5173/login | **Client staff** — organization users |
| http://localhost:5173/portal/\<slug\> | **Customer portal** — B2B buyers for that org |
| http://localhost:5173/pricing | Public pricing |
| http://localhost:5173/support | Support contact |
| http://localhost:5173/terms · /privacy | Legal pages |

### How users sign up

**Default is `open`** (local `.env.example` and `render.yaml`): anyone can create an organization at `/signup`.

Set `SIGNUP_MODE` in `backend/.env` (or Render Environment) and restart/redeploy the API after changing it:

| Mode | Behaviour |
|------|-----------|
| `open` | Anyone can use **Create an organization** at `/signup`. New orgs start on the **Starter** plan in **trial** (`TRIAL_DAYS`, default 14). |
| `invite_only` | Public signup shows “Signup closed”. You create each client from `/platform` and send an invite link. |
| `closed` | Same as invite-only (no public signup). |

If the live site still says “Signup closed”, the Render API still has `SIGNUP_MODE=invite_only` — change it to `open` in the Render dashboard (Environment) and redeploy. The Vercel UI alone cannot open signup; the API env controls it.

**Platform-provisioned clients** (works in every mode):

1. Sign in at `/platform` with the Super Admin credentials from `.env`
2. **Organizations → New client** — name, admin email, plan (Starter / Growth / Business)
3. Copy the invite link and send it to the client admin so they set a password
4. From the org page you can change plan, suspend/reinstate, create a **payment link**, or **Login as client** (impersonate, with a banner)

Plans enforce max **users**, **warehouses**, and **items**, plus module flags (Shopify, Shiprocket, portal, announcements, SMS). Org status (`trial` / `active` / `suspended` / `cancelled`) blocks normal login when not allowed. Expired trials and unpaid periods are auto-suspended. Platform actions go to the platform audit log.

Client admins see **Settings → Billing** (plan, paid-until, pay/renew via platform Razorpay when configured).

| Env | Purpose |
|-----|---------|
| `SIGNUP_MODE` | `open`, `invite_only`, or `closed` |
| `TRIAL_DAYS` | Trial length when `SIGNUP_MODE=open` (default 14) |
| `PLATFORM_ADMIN_EMAIL` / `PLATFORM_ADMIN_PASSWORD` / `PLATFORM_ADMIN_NAME` | First Super Admin (created on startup if missing) |
| `SUPPORT_EMAIL` | Pricing, support and billing contact |
| `PLATFORM_RAZORPAY_*` | Your Razorpay keys for charging client subscriptions (optional) |

Each organization still gets: primary warehouse, default roles (Admin, Manager, Sales User, Purchase User, Warehouse User, Accountant), units and document numbering (SO-00001, PO-00001, INV-000001 …).

### Production (Rokesh Cloud, single service)

[Rokesh Cloud](https://host.rokeshcloud.com) runs the whole app as **one web service** from the root `Dockerfile`:
it builds the frontend and the Node API serves both the website and `/api` from the same address, so no
`VITE_API_URL` or cross-site CORS setup is needed.

1. In Rokesh Cloud, connect GitHub and give the **rokeshcloud-host** app access to `mrrokesh/Rokesh-Inventory`.
2. In the **Inventory** project, add a web service from the repo: root `/`, build pack **Dockerfile**, port **4000**.
3. Add a PostgreSQL database in the same project and link it, or set `DATABASE_URL` to an existing database.
   Tables are created automatically on first start (migrations run on startup).
4. Environment variables on the service:
   - `DATABASE_URL` (set by linking the database)
   - `JWT_SECRET`, a long random string
   - `NODE_ENV=production`, `PORT=4000`
   - `APP_URL` and `CORS_ORIGIN`, both set to the service URL (`https://<id>.host.rokeshcloud.com`)
   - `SIGNUP_MODE`, `PLATFORM_ADMIN_EMAIL` / `PLATFORM_ADMIN_PASSWORD`, `SUPPORT_EMAIL` and the optional
     `PLATFORM_RAZORPAY_*` keys, as in the Render list below
   - `ROKESH_NOTIFY_API_KEY` (secret), an API key from [Rokesh Cloud Notifications](https://notifications.rokeshcloud.com).
     It turns on the built-in email sender and email codes (OTP) for sign-in, sign-up and password reset.
     Optional: `ROKESH_NOTIFY_FROM_EMAIL` (default `noreply@notifications.rokeshcloud.com`, must be on a verified domain)
   - `GOOGLE_CLIENT_ID` (optional), a Google OAuth client ID of type *Web application* whose **Authorized JavaScript
     origins** include the site address. It turns on "Continue with Google".
   - Passkeys work only on the addresses listed in `APP_URL` / `CORS_ORIGIN`, over https (or localhost).
5. Deploy. On the Free plan auto-deploy is off, so press **Deploy** (or ask Claude to deploy) after each push.
6. Custom domain (optional): add it to the service in Rokesh Cloud, then at your domain registrar create a
   `CNAME` record pointing to `<service-id>.host.rokeshcloud.com`. Add the new address to `APP_URL` / `CORS_ORIGIN`
   and to the Google client's **Authorized JavaScript origins**.

If sign-in codes or emails fail with "Could not reach the email service", the service cannot reach
`notifications.rokeshcloud.com` from inside Rokesh Cloud. The server log shows `Email service unreachable (...)`
with the network error. Allow that outbound connection, or set `ROKESH_NOTIFY_API_URL` to an address the
container can reach.

Uploaded files (logos, attachments) are stored on the container disk and are lost when it is rebuilt.

### Production (Vercel + Render)

Frontend goes to [Vercel](https://vercel.com), API to [Render](https://render.com). Use the same PostgreSQL `DATABASE_URL` as local (do not create a new hosted database unless you want one).

**1. Render (API)** — New Web Service from `mrrokesh/Rokesh-Inventory`, or Blueprint `render.yaml`.

- Root directory: `backend`
- Build: `npm ci`
- Start: `npx tsx src/server.ts`
- Environment:
  - `DATABASE_URL` — the Postgres URL already used in this project
  - `JWT_SECRET` — long random string (same idea as `backend/.env`)
  - `APP_SECRET` — optional; defaults to `JWT_SECRET` if empty
  - `CORS_ORIGIN` — your Vercel URL, e.g. `https://rokesh-inventory.vercel.app`
  - `APP_URL` — same Vercel URL (emails, portal, payment links)
  - `SIGNUP_MODE` — `open` (self-serve trials; default in `render.yaml`) or `invite_only` / `closed`
  - `PLATFORM_ADMIN_EMAIL` / `PLATFORM_ADMIN_PASSWORD` — create the first Super Admin (use a strong password; change after first login via Platform → Admins)
  - `SUPPORT_EMAIL` — shown on pricing, support and billing pages
  - `PLATFORM_RAZORPAY_KEY_ID` / `PLATFORM_RAZORPAY_KEY_SECRET` / `PLATFORM_RAZORPAY_WEBHOOK_SECRET` — optional; your Razorpay account for charging client subscriptions (webhook: `{APP_URL}/api/hooks/platform-razorpay`)
  - `ROKESH_NOTIFY_API_KEY` (secret) and optional `ROKESH_NOTIFY_FROM_EMAIL` — built-in email sender and email codes (OTP), as above
  - `GOOGLE_CLIENT_ID` — optional; "Continue with Google" (add the Vercel URL to the client's Authorized JavaScript origins)
  - `NODE_ENV=production`
  - Render sets `PORT` for you

After syncing `render.yaml`, set the `sync: false` secrets in the Render dashboard (platform admin password, Razorpay keys, database URL). If you previously set `SIGNUP_MODE=invite_only` manually on Render, update or remove that override so Blueprint/`open` takes effect, then redeploy.

After the first deploy, copy the Render URL (`https://….onrender.com`). Disk uploads on Render’s free instance are wiped on restart.

**2. Vercel (UI)** — Import the same GitHub repo.

- Root Directory: `frontend`
- Framework: Vite
- Environment: `VITE_API_URL` = the Render URL with **no** trailing slash
- Redeploy after setting it (Vite bakes this in at build time)

Local `npm run dev` is unchanged: leave `VITE_API_URL` empty so Vite still proxies `/api` to `http://localhost:4000`.

Open the live Super Admin console at `https://your-vercel-app/platform`.

## User guide
Plain-language guides for non-technical users are in [docs/user-guide](docs/user-guide/README.md).
The same guides are built into the app under **Help & Guides**, and the **?** button on every screen opens the guide for that screen.

## Recommended setup order
1. Choose signup mode (`open` or platform-provisioned), then create/invite the org admin
2. Settings → Organization profile (address, logo, GST/PAN, fiscal year), Taxes, Warehouses, Shipping carriers
3. Items (or Import → CSV template) with opening stock; Item groups for variants; Composite items for kits
4. Customers and Vendors (CSV import available)
5. Purchase: Purchase order → Issue → Receive → Convert to bill → Record payment
6. Sales: Sales order → Confirm → Create package → Ship → Create invoice → Record payment
7. Returns: Sales order → Create sales return → Receive → Create credit note → Apply/refund
8. Settings → Users: invite staff and assign roles (copy the invite link and send it to them)
9. Settings → Announcements: post notices for the team (megaphone icon in the top bar)

## Stock rules
- FIFO cost lots per warehouse; stock cannot go negative unless enabled in Organization profile.
- Confirmed sales order → stock committed. Shipment → stock out. Direct invoice (no sales order) → stock out when marked sent.
- Purchase receive → stock in. Direct bill (no purchase order) → stock in when opened.
- Sales return receive → stock in (unless "back to stock" is unticked). Vendor credit with "goods returned" → stock out.
- Transfer orders move stock (and its cost) between warehouses; assemblies build/break composite items.
- Only drafts can be edited; posted documents are voided/deleted, which reverses their stock effects.

## Also included
- Estimates (quotes) → sales orders; delivery challans (on approval / job work) → invoices
- Retainer invoices: take advance payments and apply them to later invoices
- Configure features: turn whole modules on or off per organization (Settings → Features)
- Email templates: your own subject and message per document type, with placeholders such as `{{contact_name}}` (Settings → Email templates)
- Data backup: download all of your organization's data as one multi-sheet Excel workbook (Settings → Data backup)
- Responsive layout tested on every screen at 320, 375, 768, 1024 and 1440 px (phones, tablets, laptops, desktops)
- Stock counts, picklists, and tasks (warehouse ops)
- Serial-number and batch/expiry tracking (FIFO serials, first-expiry-first-out batches, full unit history)
- Customer portal at `/portal/<org-slug>` (invoices, orders, quotes, shipments, statement, comments, pay online)
- Team announcements (Settings → Announcements) and operational notifications (bell: low stock, packing, overdue, tasks)
- Email: a built-in sender (Rokesh Cloud Notifications) works out of the box; each organization can switch to its own SMTP account (Settings → Email)
- Email codes (OTP): sign in without a password, confirm the email address at sign-up, and reset a forgotten password; welcome and password-changed emails
- Customer and vendor emails like Zoho Inventory: payment thank-you receipts, payment advice to vendors, account
  statements, overdue payment reminders (by hand or automatically after chosen days), shipment notifications with
  tracking, and a daily low-stock alert to administrators (Settings → Email → Automatic emails; wording in Email templates)
- Passkeys: sign in with fingerprint, face or device lock (WebAuthn), added per device under My Profile
- Sign in with Google (set `GOOGLE_CLIENT_ID`); new Google users go straight to sign-up with their email already confirmed
- GST: CGST/SGST vs IGST by place of supply, HSN on documents, GSTR-1 (B2B, B2CL, B2CS, CDNR, HSN) and GSTR-3B reports
- Integrations (Settings → Integrations): Razorpay payment links with automatic payment recording, Shiprocket booking +
  tracking, Shopify order import + stock sync; API keys and signed outbound webhooks for anything else
- Excel export for lists and reports
- Public marketing pages: `/pricing`, `/support`, `/terms`, `/privacy`
- Super Admin: impersonation, plan module flags, trials overview, SaaS payment links and auto-suspend

For email links, the customer portal and payment webhooks, set `APP_URL` in `backend/.env` to the public address of the app.
Razorpay, Shiprocket and Shopify connect with your own accounts; they were built against the providers' documented APIs
and should be tested with your test/sandbox credentials before going live.

Licensed under the [Apache License 2.0](LICENSE).
