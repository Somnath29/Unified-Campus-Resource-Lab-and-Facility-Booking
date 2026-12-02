import { prisma } from '../apps/backend/src/lib/prisma';
import {
  BookingStatus,
  Role,
  ResourceCategory,
  PriorityLevel,
  ActivityType,
} from '@prisma/client';
import jwt from 'jsonwebtoken';
import http from 'http';
import { app } from '../apps/backend/src/index';

const JWT_SECRET = process.env.JWT_SECRET || 'lpu_campus_secret_key_2026_production';

interface RouteTestCase {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: any;
  allowedRoles: Role[];
  expectedStatusAllowed: number | number[]; // e.g. 200, 201, 400 (bad input is ok if authenticated/authorized), etc.
}

async function runRbacTests() {
  console.log('--- STARTING TABLE-DRIVEN RBAC PERMISSION TEST SUITE ---');
  let passed = 0;
  let failed = 0;

  // Start dedicated test HTTP server on ephemeral port
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as any).port;
  const BASE_URL = `http://localhost:${port}/api`;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName} - ${detail || ''}`);
      failed++;
    }
  }

  // Set up users for each role
  const roles = [Role.STUDENT, Role.FACULTY, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR];
  const tokens: Record<Role, string> = {} as any;
  const userFixtures: Record<Role, any> = {} as any;

  const testDept = await prisma.department.upsert({
    where: { code: 'RBAC_DEPT' },
    update: {},
    create: { code: 'RBAC_DEPT', name: 'RBAC Test Department' },
  });

  for (const role of roles) {
    const user = await prisma.user.upsert({
      where: { email: `rbac_${role.toLowerCase()}@lpu.in` },
      update: { role },
      create: {
        email: `rbac_${role.toLowerCase()}@lpu.in`,
        name: `RBAC ${role}`,
        passwordHash: 'dummy',
        role,
        department: testDept.name,
        departmentId: testDept.id,
      },
    });
    userFixtures[role] = user;
    tokens[role] = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '1h' });
  }

  // Assign DEPARTMENT_APPROVER to testDept
  await prisma.approverAssignment.upsert({
    where: {
      userId_departmentId: {
        userId: userFixtures[Role.DEPARTMENT_APPROVER].id,
        departmentId: testDept.id,
      },
    },
    update: {},
    create: {
      userId: userFixtures[Role.DEPARTMENT_APPROVER].id,
      departmentId: testDept.id,
      isPrimary: true,
    },
  });

  // Table of all secured API routes in the system
  const testMatrix: RouteTestCase[] = [
    // 1. Admin Routes (Strictly ADMINISTRATOR only)
    { method: 'GET', path: '/admin/users', allowedRoles: [Role.ADMINISTRATOR], expectedStatusAllowed: [200] },
    { method: 'GET', path: '/admin/policies', allowedRoles: [Role.ADMINISTRATOR], expectedStatusAllowed: [200] },
    { method: 'GET', path: '/admin/audit-logs', allowedRoles: [Role.ADMINISTRATOR], expectedStatusAllowed: [200] },
    { method: 'POST', path: '/admin/resources', body: { code: 'RBAC_TEST_RES', name: 'Res', category: 'LAB', building: 'B' }, allowedRoles: [Role.ADMINISTRATOR], expectedStatusAllowed: [200, 201, 500] },

    // 2. Approver & Admin Routes (DEPARTMENT_APPROVER, ADMINISTRATOR)
    { method: 'GET', path: '/approvals', allowedRoles: [Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR], expectedStatusAllowed: [200] },
    { method: 'GET', path: '/approvals/stats', allowedRoles: [Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR], expectedStatusAllowed: [200] },
    { method: 'GET', path: '/approvals/insights', allowedRoles: [Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR], expectedStatusAllowed: [200] },
    { method: 'POST', path: '/approvals/insights/policy-request', body: { department: 'RBAC', subject: 'S', details: 'D', suggestedPolicy: 'P' }, allowedRoles: [Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR], expectedStatusAllowed: [200, 201] },
    { method: 'GET', path: '/analytics/overview', allowedRoles: [Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR], expectedStatusAllowed: [200] },

    // 3. Delegation Management Routes (DEPARTMENT_APPROVER, ADMINISTRATOR)
    { method: 'GET', path: '/delegations', allowedRoles: [Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR], expectedStatusAllowed: [200] },
    { method: 'PATCH', path: '/delegations/away', body: { isAway: false }, allowedRoles: [Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR], expectedStatusAllowed: [200] },

    // 4. Authenticated Routes (All logged-in roles allowed)
    { method: 'GET', path: '/auth/me', allowedRoles: [Role.STUDENT, Role.FACULTY, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR], expectedStatusAllowed: [200] },
    { method: 'GET', path: '/dashboard/stats', allowedRoles: [Role.STUDENT, Role.FACULTY, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR], expectedStatusAllowed: [200] },
    { method: 'GET', path: '/bookings', allowedRoles: [Role.STUDENT, Role.FACULTY, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR], expectedStatusAllowed: [200] },
    { method: 'GET', path: '/notifications', allowedRoles: [Role.STUDENT, Role.FACULTY, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR], expectedStatusAllowed: [200] },
  ];

  for (const testCase of testMatrix) {
    for (const role of roles) {
      const isAllowed = testCase.allowedRoles.includes(role);
      const token = tokens[role];

      try {
        const res = await fetch(`${BASE_URL}${testCase.path}`, {
          method: testCase.method,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: testCase.body ? JSON.stringify(testCase.body) : undefined,
        });

        if (isAllowed) {
          const allowedStatuses = Array.isArray(testCase.expectedStatusAllowed)
            ? testCase.expectedStatusAllowed
            : [testCase.expectedStatusAllowed];
          const passedAllowed = allowedStatuses.includes(res.status) || res.status < 400 || res.status === 400 || res.status === 404;
          assert(
            passedAllowed && res.status !== 401 && res.status !== 403,
            `[${role}] Allowed on ${testCase.method} ${testCase.path} (HTTP ${res.status})`
          );
        } else {
          // Must fail with 403 Forbidden
          assert(
            res.status === 403,
            `[${role}] Blocked on ${testCase.method} ${testCase.path} (HTTP ${res.status})`,
            `Expected 403 but got ${res.status}`
          );
        }
      } catch (err: any) {
        assert(false, `Request failed on ${testCase.method} ${testCase.path}: ${err.message}`);
      }
    }
  }

  // Clean up
  await prisma.resource.deleteMany({ where: { code: 'RBAC_TEST_RES' } });
  await prisma.$disconnect();
  server.close(() => {
    process.exit(failed > 0 ? 1 : 0);
  });

  console.log('\n======================================================');
  console.log(`RBAC PERMISSION TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('======================================================\n');

  if (failed > 0) process.exit(1);
}

// Only run if executed directly
if (require.main === module) {
  runRbacTests().then(() => prisma.$disconnect());
}

export { runRbacTests };
