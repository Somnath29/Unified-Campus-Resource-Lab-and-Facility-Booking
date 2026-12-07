# 🏛️ Unified Campus Resource, Laboratory & Facility Booking Platform

### A Unified Digital Infrastructure for Smarter Campus Resource Management

<p align="center">
  **Discover. Reserve. Approve. Manage.**
</p>

A comprehensive, enterprise-oriented university facility management and resource booking platform designed to simplify how students, faculty, department approvers, and administrators discover, reserve, allocate, and manage campus resources.

Built with a modern TypeScript ecosystem, PostgreSQL, Prisma ORM, Next.js, and React, the platform brings resource discovery, intelligent allocation, approval workflows, QR-based check-ins, utilization analytics, and administrative governance into one integrated campus management ecosystem.

**Designed with an LPU-inspired visual identity**, featuring Orange `#F58220`, Charcoal `#292929`, Light Grey `#F5F5F5`, and Blue `#1976B9`.

---

## ✨ Platform Highlights

| Capability | Description |
|---|---|
| 🔐 Role-Based Access | Four dedicated user roles with controlled permissions |
| 🏢 Smart Resource Discovery | Search and filter facilities using multiple criteria |
| 🧠 Intelligent Allocation | Recommend suitable facilities based on booking requirements |
| 📅 Availability Management | Visualize schedules, occupied slots, and available resources |
| 📋 Approval Workflows | Review, approve, reject, modify, and reassign reservations |
| 📲 QR-Based Check-in | Secure booking verification through QR codes and PINs |
| 📊 Analytics & Insights | Visualize occupancy, utilization, and booking trends |
| ⚙️ Administration | Manage users, facilities, policies, and audit records |
| 🔔 Notifications | Keep users informed about booking and approval updates |
| 📱 Responsive Interface | Accessible across desktop, tablet, and mobile devices |

---

# 📑 Table of Contents

1. [System Overview](#-system-overview)
2. [System Architecture](#-system-architecture)
3. [Technology Stack](#-technology-stack)
4. [User Roles & Access Control](#-user-roles--access-control)
5. [Core Modules & Features](#-core-modules--features)
6. [Key System Workflows](#-key-system-workflows)
7. [Project Structure](#-project-structure)
8. [Getting Started](#-getting-started)
9. [Environment Configuration](#-environment-configuration)
10. [Database & Prisma Setup](#-database--prisma-setup)
11. [Production Deployment](#-production-deployment)
12. [Security Architecture](#-security-architecture)
13. [Testing & Quality Assurance](#-testing--quality-assurance)
14. [Future Scope](#-future-scope)

---

# 🚀 System Overview

University campuses contain hundreds of shared resources, including classrooms, laboratories, seminar halls, sports facilities, meeting rooms, equipment, and other institutional assets.

Managing these resources through disconnected processes can create scheduling conflicts, inefficient allocation, approval delays, and poor resource visibility.

The **Unified Campus Resource, Laboratory & Facility Booking Platform** addresses these challenges through a centralized digital system.

### What the platform delivers

- Centralized discovery and reservation of campus facilities.
- Automated availability and timetable conflict verification.
- Intelligent facility recommendations based on user requirements.
- Structured approval and reassignment workflows.
- Secure booking verification and automated room release.
- Real-time administrative visibility into resource utilization.
- Centralized facility governance and institutional policies.

The platform is designed around four interconnected user experiences:

**Requester Portal → Approval Management → Facility Administration → Analytics Dashboard**

---

# 🏗️ System Architecture

The platform follows a modular monorepo architecture with two independently deployable frontend applications, a centralized API layer, and a shared PostgreSQL database.

### High-Level Architecture

```mermaid
flowchart TB
    U["Campus Users"]

    subgraph FRONTEND["Presentation Layer"]
        WEB["Next.js Requester Portal"]
        ADMIN["React Admin & Analytics Portal"]
    end

    subgraph BACKEND["Application Layer"]
        API["Next.js API Route Handlers"]
        AUTH["Authentication & RBAC"]
        SERVICES["Booking & Approval Services"]
        CRON["Scheduled Auto-Release"]
    end

    subgraph DATA["Data Layer"]
        PRISMA["Prisma ORM"]
        DB[("PostgreSQL Database")]
        SHARED["Shared TypeScript Package"]
    end

    U --> WEB
    U --> ADMIN
    WEB --> API
    ADMIN --> API
    API --> AUTH
    API --> SERVICES
    API --> CRON
    AUTH --> PRISMA
    SERVICES --> PRISMA
    CRON --> PRISMA
    PRISMA --> DB
    WEB -.-> SHARED
    ADMIN -.-> SHARED
```

### Application Components

| Component | Responsibility | Port |
|---|---|---|
| Requester Portal | User-facing booking and resource management | 3000 |
| Admin Portal | Administrative management and analytics | 5174 |
| API Layer | Authentication, business logic, and REST endpoints | 3000 |
| PostgreSQL | Persistent relational data storage | 5432 |

**Architecture Note:** The legacy standalone Express backend has been migrated into Next.js API Route Handlers. The platform no longer requires a separate Express backend service.

---

# 💻 Technology Stack

### Frontend Development

| Technology | Purpose |
|---|---|
| Next.js 14 | Main application and API framework |
| React | Component-based user interface |
| TypeScript | Static typing and maintainability |
| Tailwind CSS | Responsive styling and design system |
| Lucide Icons | Interface iconography |
| React Router v6 | Admin application navigation |
| Recharts | Analytics and data visualization |
| QRCode | QR-based booking verification |

### Backend & Data Management

| Technology | Purpose |
|---|---|
| Next.js Route Handlers | REST API endpoints |
| Prisma ORM | Database access and schema management |
| PostgreSQL | Relational database |
| JWT | Authentication and token management |
| bcryptjs | Password hashing |
| Zod | Runtime validation and environment validation |

### Infrastructure & Deployment

| Technology | Purpose |
|---|---|
| Vercel | Application hosting and deployment |
| Neon / Prisma Postgres | Hosted PostgreSQL |
| Vercel Cron | Scheduled booking auto-release |
| Git & GitHub | Version control and collaboration |
| Playwright | End-to-end testing |
| axe-core | Accessibility testing |

---

# 👥 User Roles & Access Control

The platform implements Role-Based Access Control (RBAC), ensuring that every user interacts with the system according to their assigned institutional responsibilities.

| Role | Primary Responsibilities |
|---|---|
| 🎓 Student | Discover facilities, reserve classrooms and labs, manage personal schedules, and perform QR check-ins |
| 👨‍🏫 Faculty | Priority reservations, seminar hall bookings, laboratory sessions, and faculty-specific booking permissions |
| 📝 Department Approver | Review departmental requests, approve or reject bookings, and modify facility assignments |
| 🛡️ Administrator | Manage users, facilities, institutional policies, maintenance, and system-wide analytics |

### Demo Access

The login interface provides a **1-Click Instant Demo Login** feature for switching between all four roles during project demonstrations and evaluations.

Demo credentials must only be used in a controlled development environment. Demo login should be disabled in production.

---

# ⚡ Core Modules & Features

The platform is organized into ten interconnected development modules.

## 01. Authentication & Authorization

- Split-screen login interface with campus-inspired visuals.
- JWT-based authentication.
- Secure httpOnly cookie authentication.
- Authorization header support for API requests.
- bcrypt password hashing.
- Role-based route and permission guards.
- Instant demo login for evaluation purposes.

## 02. Intelligent Dashboard

A personalized dashboard provides users with a centralized overview of their campus booking activities.

**Key Features:**
- Personalized greeting and account information.
- Upcoming bookings and pending request statistics.
- Available resource overview.
- Club booking statistics.
- Smart Allocation Assistant for facility recommendations.
- Interactive weekly timetable.
- Upcoming reservations with QR check-in access.
- Recommended facilities with capacity information.

## 03. Smart Resource Discovery

A centralized discovery interface for locating suitable campus resources.

**Supported Categories:**
- Classrooms
- Laboratories
- Seminar Halls
- Meeting Rooms
- Sports Facilities
- Equipment
- Vehicles

**Advanced Filtering:**
- Booking date and time.
- Building and campus block.
- Capacity range.
- Required equipment and amenities.
- Facility availability.
- Category-based filtering.

**Additional Capabilities:**
- Grid and list presentation modes.
- Sorting by relevance, capacity, and name.
- Detailed resource information modal.
- Direct booking actions from resource listings.

## 04. Availability Calendar

An interactive scheduling interface that visualizes resource availability throughout the academic week.

- Weekly availability matrix.
- Academic timetable integration.
- Existing confirmed reservation visibility.
- Occupied and available time slots.
- One-click slot reservation.

The calendar helps users identify scheduling opportunities while reducing conflicts with regular academic activities.

## 05. Booking & Reservation Engine

A structured reservation system designed to maintain booking consistency and prevent resource conflicts.

**Reservation Details:**
- Requested facility.
- Booking date and time.
- Agenda and purpose.
- Expected attendance.
- Booking priority.

**Validation & Allocation:**
- Double-booking prevention.
- Overlapping reservation detection.
- HTTP 409 conflict responses.
- Academic timetable conflict verification.
- Unique booking reference generation.
- Six-digit booking verification PIN.

Example booking reference:

`LPU-2026-XXXX`

## 06. Approval & Reassignment Workflow

A dedicated approval management interface for department approvers and administrators.

**Request Review:**
- Requester identity.
- Requested facility.
- Attendance details.
- Booking agenda.
- Scheduling information.

**Approval Actions:**
- Approve reservation requests.
- Reject requests with explanatory notes.
- Modify existing booking details.
- Reassign bookings to alternative facilities.
- Allocate suitable rooms based on capacity requirements.

Approved requests receive their associated check-in credentials.

## 07. QR-Based Check-in & Automatic Room Release

A booking verification system that connects reservations with actual facility utilization.

**Check-in Capabilities:**
- High-resolution SVG QR code generation.
- Six-digit numeric PIN verification.
- Dedicated `/api/checkin/verify` endpoint.
- Booking verification.

**Automated No-Show Management:**

A scheduled serverless process checks overdue bookings and:

1. Identifies reservations that have exceeded their permitted check-in window.
2. Marks eligible bookings as `NO_SHOW`.
3. Releases the associated facility.
4. Notifies the requester.
5. Makes the resource available for future reservations.

The auto-release endpoint is:

`GET /api/cron/auto-release`

It requires an authenticated request using `CRON_SECRET` and is configured to execute every five minutes through Vercel Cron.

## 08. Administrative Analytics Dashboard

A dedicated React + Vite application powered by Recharts provides institutional resource utilization insights.

**Analytics & Visualizations:**

| Visualization | Purpose |
|---|---|
| Hourly Occupancy Heatmap | Compare weekday and weekend demand |
| Facility Allocation Chart | Analyze reservations by resource category |
| Booking Performance Chart | Compare reservations, check-ins, and no-shows |
| Department Distribution | Visualize facility allocation across departments |
| Top Facilities Ranking | Identify the five highest-demand facilities |

The analytics dashboard provides administrators with a consolidated view of booking activity and campus resource utilization.

## 09. Administration & Facility Governance

A centralized administration interface for institutional resource management.

**User Management**
- View registered users.
- Update user roles.
- Persist role changes.

**Facility Management**
- Create new facilities.
- Update maintenance availability.
- Record maintenance reasons.
- Delete decommissioned facilities.

**Department Policies**
- Maximum advance booking window.
- Weekly student booking quotas.
- Automatic room release timeouts.

**System Audit Trail**
- Record important platform activities.
- Maintain an immutable audit history.
- Provide administrative visibility into system operations.

## 10. Notifications & User Experience

A notification system that keeps users informed about important booking activities.

- Notification bell with unread counter.
- Notification dropdown.
- Dedicated alerts inbox.
- Mark-all-as-read functionality.
- Booking and approval notifications.
- Responsive desktop, tablet, and mobile layouts.
- Consistent typography and campus-inspired visual identity.

---

# 🔄 Key System Workflows

### 1. Student Booking Workflow

```mermaid
flowchart TD
    A["Student Login"] --> B["Discover Resources"]
    B --> C["Select Facility"]
    C --> D["Check Availability"]
    D --> E["Submit Booking"]
    E --> F{"Approval Required?"}
    F -->|Yes| G["Department Approval"]
    F -->|No| H["Booking Confirmation"]
    G --> I{"Decision"}
    I -->|Approved| H
    I -->|Rejected| J["Rejection Notification"]
    H --> K["QR / PIN Check-in"]
    K --> L["Facility Utilization"]
```

### 2. Approval Workflow

```mermaid
flowchart TD
    A["New Booking Request"] --> B["Approver Dashboard"]
    B --> C["Review Request"]
    C --> D{"Approval Decision"}
    D -->|Approve| E["Confirm Reservation"]
    D -->|Reject| F["Reject With Reason"]
    D -->|Modify| G["Reassign Facility"]
    E --> H["Notify Requester"]
    F --> H
    G --> H
```

### 3. Automated Room Release

```mermaid
flowchart TD
    A["Vercel Cron Trigger"] --> B["Authenticated API Request"]
    B --> C["Find Eligible Overdue Bookings"]
    C --> D["Mark NO_SHOW"]
    D --> E["Release Facility"]
    E --> F["Notify Requester"]
    F --> G["Resource Available Again"]
```

---

# 📂 Project Structure

```text
Unified-Campus-Resource-Lab-and-Facility-Booking/
│
├── packages/
│   └── shared/
│       ├── src/
│       └── package.json
│
├── apps/
│   │
│   ├── web/
│   │   ├── app/
│   │   │   └── api/
│   │   ├── components/
│   │   ├── lib/
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   └── migrations/
│   │   ├── public/
│   │   ├── .env.example
│   │   └── package.json
│   │
│   └── admin/
│       ├── src/
│       ├── public/
│       ├── .env.example
│       └── package.json
│
├── docs/
│   └── QA.md
│
├── package.json
├── package-lock.json
└── README.md
```

*Directory names are representative of the project architecture.*

---

# 🛠️ Getting Started

Follow these instructions to run the platform locally.

## Prerequisites

Make sure the following software is installed:

| Requirement | Version |
|---|---|
| Node.js | v18+ or v20+ |
| npm | Compatible with the project lockfile |
| PostgreSQL | Running local instance |
| Git | Latest stable version |

**Database Name:** `lpu_campus_booking`

## Step 1 — Clone the Repository

```bash
git clone <YOUR_REPOSITORY_URL>

cd Unified-Campus-Resource-Lab-and-Facility-Booking
```

## Step 2 — Install Dependencies

```bash
npm install
```

## Step 3 — Configure Environment Variables

Create your local environment file using the provided example:

```bash
cp apps/web/.env.example apps/web/.env
```

Configure the required database credentials, authentication secrets, and application settings.

Also configure the Admin Portal environment variables using:

`apps/admin/.env.example`

## Step 4 — Initialize the Database

Push the Prisma schema to PostgreSQL:

```bash
npm run db:push
```

Generate initial development/demo records:

```bash
npm run db:seed
```

## Step 5 — Start the Applications

Open two terminals from the repository root.

**Terminal 1 — Main Requester Portal & API**

```bash
npm run dev -w apps/web
```

Access:

http://localhost:3000

**Terminal 2 — Admin & Analytics Portal**

```bash
npm run dev -w apps/admin
```

Access:

http://localhost:5174

The Admin Portal's actual development port is determined by its Vite configuration.

---

# 🔐 Environment Configuration

Environment variables must be configured separately for the Web/API application and the Admin Portal.

Never commit `.env` files, passwords, private tokens, or production credentials to Git.

## Web Application — `apps/web/.env`

| Variable | Description |
|---|---|
| `DATABASE_URL` | Pooled PostgreSQL connection string |
| `DIRECT_URL` | Direct PostgreSQL connection for Prisma migrations |
| `JWT_SECRET` | Authentication signing secret |
| `CHECKIN_TOKEN_SECRET` | Check-in token signing secret |
| `RESOURCE_SECRET_ENCRYPTION_KEY` | Resource secret encryption key (64 hex characters) |
| `CRON_SECRET` | Scheduled task authentication secret |
| `ALLOWED_ORIGINS` | Explicitly permitted frontend origins |
| `APP_URL` | Main application URL |
| `NEXT_PUBLIC_API_URL` | Public API URL |
| `NEXT_PUBLIC_ADMIN_URL` | Admin Portal URL |
| `CROSS_SITE_COOKIES` | Cross-domain cookie configuration |
| `ENABLE_DEMO_LOGIN` | Server-side demo login configuration |
| `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` | Public demo login configuration |
| `ADMIN_EMAIL` | Initial production administrator email |
| `ADMIN_INITIAL_PASSWORD` | Initial production administrator password |
| `SMTP_HOST` | SMTP server hostname |
| `SMTP_PORT` | SMTP server port |
| `SMTP_USER` | SMTP authentication username |
| `SMTP_PASS` | SMTP authentication password |
| `EMAIL_FROM` | Sender email address |

Generate cryptographically random secrets using:

```bash
openssl rand -hex 32
```

Use separate secrets for each application purpose.

## Admin Portal — `apps/admin/.env`

| Variable | Description |
|---|---|
| `VITE_API_BASE_URL` | Full deployed API URL, including `/api` |
| `VITE_WEB_URL` | Main Requester Portal URL |
| `VITE_ENABLE_DEMO_LOGIN` | Admin demo login configuration |

**Production Security:** Set all demo login flags to `false` and configure explicit allowed origins. Never use wildcard CORS origins in production.

---

# 🗄️ Database & Prisma Setup

The platform uses PostgreSQL as its centralized relational database, with Prisma ORM managing database models, migrations, and queries.

### Local Development

```bash
npm run db:push
npm run db:seed
```

### Production Database Setup

Recommended hosted database providers:

- Neon PostgreSQL
- Prisma Postgres

Obtain both connection strings:

- `DATABASE_URL`: Pooled connection for application runtime.
- `DIRECT_URL`: Direct connection for database migrations.

### Production Migration Commands

Run from the repository root:

```bash
npx prisma generate --schema=apps/web/prisma/schema.prisma

npx prisma migrate deploy --schema=apps/web/prisma/schema.prisma

npm run db:seed:prod
```

**Important:** Production databases must use committed Prisma migrations. Never use development migration or demo-seeding commands against production.

---

# ☁️ Production Deployment — Vercel

The platform supports independent deployment of the Requester Portal and Admin Portal from the same GitHub repository.

## Application 1 — Main Web Application & API

| Configuration | Value |
|---|---|
| Root Directory | `apps/web` |
| Framework | Next.js |
| Install Command | `cd ../.. && npm ci` |
| Build Command | `npm run build` |
| Runtime | Vercel |

The build process generates the Prisma client and compiles the Next.js application.

Ensure `next.config.js` includes the shared package configuration:

```javascript
transpilePackages: ['@lpu/shared']
```

### Scheduled Auto-Release

The platform uses Vercel Cron to execute:

```text
/api/cron/auto-release
```

Schedule:

```text
*/5 * * * *
```

The endpoint must receive the configured authorization secret.

## Application 2 — Admin & Analytics Portal

| Configuration | Value |
|---|---|
| Root Directory | `apps/admin` |
| Framework | Vite |
| Install Command | `cd ../.. && npm ci` |
| Build Command | `cd ../.. && npm run build -w packages/shared && npm run build -w apps/admin` |
| Output Directory | `dist` |

### SPA Routing

The Admin Portal uses Vercel rewrite configuration to support client-side routing:

```json
{
  "rewrites": [
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

### Cross-Origin Authentication

When deploying the applications on separate domains:

1. Add both production frontend URLs to `ALLOWED_ORIGINS`.
2. Configure `CROSS_SITE_COOKIES="true"` where required.
3. Configure the correct API URL in the Admin Portal.
4. Verify cookie and Bearer token authentication.
5. Test preflight CORS requests and authenticated API access.

---

# 🛡️ Security Architecture

Security is integrated throughout the application's authentication, reservation, and administration workflows.

| Security Mechanism | Implementation |
|---|---|
| Authentication | JWT-based authentication |
| Session Protection | httpOnly cookies |
| API Authorization | Bearer token support |
| Password Protection | bcryptjs hashing |
| Access Control | Role-Based Access Control |
| Input Validation | Zod validation |
| Booking Integrity | Overlap and timetable conflict checks |
| Check-in Security | QR/PIN verification |
| Scheduled Task Security | CRON_SECRET authentication |
| Environment Security | Server-side environment configuration |
| Auditability | Immutable system audit trail |

Production deployments should use HTTPS, strong independent secrets, restricted CORS origins, and secure environment variable management.

---

# 🧪 Testing & Quality Assurance

The platform includes an organized quality assurance process covering backend functionality, security, booking concurrency, and frontend behavior.

### QA Coverage

- Backend API verification.
- Authentication and authorization checks.
- Booking validation and conflict detection.
- Concurrent reservation testing.
- Approval workflow verification.
- QR/PIN check-in verification.
- Automated room-release testing.
- Security verification.
- Playwright end-to-end testing.
- axe-core accessibility testing.

### Production Smoke Tests

After deployment, perform the following checks.

**1. API Health Check**

```http
GET https://<web-domain>/api/health
```

Expected response:

```json
{
  "status": "online",
  "database": "connected"
}
```

**2. Cron Endpoint Security**

```http
GET https://<web-domain>/api/cron/auto-release
```

Without valid authorization, the expected response is:

```http
401 Unauthorized
```

**3. End-to-End Application Verification**

- Sign in using the seeded administrator account.
- Access both the Requester and Admin Portals.
- Create a new facility.
- Submit a booking request.
- Approve or reject a reservation.
- Verify QR/PIN check-in.
- Test cancellation and room availability.
- Confirm database persistence after page reloads.

For the complete verification procedures, refer to:

📄 [`docs/QA.md`](docs/QA.md)

The QA documentation includes the R1–R10 backend, concurrency, security, Playwright, and accessibility verification procedures.

---

# 🔮 Future Scope

Potential extensions for the platform include:

- AI-powered campus resource demand forecasting.
- Advanced optimization for facility allocation.
- Predictive utilization analytics.
- Integration with institutional student information systems.
- Live occupancy monitoring.
- Automated maintenance scheduling.
- Mobile application integration.
- Advanced notification and communication integrations.

---

# 🎯 Project Vision

The Unified Campus Resource, Laboratory & Facility Booking Platform aims to transform traditional campus facility management into a centralized, intelligent, and transparent digital ecosystem.

By combining structured reservation workflows, automated validation, secure check-in mechanisms, administrative governance, and utilization analytics, the platform provides a scalable foundation for smarter university infrastructure management.

**One Campus. One Platform. Smarter Resource Management.**

---

<p align="center">

  **Built with ❤️ using Next.js, React, TypeScript, Prisma & PostgreSQL**

  *Unified Campus Resource, Laboratory & Facility Booking Platform*

</p>
