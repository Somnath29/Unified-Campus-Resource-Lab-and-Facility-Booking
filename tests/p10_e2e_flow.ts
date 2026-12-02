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

async function runE2EFlow() {
  console.log('--- STARTING P10 FULL LIFECYCLE END-TO-END FLOW ---');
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
    // 1. Setup Department, Users, and Resources
    console.log('\n1. Initializing E2E Fixtures...');
    const testDept = await prisma.department.upsert({
      where: { code: 'E2E_DEPT' },
      update: {},
      create: { code: 'E2E_DEPT', name: 'E2E Testing Department' },
    });

    const student = await prisma.user.upsert({
      where: { email: 'e2e_student@lpu.in' },
      update: {},
      create: {
        email: 'e2e_student@lpu.in',
        name: 'E2E Student Alice',
        passwordHash: 'dummy',
        role: Role.STUDENT,
        department: testDept.name,
        departmentId: testDept.id,
      },
    });

    const approver = await prisma.user.upsert({
      where: { email: 'e2e_approver@lpu.in' },
      update: { isAway: false },
      create: {
        email: 'e2e_approver@lpu.in',
        name: 'E2E Prof Approver',
        passwordHash: 'dummy',
        role: Role.DEPARTMENT_APPROVER,
        department: testDept.name,
        departmentId: testDept.id,
      },
    });

    await prisma.approverAssignment.upsert({
      where: {
        userId_departmentId: {
          userId: approver.id,
          departmentId: testDept.id,
        },
      },
      update: {},
      create: {
        userId: approver.id,
        departmentId: testDept.id,
        isPrimary: true,
      },
    });

    const testResource = await prisma.resource.upsert({
      where: { code: 'E2E_LAB_01' },
      update: {},
      create: {
        code: 'E2E_LAB_01',
        name: 'E2E Software Engineering Lab',
        category: ResourceCategory.LAB,
        department: testDept.name,
        departmentId: testDept.id,
        building: 'Block 32',
        requiresApproval: true,
        imageUrl: 'http://example.com/e2e.jpg',
      },
    });

    const studentToken = jwt.sign({ id: student.id, role: student.role }, JWT_SECRET, { expiresIn: '1h' });
    const approverToken = jwt.sign({ id: approver.id, role: approver.role }, JWT_SECRET, { expiresIn: '1h' });

    // Clean up old E2E bookings by resource or student
    await prisma.booking.deleteMany({
      where: {
        OR: [
          { resourceId: testResource.id },
          { userId: student.id },
          { bookingNumber: { startsWith: 'E2E-' } },
        ],
      },
    });

    // -------------------------------------------------------------------------
    // FLOW 1: REQUEST -> IN-SCOPE QUEUE -> REQUEST INFO -> REPLY -> APPROVE -> CHECK-IN
    // -------------------------------------------------------------------------
    console.log('\n2. Executing Flow 1 (Booking Request Lifecycle)...');

    const now = new Date();
    // Set start time 5 minutes from now so check-in window (-30 mins to +15 mins) is immediately active upon approval
    const startTime = new Date(now.getTime() + 5 * 60000);
    const endTime = new Date(startTime.getTime() + 7200000);

    // Step A: Student requests booking
    const createRes = await fetch(`${BASE_URL}/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        resourceId: testResource.id,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        purpose: 'E2E Capstone Project Development',
        activityType: 'PROJECT_WORK',
        expectedAttendance: 5,
        priority: 'NORMAL',
      }),
    });
    const createData = await createRes.json();
    assert(createRes.status === 201, 'Student successfully created booking request');
    const bookingId = createData.booking.id;

    // Step B: Approver views queue and verifies booking is in scope
    const queueRes = await fetch(`${BASE_URL}/approvals?status=PENDING`, {
      headers: { Authorization: `Bearer ${approverToken}` },
    });
    const queueData = await queueRes.json();
    const inQueue = queueData.requests?.some((r: any) => r.id === bookingId);
    assert(inQueue, 'Approver sees the pending booking in their scoped queue');

    // Step C: Approver requests information (REQUEST_INFO)
    const reqInfoRes = await fetch(`${BASE_URL}/approvals/${bookingId}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${approverToken}` },
      body: JSON.stringify({
        action: 'REQUEST_INFO',
        question: 'Please specify the exact hardware equipment needed.',
      }),
    });
    assert(reqInfoRes.status === 200, 'Approver successfully requested information');

    // Verify booking status is NEEDS_INFO
    const bookingAfterInfo = await prisma.booking.findUnique({ where: { id: bookingId } });
    assert(bookingAfterInfo?.status === BookingStatus.NEEDS_INFO, 'Booking transitioned to NEEDS_INFO');

    // Step D: Student replies to information request
    const replyRes = await fetch(`${BASE_URL}/bookings/${bookingId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        body: 'We will be using standard workstations and FPGA boards.',
      }),
    });
    const replyData = await replyRes.json();
    assert(replyRes.status === 201, 'Student successfully replied to question');
    assert(replyData.statusChangedToPending === true, 'Reply automatically returned booking to PENDING');

    // Step E: Approver approves the request
    const approveRes = await fetch(`${BASE_URL}/approvals/${bookingId}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${approverToken}` },
      body: JSON.stringify({
        action: 'APPROVE',
        notes: 'Hardware usage approved for capstone.',
      }),
    });
    const approveData = await approveRes.json();
    assert(approveRes.status === 200, 'Approver successfully approved the request');
    assert(approveData.booking.status === 'CONFIRMED', 'Booking transitioned to CONFIRMED');
    const checkInToken = approveData.booking.checkInToken;
    assert(!!checkInToken, 'Check-in token generated for confirmed booking');

    // Step F: Student checks in using checkInToken
    const checkInRes = await fetch(`${BASE_URL}/checkin/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ token: checkInToken }),
    });
    const checkInData = await checkInRes.json();
    assert(checkInRes.status === 200, 'Student check-in verified successfully');
    assert(checkInData.booking.status === 'CHECKED_IN', 'Booking status is now CHECKED_IN');

    // -------------------------------------------------------------------------
    // FLOW 2: SECOND BOOKING NO-SHOW AUTO-RELEASE PATH & ANALYTICS REFLECTION
    // -------------------------------------------------------------------------
    console.log('\n3. Executing Flow 2 (No-Show Auto-Release Path & Analytics)...');

    // Create a confirmed booking with an expired releaseDeadline in the past (non-overlapping)
    const pastTime = new Date(now.getTime() - 4 * 3600000);
    const pastEndTime = new Date(pastTime.getTime() + 2 * 3600000);
    const pastReleaseDeadline = new Date(pastTime.getTime() + 15 * 60000); // expired hours ago

    const noShowBooking = await prisma.booking.create({
      data: {
        bookingNumber: 'E2E-NOSHOW-002',
        userId: student.id,
        resourceId: testResource.id,
        departmentId: testDept.id,
        startTime: pastTime,
        endTime: pastEndTime,
        purpose: 'Unattended Session To Be Released',
        status: BookingStatus.CONFIRMED,
        releaseDeadline: pastReleaseDeadline,
        checkedInAt: null,
      },
    });

    // Trigger auto-release scan endpoint
    const scanRes = await fetch(`${BASE_URL}/checkin/auto-release-scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    assert(scanRes.status === 200, 'Auto-release scan triggered successfully');

    // Verify booking was released as NO_SHOW
    const freshNoShow = await prisma.booking.findUnique({ where: { id: noShowBooking.id } });
    assert(freshNoShow?.status === BookingStatus.NO_SHOW, 'Expired reservation auto-released to NO_SHOW');

    // Step G: Verify Analytics / Insights reflect both checked-in and no-show
    const insightsRes = await fetch(`${BASE_URL}/approvals/insights`, {
      headers: { Authorization: `Bearer ${approverToken}` },
    });
    const insightsData = await insightsRes.json();
    if (insightsRes.status !== 200) {
      console.error('Insights failed with status:', insightsRes.status, 'body:', insightsData);
    }
    assert(insightsRes.status === 200, 'Approver successfully retrieved department insights');
    assert(insightsData?.summary?.totalNoShows >= 1, 'Department insights reflect the no-show booking');
    assert(
      insightsData.resourceUtilisation.some((r: any) => r.resourceCode === 'E2E_LAB_01'),
      'Department insights contain utilisation metrics for E2E Software Engineering Lab'
    );

    // Clean up
    await prisma.booking.deleteMany({
      where: { bookingNumber: { startsWith: 'E2E-' } },
    });
    if (bookingId) {
      await prisma.booking.deleteMany({ where: { id: bookingId } });
    }

    console.log('\n======================================================');
    console.log(`E2E FLOW RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('======================================================\n');

    server.close();
    await prisma.$disconnect();
    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Fatal error in E2E flow test:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  runE2EFlow();
}

export { runE2EFlow };
