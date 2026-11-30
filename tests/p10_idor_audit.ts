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

async function runIdorSecurityAudit() {
  console.log('--- STARTING IDOR & ACCESS CONTROL SECURITY AUDIT ---');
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

  try {
    const deptA = await prisma.department.upsert({
      where: { code: 'IDOR_DEPT_A' },
      update: {},
      create: { code: 'IDOR_DEPT_A', name: 'IDOR Department A' },
    });

    const deptB = await prisma.department.upsert({
      where: { code: 'IDOR_DEPT_B' },
      update: {},
      create: { code: 'IDOR_DEPT_B', name: 'IDOR Department B' },
    });

    const studentA = await prisma.user.upsert({
      where: { email: 'idor_student_a@lpu.in' },
      update: { role: Role.STUDENT },
      create: {
        email: 'idor_student_a@lpu.in',
        name: 'Student A',
        passwordHash: 'dummy',
        role: Role.STUDENT,
        department: deptA.name,
        departmentId: deptA.id,
      },
    });

    const studentB = await prisma.user.upsert({
      where: { email: 'idor_student_b@lpu.in' },
      update: { role: Role.STUDENT },
      create: {
        email: 'idor_student_b@lpu.in',
        name: 'Student B',
        passwordHash: 'dummy',
        role: Role.STUDENT,
        department: deptB.name,
        departmentId: deptB.id,
      },
    });

    const approverA = await prisma.user.upsert({
      where: { email: 'idor_approver_a@lpu.in' },
      update: { role: Role.DEPARTMENT_APPROVER },
      create: {
        email: 'idor_approver_a@lpu.in',
        name: 'Approver Dept A',
        passwordHash: 'dummy',
        role: Role.DEPARTMENT_APPROVER,
        department: deptA.name,
        departmentId: deptA.id,
      },
    });

    const approverB = await prisma.user.upsert({
      where: { email: 'idor_approver_b@lpu.in' },
      update: { role: Role.DEPARTMENT_APPROVER },
      create: {
        email: 'idor_approver_b@lpu.in',
        name: 'Approver Dept B',
        passwordHash: 'dummy',
        role: Role.DEPARTMENT_APPROVER,
        department: deptB.name,
        departmentId: deptB.id,
      },
    });

    // Assign approverA exclusively to deptA
    await prisma.approverAssignment.upsert({
      where: { userId_departmentId: { userId: approverA.id, departmentId: deptA.id } },
      update: {},
      create: { userId: approverA.id, departmentId: deptA.id, isPrimary: true },
    });

    // Assign approverB exclusively to deptB
    await prisma.approverAssignment.upsert({
      where: { userId_departmentId: { userId: approverB.id, departmentId: deptB.id } },
      update: {},
      create: { userId: approverB.id, departmentId: deptB.id, isPrimary: true },
    });

    const resA = await prisma.resource.upsert({
      where: { code: 'IDOR_RES_A' },
      update: {},
      create: {
        code: 'IDOR_RES_A',
        name: 'Resource in Dept A',
        category: ResourceCategory.LAB,
        department: deptA.name,
        departmentId: deptA.id,
        building: 'Block A',
        requiresApproval: true,
        imageUrl: 'http://example.com/a.jpg',
      },
    });

    const studentAToken = jwt.sign({ id: studentA.id, role: studentA.role }, JWT_SECRET, { expiresIn: '1h' });
    const studentBToken = jwt.sign({ id: studentB.id, role: studentB.role }, JWT_SECRET, { expiresIn: '1h' });
    const approverAToken = jwt.sign({ id: approverA.id, role: approverA.role }, JWT_SECRET, { expiresIn: '1h' });
    const approverBToken = jwt.sign({ id: approverB.id, role: approverB.role }, JWT_SECRET, { expiresIn: '1h' });

    // Clean up any stale booking fixtures from prior runs
    await prisma.booking.deleteMany({
      where: { bookingNumber: { startsWith: 'IDOR-' } },
    });

    // Seed a booking owned by Student A in Dept A
    const now = new Date();
    const bookingA = await prisma.booking.create({
      data: {
        bookingNumber: 'IDOR-BOOKING-A',
        userId: studentA.id,
        resourceId: resA.id,
        departmentId: deptA.id,
        startTime: new Date(now.getTime() + 86400000),
        endTime: new Date(now.getTime() + 90000000),
        purpose: 'Confidential Research Project',
        status: BookingStatus.PENDING,
      },
    });

    // Seed an internal note by Approver A on Booking A
    await prisma.bookingComment.create({
      data: {
        bookingId: bookingA.id,
        authorId: approverA.id,
        body: 'CONFIDENTIAL INTERNAL NOTE: Verify student disciplinary record',
        isInternal: true,
      },
    });

    // -------------------------------------------------------------------------
    // TEST 1: Student B (IDOR) attempting to view Student A's booking details
    // -------------------------------------------------------------------------
    console.log('\n1. Testing Student IDOR: Accessing Another Student Booking Details...');
    const idorViewRes = await fetch(`${BASE_URL}/bookings/${bookingA.id}`, {
      headers: { Authorization: `Bearer ${studentBToken}` },
    });
    assert(idorViewRes.status === 403, 'Student B blocked with 403 from viewing Student A booking details');

    // -------------------------------------------------------------------------
    // TEST 2: Student B (IDOR) attempting to cancel Student A's booking
    // -------------------------------------------------------------------------
    console.log('\n2. Testing Student IDOR: Cancelling Another Student Booking...');
    const idorCancelRes = await fetch(`${BASE_URL}/bookings/${bookingA.id}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentBToken}` },
      body: JSON.stringify({ reason: 'Malicious cancellation attempt' }),
    });
    assert(idorCancelRes.status === 403, 'Student B blocked with 403 from cancelling Student A booking');

    // -------------------------------------------------------------------------
    // TEST 3: Student A attempting to read internal notes on their own booking
    // -------------------------------------------------------------------------
    console.log('\n3. Testing Information Disclosure: Requester Viewing Internal Notes...');
    const commRes = await fetch(`${BASE_URL}/bookings/${bookingA.id}/comments`, {
      headers: { Authorization: `Bearer ${studentAToken}` },
    });
    const commData = await commRes.json();
    const leakedNote = commData.comments?.some((c: any) => c.body.includes('CONFIDENTIAL INTERNAL NOTE'));
    assert(!leakedNote, 'Internal approver note is strictly omitted from requester comment response');

    // -------------------------------------------------------------------------
    // TEST 4: Approver B (Dept B) attempting to approve Dept A's booking
    // -------------------------------------------------------------------------
    console.log('\n4. Testing Approver IDOR / Cross-Department Privilege Boundary...');
    const crossDeptApproveRes = await fetch(`${BASE_URL}/approvals/${bookingA.id}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${approverBToken}` },
      body: JSON.stringify({ action: 'APPROVE' }),
    });
    assert(
      crossDeptApproveRes.status === 403,
      'Approver B blocked with 403 from deciding Dept A booking request'
    );

    // -------------------------------------------------------------------------
    // TEST 5: Approver B attempting to view Dept A booking comments / history
    // -------------------------------------------------------------------------
    console.log('\n5. Testing Approver IDOR: Viewing Out-of-Scope Comments & History...');
    const crossDeptHistRes = await fetch(`${BASE_URL}/bookings/${bookingA.id}/history`, {
      headers: { Authorization: `Bearer ${approverBToken}` },
    });
    assert(
      crossDeptHistRes.status === 403,
      'Approver B blocked with 403 from reading history of out-of-scope booking'
    );

    // Clean up
    await prisma.booking.deleteMany({
      where: { bookingNumber: 'IDOR-BOOKING-A' },
    });

    console.log('\n======================================================');
    console.log(`IDOR SECURITY AUDIT RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('======================================================\n');

    server.close();
    await prisma.$disconnect();
    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Fatal error in IDOR audit:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  runIdorSecurityAudit();
}

export { runIdorSecurityAudit };
