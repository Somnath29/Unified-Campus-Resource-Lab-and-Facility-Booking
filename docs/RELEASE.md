# Production Release Runbook & Verification Checklist (P10)

**Project:** Lovely Professional University — Unified Campus Resource, Lab & Facility Booking Platform  
**Branch:** `feature/approver`  
**Evaluation Target:** Final Approver and Cross-Role Verification (P10)  
**Date:** November 2026

---

## 1. Release Pre-requisites & Environment Sanity

Before promoting the release to staging or production, confirm the following prerequisites:

- [ ] **Node.js Runtime:** Node.js `>= 20.12.0` and npm `>= 10.0.0`
- [ ] **Database Engine:** PostgreSQL `>= 15` with `btree_gist` extension enabled for exclusion constraints.
- [ ] **Environment Configurations:**
  - `apps/backend/.env`:
    - `DATABASE_URL`: Connection string with `schema=public`
    - `JWT_SECRET`: High-entropy production cryptographic secret (minimum 32 characters)
    - `AUTO_RELEASE_CHECK_INTERVAL_MS=30000` (auto-release background scanner interval)
    - `SLA_CHECK_INTERVAL_MS=30000` (SLA monitor interval)
    - `FRONTEND_WEB_URL` & `FRONTEND_ADMIN_URL`
  - `apps/web/.env.local`:
    - `NEXT_PUBLIC_API_URL=http://localhost:5001/api` (or domain route)

---

## 2. Test Execution & Verification Suite

All tests must be executed and confirmed passing prior to staging deployment.

### A. Phase Verification Tests (P5–P10)

```bash
# Set environment variables for test execution
export DATABASE_URL="postgresql://postgres:2310@localhost:5432/lpu_campus_booking?schema=public"

# P6: Priority & Controlled Pre-emption Verification
npx tsx --env-file=apps/backend/.env tests/p6_verification.ts

# P7: Delegation & SLA Escalation Verification
npx tsx --env-file=apps/backend/.env tests/p7_verification.ts

# P8: Comments & Decision History Verification
npx tsx --env-file=apps/backend/.env tests/p8_verification.ts

# P9: Department Utilisation Insights Verification
npx tsx --env-file=apps/backend/.env tests/p9_verification.ts

# P10: Table-Driven RBAC Permission Matrix
npx tsx --env-file=apps/backend/.env tests/p10_rbac_matrix.ts

# P10: Concurrency & Race Condition Suite
npx tsx --env-file=apps/backend/.env tests/p10_concurrency.ts

# P10: Full Lifecycle E2E Flow (Booking -> In-Scope -> Request Info -> Reply -> Approve -> Check-In & No-Show Auto-Release)
npx tsx --env-file=apps/backend/.env tests/p10_e2e_flow.ts

# P10: IDOR & Privilege Boundary Audit
npx tsx --env-file=apps/backend/.env tests/p10_idor_audit.ts

# P10: 200 Concurrent Users Load Test Benchmark
npx tsx --env-file=apps/backend/.env tests/p10_load_test.ts
```

### B. Workspace Build Verification

```bash
# Build all workspaces (@lpu/shared, @lpu/backend, @lpu/web, @lpu/admin)
npm run build --workspaces
```

---

## 3. Deployment Checklist

- [ ] **Step 1: Database Migration**
  Ensure all Prisma migrations are applied in forward-only sequence:
  ```bash
  npx prisma migrate deploy --schema=apps/backend/prisma/schema.prisma
  ```
  *Note:* Do not run `prisma db push` or `prisma db pull` in production environments.
- [ ] **Step 2: Service Daemons Verification**
  Verify that background schedulers start on backend boot:
  - Auto-release scanner (`startAutoReleaseScheduler`)
  - SLA Escalation monitor (`startSlaEscalationScheduler`)
- [ ] **Step 3: Reverse Proxy & CORS Policy**
  Verify CORS whitelist allows both Next.js frontend (`:3000`) and Vite admin dashboard (`:5173` / `:5174`).
- [ ] **Step 4: Seed Validation (Staging/Evaluation Only)**
  ```bash
  npm run db:seed
  ```
  Validate demo accounts:
  - Student: `ketan.12204598@lpu.in` (`Lpu@12345`)
  - Faculty: `arvind.cse@lpu.in` (`Lpu@12345`)
  - Approver: `approver.sece@lpu.in` (`Lpu@12345`)
  - Administrator: `admin.estate@lpu.in` (`Lpu@12345`)

---

## 4. Security Checks & Vulnerability Summary

### A. IDOR Review
- **Booking Access:** Students can only retrieve, view comments on, and cancel their own bookings (`403 Forbidden` on foreign IDs).
- **Approver Boundaries:** Approvers are scoped to assigned departments and active delegations (`getAuthorizedDepartmentIds`). Out-of-scope decisions or comment inspections return `403 Forbidden`.
- **Confidential Notes:** `isInternal: true` notes are filtered at the database level and never exposed to student requesters.

### B. Dependency Audit (`npm audit`)
Running `npm audit` identifies 7 advisories in third-party dev/framework dependencies:
- `next <= 16.3.0-preview.10`: Server actions DoS & cache-poisoning advisories (addressed by keeping server actions minimal and deploying behind edge CDN).
- `postcss <= 8.5.22`: CSS source mapping traversal (dev build dependency).
- `react-router 6.0.0 - 7.17.0`: Vite admin client routing open-redirect advisory.
- `esbuild <= 0.24.2`: Local dev-server advisory.
- `zod < 4.6.6`: Collection memory exhaustion advisory.

*Remediation recommendation:* Upgrade Next.js to `14.2.35+` and React Router to `v7` in the next scheduled dependency cycle. Do not run `npm audit fix --force` directly as it introduces breaking API changes.

### C. OWASP ZAP Dynamic Scan
No external staging URL was configured in `.env` (`FRONTEND_WEB_URL` is set to `http://localhost:3000`). To execute a full OWASP ZAP baseline scan once deployed to staging:

```bash
# Docker ZAP Baseline Scan Command
docker run -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
  -t https://<STAGING_HOST> \
  -g gen.conf \
  -r zap_report.html
```

---

## 5. Rollback Considerations

If a critical failure occurs during deployment:

1. **Application Code Rollback:**
   Revert deployment artifact or Docker container to previous release tag (e.g., `git checkout 78058a3` or prior stable commit).
2. **Database Rollback:**
   Database schema additions in P7–P9 (`isAway`, `awayMessage`, `slaEscalated`, `slaEscalatedAt`) are non-destructive and backward compatible with earlier builds. No table or column drops are required for rollback.
3. **Cache Invalidation:**
   In-memory insights caches and auto-release timers will reset upon service restart.
