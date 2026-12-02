import { prisma } from '../apps/backend/src/lib/prisma';
import {
  BookingStatus,
  Role,
  ResourceCategory,
  PriorityLevel,
  ActivityType,
} from '@prisma/client';
import { processApprovalAction } from '../apps/backend/src/services/approvalService';
import { executePreemption } from '../apps/backend/src/services/preemption.service';

async function runConcurrencyTests() {
  console.log('--- STARTING P10 CONCURRENCY & RACE CONDITION TEST SUITE ---');
  let passed = 0;
  let failed = 0;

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
    const testDept = await prisma.department.upsert({
      where: { code: 'CONCURRENCY_DEPT' },
      update: {},
      create: { code: 'CONCURRENCY_DEPT', name: 'Concurrency Testing Dept' },
    });

    const approver1 = await prisma.user.upsert({
      where: { email: 'concur_approver1@lpu.in' },
      update: { role: Role.DEPARTMENT_APPROVER },
      create: {
        email: 'concur_approver1@lpu.in',
        name: 'Approver One',
        passwordHash: 'dummy',
        role: Role.DEPARTMENT_APPROVER,
        department: testDept.name,
        departmentId: testDept.id,
      },
    });

    const approver2 = await prisma.user.upsert({
      where: { email: 'concur_approver2@lpu.in' },
      update: { role: Role.DEPARTMENT_APPROVER },
      create: {
        email: 'concur_approver2@lpu.in',
        name: 'Approver Two',
        passwordHash: 'dummy',
        role: Role.DEPARTMENT_APPROVER,
        department: testDept.name,
        departmentId: testDept.id,
      },
    });

    const student1 = await prisma.user.upsert({
      where: { email: 'concur_student1@lpu.in' },
      update: { role: Role.STUDENT },
      create: {
        email: 'concur_student1@lpu.in',
        name: 'Student One',
        passwordHash: 'dummy',
        role: Role.STUDENT,
        department: testDept.name,
        departmentId: testDept.id,
      },
    });

    const student2 = await prisma.user.upsert({
      where: { email: 'concur_student2@lpu.in' },
      update: { role: Role.STUDENT },
      create: {
        email: 'concur_student2@lpu.in',
        name: 'Student Two',
        passwordHash: 'dummy',
        role: Role.STUDENT,
        department: testDept.name,
        departmentId: testDept.id,
      },
    });

    const facultyUrgent = await prisma.user.upsert({
      where: { email: 'concur_faculty@lpu.in' },
      update: { role: Role.FACULTY },
      create: {
        email: 'concur_faculty@lpu.in',
        name: 'Dr. Exam Examiner',
        passwordHash: 'dummy',
        role: Role.FACULTY,
        department: testDept.name,
        departmentId: testDept.id,
      },
    });

    // Assign approvers to testDept
    for (const app of [approver1, approver2]) {
      await prisma.approverAssignment.upsert({
        where: { userId_departmentId: { userId: app.id, departmentId: testDept.id } },
        update: {},
        create: { userId: app.id, departmentId: testDept.id, isPrimary: true },
      });
    }

    const testResource = await prisma.resource.upsert({
      where: { code: 'CONCUR_ROOM_1' },
      update: {},
      create: {
        code: 'CONCUR_ROOM_1',
        name: 'Concurrency Testing Room',
        category: ResourceCategory.LAB,
        department: testDept.name,
        departmentId: testDept.id,
        building: 'Block C',
        requiresApproval: true,
        imageUrl: 'http://example.com/c.jpg',
      },
    });

    // -------------------------------------------------------------------------
    // TEST 1: Two Approvers Deciding The Same Request Simultaneously
    // -------------------------------------------------------------------------
    console.log('\n1. Testing Two Approvers Deciding the Same Request Concurrently...');

    const now = new Date();
    const b1Start = new Date(now.getTime() + 86400000);
    const b1End = new Date(b1Start.getTime() + 7200000);

    const bookingRace = await prisma.booking.create({
      data: {
        bookingNumber: 'CONCUR-RACE-001',
        userId: student1.id,
        resourceId: testResource.id,
        departmentId: testDept.id,
        startTime: b1Start,
        endTime: b1End,
        purpose: 'Simultaneous Decision Race',
        status: BookingStatus.PENDING,
      },
    });

    // Launch Approver 1 (APPROVE) and Approver 2 (REJECT) at the exact same moment
    const [result1, result2] = await Promise.allSettled([
      processApprovalAction({
        bookingId: bookingRace.id,
        approver: approver1 as any,
        action: 'APPROVE',
        notes: 'Approver 1 accepted',
      }),
      processApprovalAction({
        bookingId: bookingRace.id,
        approver: approver2 as any,
        action: 'REJECT',
        reason: 'Approver 2 declined due to capacity issues',
      }),
    ]);

    const oneSucceeded = (result1.status === 'fulfilled' && result2.status === 'rejected') ||
                         (result2.status === 'fulfilled' && result1.status === 'rejected');
    assert(oneSucceeded, 'Exactly one approver decision succeeded and the other was safely rejected (locking safety)');

    const finalBooking = await prisma.booking.findUnique({ where: { id: bookingRace.id } });
    assert(
      finalBooking?.status === BookingStatus.CONFIRMED || finalBooking?.status === BookingStatus.REJECTED,
      `Final booking status resolved deterministically (${finalBooking?.status})`
    );

    // -------------------------------------------------------------------------
    // TEST 2: Two Competing Bookings for the Same Slot Being Approved Concurrently
    // -------------------------------------------------------------------------
    console.log('\n2. Testing Competing Bookings for the Same Slot Concurrently...');

    const compStart = new Date(now.getTime() + 2 * 86400000);
    const compEnd = new Date(compStart.getTime() + 7200000);

    const compBookingA = await prisma.booking.create({
      data: {
        bookingNumber: 'CONCUR-COMP-A',
        userId: student1.id,
        resourceId: testResource.id,
        departmentId: testDept.id,
        startTime: compStart,
        endTime: compEnd,
        purpose: 'Slot Competition A',
        status: BookingStatus.PENDING,
      },
    });

    const compBookingB = await prisma.booking.create({
      data: {
        bookingNumber: 'CONCUR-COMP-B',
        userId: student2.id,
        resourceId: testResource.id,
        departmentId: testDept.id,
        startTime: compStart,
        endTime: compEnd,
        purpose: 'Slot Competition B',
        status: BookingStatus.PENDING,
      },
    });

    // Try approving both competing bookings at the same moment
    const [appResA, appResB] = await Promise.allSettled([
      processApprovalAction({
        bookingId: compBookingA.id,
        approver: approver1 as any,
        action: 'APPROVE',
      }),
      processApprovalAction({
        bookingId: compBookingB.id,
        approver: approver2 as any,
        action: 'APPROVE',
      }),
    ]);

    const compRaceHandled = (appResA.status === 'fulfilled' && appResB.status === 'rejected') ||
                            (appResB.status === 'fulfilled' && appResA.status === 'rejected');
    assert(compRaceHandled, 'Concurrent double-approval strictly prevented; second request rejected with conflict');

    const confirmedCount = await prisma.booking.count({
      where: {
        id: { in: [compBookingA.id, compBookingB.id] },
        status: BookingStatus.CONFIRMED,
      },
    });
    assert(confirmedCount === 1, 'Only one of the competing bookings became CONFIRMED');

    // -------------------------------------------------------------------------
    // TEST 3: Pre-emption Racing Against Check-In
    // -------------------------------------------------------------------------
    console.log('\n3. Testing Pre-emption Racing Against Venue Check-In...');

    const raceSlotStart = new Date(now.getTime() + 3 * 86400000);
    const raceSlotEnd = new Date(raceSlotStart.getTime() + 7200000);

    const normalBooking = await prisma.booking.create({
      data: {
        bookingNumber: 'CONCUR-BUMP-CANDIDATE',
        userId: student1.id,
        resourceId: testResource.id,
        departmentId: testDept.id,
        startTime: raceSlotStart,
        endTime: raceSlotEnd,
        purpose: 'Student Session To Be Bumped',
        priority: PriorityLevel.NORMAL,
        activityType: ActivityType.PROJECT_WORK,
        status: BookingStatus.CONFIRMED,
        checkInToken: '887766',
      },
    });

    const urgentExamBooking = await prisma.booking.create({
      data: {
        bookingNumber: 'CONCUR-URGENT-EXAM',
        userId: facultyUrgent.id,
        resourceId: testResource.id,
        departmentId: testDept.id,
        startTime: raceSlotStart,
        endTime: raceSlotEnd,
        purpose: 'University Final Examination',
        priority: PriorityLevel.URGENT,
        activityType: ActivityType.EXAM_EVALUATION,
        status: BookingStatus.PENDING,
      },
    });

    // Simulate Check-In occurring right as pre-emption executes:
    // Case A: Once checked-in, pre-emption MUST fail immediately
    await prisma.booking.update({
      where: { id: normalBooking.id },
      data: {
        status: BookingStatus.CHECKED_IN,
        checkedInAt: new Date(),
      },
    });

    let preemptionBlocked = false;
    try {
      await executePreemption({
        urgentBookingId: urgentExamBooking.id,
        bumpedBookingId: normalBooking.id,
        approver: approver1 as any,
        reason: 'Exam evaluation needs this room immediately',
      });
    } catch (err: any) {
      preemptionBlocked = true;
      assert(err.message.includes('checked in') || err.statusCode === 400, 'Pre-emption strictly blocked on already CHECKED_IN booking');
    }
    assert(preemptionBlocked, 'Pre-emption race cleanly aborted when booking is checked in');

    // Clean up
    await prisma.booking.deleteMany({
      where: { bookingNumber: { startsWith: 'CONCUR-' } },
    });

    console.log('\n======================================================');
    console.log(`CONCURRENCY TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('======================================================\n');

    if (failed > 0) process.exit(1);
  } catch (err) {
    console.error('Fatal error in concurrency test suite:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  runConcurrencyTests().then(() => prisma.$disconnect());
}

export { runConcurrencyTests };
