# Unified Campus Resource, Laboratory and Facility Booking Platform

An enterprise university facility and resource booking platform designed with a custom **LPU-inspired visual identity** (Orange `#F58220`, Charcoal `#292929`, Light Grey `#F5F5F5`, Blue `#1976B9`).

---

## 1. System Architecture & Tech Stack

This project is structured as a production-grade monorepo containing two interconnected frontend/full-stack applications sharing a PostgreSQL database and a shared types package:

```
├── packages/
│   └── shared/          # Shared TypeScript interfaces, enums, DTOs, and constants
├── apps/
│   ├── web/             # Next.js 14 (App Router) + API Route Handlers + Prisma ORM (Port 3000)
│   └── admin/           # React + Vite + TypeScript + Recharts + React Router (Port 5173)
```

- **Main Web Application & API (`apps/web`)**: Next.js 14 (App Router), React, TypeScript, Tailwind CSS, Lucide Icons, QRCode. All REST API endpoints are hosted as Next.js Route Handlers (`/api/*`), powered by Prisma ORM singleton, JWT auth with httpOnly cookies & Bearer tokens, bcryptjs, and Zod runtime environment validation.
- **Admin Analytics Application (`apps/admin`)**: React + Vite, TypeScript, React Router v6, Recharts, Tailwind CSS. Connects to `http://localhost:3000/api` with credentials and preflight CORS support.
- **Database**: PostgreSQL with Prisma ORM (managed in `apps/web/prisma`).
- **Note**: The legacy standalone Express backend (`apps/backend`, port 5001) has been completely migrated into Next.js Route Handlers inside `apps/web` (port 3000) and removed.

---

## 2. User Roles & Demo Credentials

The platform implements four distinct roles with role-based access control (RBAC):

| Role | Name | Email | Password | Access Privileges |
| :--- | :--- | :--- | :--- | :--- |
| **Student** | Ketan Meshram | `ketan.12204598@lpu.in` | `Lpu@12345` | Classrooms, Labs, Sports, Equipment, personal timetable, QR check-in |
| **Faculty** | Dr. Arvind Sharma | `arvind.cse@lpu.in` | `Lpu@12345` | Priority booking, Seminar Halls, Lab Sessions, bypass approval |
| **Department Approver** | Prof. Meenakshi Sundaram | `approver.sece@lpu.in` | `Lpu@12345` | Review pending queue, approve, decline with reasons, modify rooms |
| **Administrator** | Rajesh Verma | `admin.estate@lpu.in` | `Lpu@12345` | Full access, Vite Recharts analytics, user roles, policies, maintenance |

> **Pro-Tip**: The login page and sidebar include a **1-Click Instant Demo Login** bar that allows you to switch between all 4 roles immediately without typing credentials!

---

## 3. Ten Development Modules Implemented

1. **Authentication (Module 1)**:
   - Split-screen hero login with campus backdrop and 4 capability pills.
   - JWT authentication via httpOnly cookie + Authorization header, bcrypt password hashing, role-based guard helpers.
   - 1-Click fast role switcher for evaluations.

2. **Dashboard (Module 2)**:
   - Matches the LPU UMS screenshot with greeting `Good morning, [Name] ☀️`.
   - 4 Stat Cards: Upcoming Bookings, Pending Requests, Available Resources, Club Bookings.
   - **Smart Allocation Assistant**: Recommends best-fit rooms based on expected attendance, activity type, and timing.
   - **My Schedule (This Week)**: Interactive weekday picker (Mon-Sun) with visual lecture and meeting timeline.
   - **Upcoming Bookings**: Quick check-in QR code launch, status indicators.
   - **Recommended Facilities**: Smart room suggestions with capacity tags and instant booking.

3. **Resource Discovery (Module 3)**:
   - Matches Screenshot 3 with category filter pills (Classrooms, Labs, Seminar Halls, Meeting Rooms, Sports, Equipment, Vehicles).
   - Multi-criteria filter: Date, Time Slot, Building / Block, Capacity range, Equipment checkboxes (Projector, AC, Smart Board, Whiteboard, Computers, etc.), Availability.
   - Grid and List view switcher, Sort by Relevance / Capacity / Name.
   - Resource Detail modal with full facility specs and booking buttons.

4. **Availability Calendar (Module 4)**:
   - Weekly matrix view integrating regular academic classes (e.g. INT-306 DBMS, CSE-316 DAA).
   - Confirmed bookings and free slots with 1-click `Reserve Slot` trigger.

5. **Booking System (Module 5)**:
   - Comprehensive reservation form with agenda, attendance, priority, and date/time.
   - **Strict Double-Booking Prevention**: Prohibits overlapping room reservations (returns 409).
   - **Timetable Conflict Verification**: Blocks bookings during scheduled lectures.
   - Auto-generates unique 8-character reference (`LPU-2026-XXXX`) and 6-digit verification PIN.

6. **Approval Workflow (Module 6)**:
   - Dedicated Approvals queue for Approvers & Administrators.
   - Review attendee size, requester identity, and agenda.
   - **Approve**: Confirms request and issues check-in code.
   - **Decline**: Rejects with custom explanatory notes.
   - **Modify & Reassign**: Reallocates booking to an alternative facility with suitable capacity.

7. **Check-in System (Module 7)**:
   - High-resolution SVG QR code generation for venue scanning.
   - 6-digit numeric PIN verification (`/api/checkin/verify`).
   - **Serverless Auto-Release Cron**: Exposes `GET /api/cron/auto-release` with `Authorization: Bearer <CRON_SECRET>`. Marks overdue bookings as `NO_SHOW`, releases the room back to the pool, and notifies the requester. Configured in `vercel.json` to run every 5 minutes.

8. **Analytics Dashboard (Module 8 - React + Vite + Recharts)**:
   - Standalone Vite application running on port 5173.
   - Hourly Peak Occupancy Heatmap (AreaChart) comparing weekday vs weekend demand.
   - Facility category allocation breakdown (BarChart).
   - Weekly reservations vs verified check-ins vs no-shows (Multi-BarChart).
   - Department space distribution (PieChart / Donut).
   - Top-5 high demand facilities ranking table.

9. **Administration (Module 9)**:
   - **User Management**: View all users and update roles with instant persistence.
   - **Facility Governance**: Toggle maintenance downtime with custom reasons; create new facilities; delete decommissioned assets.
   - **Department Policies**: Configure max advance booking window (days), weekly student quotas, and auto-release timeouts.
   - **System Audit Trail**: Complete immutable log of all platform activities.

10. **Notifications & Polish (Module 10)**:
    - Notification bell with unread badge counter and dropdown.
    - Full alerts inbox with "Mark all read" action.
    - Fully responsive desktop, tablet, and mobile layouts with clean typography.

---

## 4. How to Run the Platform

### Prerequisites
- Node.js `v18+` or `v20+`
- PostgreSQL running locally (Database name: `lpu_campus_booking`)

### Setup and Database Initialization

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Database Push & Seed**:
   ```bash
   npm run db:push
   npm run db:seed
   ```

### Starting the Applications

Open two terminals from the repository root:

```bash
# Terminal 1: Next.js Web App & API (Port 3000)
npm run dev -w apps/web

# Terminal 2: Admin Vite React App (Port 5174)
npm run dev -w apps/admin
```

- **Main Web Application & API**: `http://localhost:3000`
- **Admin Analytics Dashboard**: `http://localhost:5174`

---

## 5. Environment Configuration

Copy the example templates and never commit `.env` files to Git:

- **Web & API (`apps/web/.env.example`)**:
  - `DATABASE_URL` — Pooled PostgreSQL connection string for runtime queries (add `?sslmode=require&pgbouncer=true&connection_limit=20` on Neon/pgBouncer).
  - `DIRECT_URL` — Direct non-pooled PostgreSQL connection string for `npx prisma migrate deploy`.
  - `JWT_SECRET`, `CHECKIN_TOKEN_SECRET`, `RESOURCE_SECRET_ENCRYPTION_KEY` (64 hex chars), `CRON_SECRET` — generate each with `openssl rand -hex 32`.
  - `ALLOWED_ORIGINS` — Comma-separated explicit origins (never `*` in production).
  - `APP_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_ADMIN_URL`, `CROSS_SITE_COOKIES`.
  - `ENABLE_DEMO_LOGIN="false"`, `NEXT_PUBLIC_ENABLE_DEMO_LOGIN="false"` in production.
  - `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD` (required for `npm run db:seed:prod`).
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` (required for production email delivery; without SMTP in production, emails fail gracefully with an admin warning).
- **Admin Portal (`apps/admin/.env.example`)**:
  - `VITE_API_BASE_URL` — Full URL to deployed Next.js API (e.g. `https://<your-web-domain>/api`).
  - `VITE_WEB_URL` — Full URL to deployed Next.js Requester Portal.
  - `VITE_ENABLE_DEMO_LOGIN="false"` in production.

---

## 6. Hosted PostgreSQL & Prisma Production Migrations

1. Provision a hosted PostgreSQL database (recommended: **Neon PostgreSQL** or **Prisma Postgres**).
2. Obtain both the **pooled** connection string (`DATABASE_URL`) and the **direct** connection string (`DIRECT_URL`).
3. Apply production migrations and seed the initial administrator safely (never run `migrate dev` or `db seed` dev scripts in production):
   ```bash
   npx prisma generate --schema=apps/web/prisma/schema.prisma
   npx prisma migrate deploy --schema=apps/web/prisma/schema.prisma
   npm run db:seed:prod
   ```

---

## 7. Vercel Deployment (Two Applications)

Deploy two Vercel projects from the same GitHub repository:

### Project 1: Main Web & API (`apps/web`)
- **Root Directory:** `apps/web`
- **Framework Preset:** `Next.js`
- **Install Command (from repo root or workspace):** `cd ../.. && npm ci`
- **Build Command:** `npm run build` (runs `prisma generate && next build`, with `transpilePackages: ['@lpu/shared']` in `next.config.js`)
- **Cron Schedule (`apps/web/vercel.json`):** `GET /api/cron/auto-release` every 5 minutes (`*/5 * * * *`), authenticated via `Authorization: Bearer <CRON_SECRET>`.

### Project 2: Admin Portal (`apps/admin`)
- **Root Directory:** `apps/admin`
- **Framework Preset:** `Vite`
- **Install Command:** `cd ../.. && npm ci`
- **Build Command:** `cd ../.. && npm run build -w packages/shared && npm run build -w apps/admin`
- **Output Directory:** `dist`
- **SPA Routing (`apps/admin/vercel.json`):** Rewrites `/(.*)` to `/index.html`.
- **Cross-Origin Auth:** Set `ALLOWED_ORIGINS` on `apps/web` to include both the web and admin production URLs, and set `CROSS_SITE_COOKIES="true"` if deploying on separate domains (`admin` also sends `Authorization: Bearer` tokens).

---

## 8. Production Smoke Tests & Automated QA

After deploying both Vercel projects:
1. Verify `GET https://<web-domain>/api/health` returns `200` with `{ "status": "online", "database": "connected" }`.
2. Verify `GET https://<web-domain>/api/cron/auto-release` without `Authorization: Bearer <CRON_SECRET>` returns `401`.
3. Sign in as the seeded administrator (`ADMIN_EMAIL`) on both the Requester and Admin portals, create a resource, create/cancel/check-in a booking, and confirm persistence across page reloads.
4. See [docs/QA.md](docs/QA.md) for the complete R1–R10 backend, concurrency, security, Playwright E2E, and `axe-core` verification procedures.


---

## LOCAL PRESENTATION MODE — OFFLINE BACKUP

Use this workflow to run the complete platform entirely on your MacBook without internet access (no Neon or Vercel required):

### Prerequisites
1. Ensure local PostgreSQL is running:
   ```bash
   pg_isready || brew services start postgresql@16
   ```
2. Ensure `apps/web/.env` points to your local PostgreSQL database (`localhost:5432/lpu_campus_booking`) with `DEMO_MODE="true"` and `NEXT_PUBLIC_DEMO_MODE="true"`.

### One-Time / Safe Repeatable Setup & Startup
```bash
npm install
npm run db:setup
npm run dev
```

- `npm run db:setup` generates the Prisma client, applies migrations (`prisma migrate deploy`), and runs the idempotent local presentation seed (`apps/web/prisma/seed.local.ts`) without deleting existing records.
- `npm run dev` starts:
  - **Web & API (`apps/web`):** `http://localhost:3000`
  - **Admin Console (`apps/admin`):** `http://localhost:5173`
- **Local Demo Accounts:** See Section 2 (`ketan.12204598@lpu.in`, `arvind.cse@lpu.in`, `approver.sece@lpu.in`, `admin.estate@lpu.in`), or register a new Student/Faculty directly on `http://localhost:3000/login` using any email address.
