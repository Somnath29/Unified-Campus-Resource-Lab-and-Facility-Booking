/**
 * Automated Test Suite for Admin Tier A (Analytics) & Tier B (Operations) APIs
 * Run with: npx tsx --tsconfig apps/web/tsconfig.json apps/web/test/admin-api-tier-ab.test.ts
 */

import bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/prisma';
import { signToken } from '../src/lib/auth';
import { Role } from '@prisma/client';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (cond) {
    console.log(`  ✓ PASSED: ${msg}`);
    passed++;
  } else {
    console.error(`  ❌ FAILED: ${msg}`);
    failed++;
    throw new Error(`Assertion failed: ${msg}`);
  }
}

async function apiFetch(path: string, init: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, { ...init, headers });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body, text };
}

async function main() {
  console.log('\n======================================================');
  console.log('🚀 INITIALIZING ADMIN TIER A & TIER B API TEST SUITE');
  console.log('======================================================\n');

  const adminUser = await prisma.user.findFirst({ where: { role: Role.ADMINISTRATOR } });
  const studentUser = await prisma.user.findFirst({ where: { role: Role.STUDENT } });
  const resource = await prisma.resource.findFirst({ where: { deletedAt: null } });

  assert(Boolean(adminUser), 'Found seeded ADMINISTRATOR user');
  assert(Boolean(studentUser), 'Found seeded STUDENT user');
  assert(Boolean(resource), 'Found active Resource');

  const adminToken = signToken({
    id: adminUser!.id,
    email: adminUser!.email,
    role: adminUser!.role,
    tv: adminUser!.tokenVersion,
  });
  const studentToken = signToken({
    id: studentUser!.id,
    email: studentUser!.email,
    role: studentUser!.role,
    tv: studentUser!.tokenVersion,
  });

  // --- SUITE 1: AUTHORIZATION (401 & 403) ---
  console.log('--- SUITE 1: AUTHORIZATION ---');
  for (const ep of [
    '/api/admin/analytics/utilisation',
    '/api/admin/analytics/no-show-rate',
    '/api/admin/analytics/peak-hours',
    '/api/admin/analytics/idle-resources',
    '/api/admin/analytics/top-resources',
    '/api/admin/analytics/bottom-resources',
    '/api/admin/analytics/quota-usage',
    '/api/admin/blackout-periods',
  ]) {
    const unauth = await apiFetch(ep);
    assert(unauth.status === 401, `Unauthenticated GET ${ep} returns 401`);
    const forbidden = await apiFetch(ep, {}, studentToken);
    assert(forbidden.status === 403, `Student GET ${ep} returns 403 (got ${forbidden.status}: ${forbidden.text})`);
  }

  // --- SUITE 2: TIER A ANALYTICS ENDPOINTS ---
  console.log('\n--- SUITE 2: TIER A ANALYTICS ---');
  const utilRes = await apiFetch('/api/admin/analytics/utilisation', {}, adminToken);
  assert(utilRes.status === 200 && typeof utilRes.body.utilisation === 'number', 'GET /api/admin/analytics/utilisation returns valid shape');

  const noShowRes = await apiFetch('/api/admin/analytics/no-show-rate', {}, adminToken);
  assert(noShowRes.status === 200 && typeof noShowRes.body.rate === 'number', 'GET /api/admin/analytics/no-show-rate returns valid shape');

  const peakRes = await apiFetch('/api/admin/analytics/peak-hours', {}, adminToken);
  assert(peakRes.status === 200 && Array.isArray(peakRes.body), 'GET /api/admin/analytics/peak-hours returns array');

  const idleRes = await apiFetch('/api/admin/analytics/idle-resources', {}, adminToken);
  assert(idleRes.status === 200 && Array.isArray(idleRes.body), 'GET /api/admin/analytics/idle-resources returns array');

  const topRes = await apiFetch('/api/admin/analytics/top-resources', {}, adminToken);
  assert(topRes.status === 200 && Array.isArray(topRes.body), 'GET /api/admin/analytics/top-resources returns array');

  const bottomRes = await apiFetch('/api/admin/analytics/bottom-resources', {}, adminToken);
  assert(bottomRes.status === 200 && Array.isArray(bottomRes.body), 'GET /api/admin/analytics/bottom-resources returns array');

  const quotaRes = await apiFetch('/api/admin/analytics/quota-usage', {}, adminToken);
  assert(quotaRes.status === 200 && Array.isArray(quotaRes.body), 'GET /api/admin/analytics/quota-usage returns array');

  // --- SUITE 3: PASSWORD RESET SECURITY ---
  console.log('\n--- SUITE 3: PASSWORD RESET SECURITY ---');
  const missingUserReset = await apiFetch(
    '/api/admin/users/00000000-0000-0000-0000-000000000000/reset-password',
    { method: 'POST' },
    adminToken
  );
  assert(missingUserReset.status === 404, 'Reset password for missing user returns 404');

  const tempTestUser = await prisma.user.create({
    data: {
      email: `reset.test.${Date.now()}@lpu.in`,
      passwordHash: await bcrypt.hash('OldPassword123!', 10),
      name: 'Reset Test User',
      role: Role.STUDENT,
      department: 'Computer Science & Engineering',
    },
  });
  const resetRes = await apiFetch(
    `/api/admin/users/${tempTestUser.id}/reset-password`,
    { method: 'POST' },
    adminToken
  );
  assert(resetRes.status === 200, 'Reset password for valid user returns 200');
  assert(!resetRes.text.includes('passwordHash') && !resetRes.body?.password && !resetRes.body?.tempPassword, 'Reset password response never exposes password or hash');
  const updatedUser = await prisma.user.findUnique({ where: { id: tempTestUser.id } });
  assert(updatedUser!.tokenVersion === tempTestUser.tokenVersion + 1, 'Reset password increments tokenVersion');
  await prisma.user.delete({ where: { id: tempTestUser.id } });

  // --- SUITE 4: MAINTENANCE WINDOWS ---
  console.log('\n--- SUITE 4: MAINTENANCE WINDOWS ---');
  const badMaint = await apiFetch(
    `/api/admin/resources/${resource!.id}/maintenance`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startTime: '2026-12-20T12:00:00.000Z',
        endTime: '2026-12-20T10:00:00.000Z',
        reason: 'Invalid window',
      }),
    },
    adminToken
  );
  assert(badMaint.status === 400, 'Maintenance with endTime <= startTime rejected with 400');

  const okMaint = await apiFetch(
    `/api/admin/resources/${resource!.id}/maintenance`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startTime: '2026-12-25T08:00:00.000Z',
        endTime: '2026-12-25T12:00:00.000Z',
        reason: 'Electrical inspection',
      }),
    },
    adminToken
  );
  assert(okMaint.status === 201 && Boolean(okMaint.body.maintenance?.id), 'Valid maintenance window created (201)');

  const delMaint = await apiFetch(
    `/api/admin/maintenance/${okMaint.body.maintenance.id}`,
    { method: 'DELETE' },
    adminToken
  );
  assert(delMaint.status === 200, 'Delete maintenance window returns 200');

  const missingMaintDel = await apiFetch(
    '/api/admin/maintenance/00000000-0000-0000-0000-000000000000',
    { method: 'DELETE' },
    adminToken
  );
  assert(missingMaintDel.status === 404, 'Delete missing maintenance window returns 404');

  // --- SUITE 5: BLACKOUT PERIODS ---
  console.log('\n--- SUITE 5: BLACKOUT PERIODS ---');
  const badBlackout = await apiFetch(
    '/api/admin/blackout-periods',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bad Blackout',
        startDate: '2026-12-30T00:00:00.000Z',
        endDate: '2026-12-28T00:00:00.000Z',
      }),
    },
    adminToken
  );
  assert(badBlackout.status === 400, 'Blackout with endDate <= startDate rejected with 400');

  const okBlackout = await apiFetch(
    '/api/admin/blackout-periods',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Winter Break Test',
        startDate: '2026-12-28T00:00:00.000Z',
        endDate: '2026-12-31T23:59:59.000Z',
        reason: 'Campus closed',
      }),
    },
    adminToken
  );
  assert(okBlackout.status === 201 && Boolean(okBlackout.body.blackout?.id), 'Valid blackout period created (201)');

  const listBlackouts = await apiFetch('/api/admin/blackout-periods', {}, adminToken);
  assert(
    listBlackouts.status === 200 &&
      listBlackouts.body.data.some((b: any) => b.id === okBlackout.body.blackout.id),
    'GET /api/admin/blackout-periods includes created blackout'
  );

  const delBlackout = await apiFetch(
    `/api/admin/blackout-periods/${okBlackout.body.blackout.id}`,
    { method: 'DELETE' },
    adminToken
  );
  assert(delBlackout.status === 200, 'Delete blackout period returns 200');

  // --- SUITE 6: POLICY RESET ---
  console.log('\n--- SUITE 6: POLICY RESET ---');
  const missingPolicy = await apiFetch(
    '/api/admin/policies/00000000-0000-0000-0000-000000000000/reset',
    { method: 'POST' },
    adminToken
  );
  assert(missingPolicy.status === 404, 'Reset missing policy returns 404');

  const tempPolicy = await prisma.departmentPolicy.create({
    data: {
      department: `Test Dept ${Date.now()}`,
      maxAdvanceDays: 3,
      maxBookingHoursPerWeek: 5,
    },
  });
  const resetPolicyRes = await apiFetch(
    `/api/admin/policies/${tempPolicy.id}/reset`,
    { method: 'POST' },
    adminToken
  );
  assert(
    resetPolicyRes.status === 200 &&
      resetPolicyRes.body.policy.maxAdvanceDays === 14 &&
      resetPolicyRes.body.policy.maxBookingHoursPerWeek === 20,
    'Reset policy restores defaults (14 days, 20 hrs/wk)'
  );
  await prisma.departmentPolicy.delete({ where: { id: tempPolicy.id } });

  // --- SUITE 7: TIMETABLE IMPORT VALIDATION & TRANSACTION ---
  console.log('\n--- SUITE 7: TIMETABLE IMPORT ---');
  const testSemester = `TestSem_${Date.now()}`;
  const csvContent = [
    'roomCode,courseCode,courseName,instructorName,dayOfWeek,startTime,endTime,department,semester,section',
    `${resource!.code},CSE999,Audit Test Course,Dr. Test,1,09:00,10:00,CSE,${testSemester},A`,
    `UNKNOWN-ROOM,CSE998,Bad Course,Dr. Bad,1,09:00,10:00,CSE,${testSemester},A`,
  ].join('\n');

  const previewForm = new FormData();
  previewForm.append('file', new Blob([csvContent], { type: 'text/csv' }), 'timetable.csv');
  const previewRes = await apiFetch(
    '/api/admin/timetable/import?confirm=false',
    { method: 'POST', body: previewForm },
    adminToken
  );
  assert(
    previewRes.status === 200 &&
      previewRes.body.summary?.valid === 1 &&
      previewRes.body.summary?.invalid === 1 &&
      previewRes.body.errors?.length === 1,
    'Timetable import preview validates valid and invalid rows'
  );

  const confirmForm = new FormData();
  confirmForm.append('file', new Blob([csvContent], { type: 'text/csv' }), 'timetable.csv');
  confirmForm.append('confirm', 'true');
  confirmForm.append('replaceSemester', testSemester);
  const confirmRes = await apiFetch(
    '/api/admin/timetable/import?confirm=true',
    { method: 'POST', body: confirmForm },
    adminToken
  );
  assert(confirmRes.status === 200 && confirmRes.body.createdCount === 1, 'Timetable import confirm persists valid rows');

  const importedCount = await prisma.timetableEntry.count({ where: { semester: testSemester } });
  assert(importedCount === 1, 'TimetableEntry persisted in database');
  await prisma.timetableEntry.deleteMany({ where: { semester: testSemester } });

  // --- SUITE 8: ADMIN FRONTEND RESPONSE-SHAPE ALIGNMENT ---
  console.log('\n--- SUITE 8: RESPONSE-SHAPE ALIGNMENT ---');
  const dashRes = await apiFetch('/api/admin/analytics', {}, adminToken);
  assert(
    dashRes.status === 200 &&
      typeof dashRes.body.utilisation?.utilisation === 'number' &&
      typeof dashRes.body.utilisation?.booked === 'number' &&
      typeof dashRes.body.utilisation?.available === 'number' &&
      typeof dashRes.body.noShowRate?.rate === 'number' &&
      Array.isArray(dashRes.body.idleResources) &&
      typeof dashRes.body.quotaUsage === 'object' &&
      typeof dashRes.body.totalResources === 'number',
    'GET /api/admin/analytics returns both Dashboard nested shapes and summary counts'
  );

  const resList = await apiFetch('/api/admin/resources?page=1&limit=10', {}, adminToken);
  assert(
    resList.status === 200 && Array.isArray(resList.body.data) && Array.isArray(resList.body.resources),
    'GET /api/admin/resources returns both data and resources arrays'
  );

  const usrList = await apiFetch('/api/admin/users?page=1&limit=10', {}, adminToken);
  assert(
    usrList.status === 200 && Array.isArray(usrList.body.data) && Array.isArray(usrList.body.users) && typeof usrList.body.total === 'number',
    'GET /api/admin/users returns data, users, and total'
  );

  const polList = await apiFetch('/api/admin/policies', {}, adminToken);
  assert(
    polList.status === 200 && Array.isArray(polList.body.data) && Array.isArray(polList.body.policies),
    'GET /api/admin/policies returns both data and policies arrays'
  );

  const ttList = await apiFetch('/api/admin/timetable?page=1&pageSize=10', {}, adminToken);
  assert(
    ttList.status === 200 && Array.isArray(ttList.body.data) && Array.isArray(ttList.body.entries),
    'GET /api/admin/timetable returns both data and entries arrays'
  );

  const logsList = await apiFetch('/api/admin/analytics/audit-logs?page=1&pageSize=10', {}, adminToken);
  assert(
    logsList.status === 200 && Array.isArray(logsList.body.data) && Array.isArray(logsList.body.logs),
    'GET /api/admin/analytics/audit-logs returns both data and logs arrays'
  );

  console.log('\n======================================================');
  console.log(`🎉 ADMIN TIER A & B TESTS COMPLETED: ${passed} passed, ${failed} failed`);
  console.log('======================================================\n');
}

main()
  .catch((err) => {
    console.error('❌ ADMIN TEST RUNNER ABORTED:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
