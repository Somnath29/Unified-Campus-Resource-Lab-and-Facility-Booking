import test from 'node:test';
import assert from 'node:assert/strict';
import { BookingStatus, Role, ResourceCategory } from '@prisma/client';
import { evaluateBookingPolicy } from '../src/services/policyService';

function makeMockPrisma() {
  return {
    departmentPolicy: {
      findUnique: async () => ({
        maxAdvanceDays: 14,
        maxBookingHoursPerWeek: 20,
        autoApproveStudentHours: 2,
        autoReleaseMinutes: 15,
        blackoutPeriods: null,
      }),
    },
    booking: {
      findMany: async () => [],
      count: async () => 0,
    },
  } as any;
}

const studentUser = {
  id: 'stu-1',
  email: 'student@lpu.in',
  role: Role.STUDENT,
  name: 'Test Student',
  department: 'School of Computer Science & Engineering',
} as any;

const facultyUser = {
  id: 'fac-1',
  email: 'faculty@lpu.in',
  role: Role.FACULTY,
  name: 'Test Faculty',
  department: 'School of Computer Science & Engineering',
} as any;

const startTime = new Date(Date.now() + 2 * 86400000);
const endTime = new Date(startTime.getTime() + 60 * 60 * 1000);

function makeResource(category: ResourceCategory, requiresApproval: boolean) {
  return {
    id: `res-${category}`,
    name: `Test ${category}`,
    category,
    department: 'School of Computer Science & Engineering',
    requiresApproval,
  } as any;
}

test('Student + SPORTS (requiresApproval=false) allows direct CONFIRMED booking', async () => {
  const decision = await evaluateBookingPolicy({
    user: studentUser,
    resource: makeResource(ResourceCategory.SPORTS, false),
    startTime,
    endTime,
    prisma: makeMockPrisma(),
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.requiresApproval, false);
  assert.equal(decision.initialStatus, BookingStatus.CONFIRMED);
});

test('Student + CLASSROOM requires approval (PENDING) even when resource.requiresApproval=false', async () => {
  const decision = await evaluateBookingPolicy({
    user: studentUser,
    resource: makeResource(ResourceCategory.CLASSROOM, false),
    startTime,
    endTime,
    prisma: makeMockPrisma(),
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.requiresApproval, true);
  assert.equal(decision.initialStatus, BookingStatus.PENDING);
});

test('Student + LAB requires approval (PENDING) even when resource.requiresApproval=false', async () => {
  const decision = await evaluateBookingPolicy({
    user: studentUser,
    resource: makeResource(ResourceCategory.LAB, false),
    startTime,
    endTime,
    prisma: makeMockPrisma(),
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.requiresApproval, true);
  assert.equal(decision.initialStatus, BookingStatus.PENDING);
});

test('Student + SEMINAR_HALL (Auditorium) requires approval (PENDING) even when resource.requiresApproval=false', async () => {
  const decision = await evaluateBookingPolicy({
    user: studentUser,
    resource: makeResource(ResourceCategory.SEMINAR_HALL, false),
    startTime,
    endTime,
    prisma: makeMockPrisma(),
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.requiresApproval, true);
  assert.equal(decision.initialStatus, BookingStatus.PENDING);
});

test('Student + MEETING_ROOM requires approval (PENDING)', async () => {
  const decision = await evaluateBookingPolicy({
    user: studentUser,
    resource: makeResource(ResourceCategory.MEETING_ROOM, false),
    startTime,
    endTime,
    prisma: makeMockPrisma(),
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.requiresApproval, true);
  assert.equal(decision.initialStatus, BookingStatus.PENDING);
});

test('Student + EQUIPMENT follows configured resource policy', async () => {
  const direct = await evaluateBookingPolicy({
    user: studentUser,
    resource: makeResource(ResourceCategory.EQUIPMENT, false),
    startTime,
    endTime,
    prisma: makeMockPrisma(),
  });
  assert.equal(direct.requiresApproval, false);
  assert.equal(direct.initialStatus, BookingStatus.CONFIRMED);

  const restricted = await evaluateBookingPolicy({
    user: studentUser,
    resource: makeResource(ResourceCategory.EQUIPMENT, true),
    startTime,
    endTime,
    prisma: makeMockPrisma(),
  });
  assert.equal(restricted.requiresApproval, true);
  assert.equal(restricted.initialStatus, BookingStatus.PENDING);
});

test('Faculty + CLASSROOM preserves existing direct-booking policy', async () => {
  const decision = await evaluateBookingPolicy({
    user: facultyUser,
    resource: makeResource(ResourceCategory.CLASSROOM, false),
    startTime,
    endTime,
    prisma: makeMockPrisma(),
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.requiresApproval, false);
  assert.equal(decision.initialStatus, BookingStatus.CONFIRMED);
});

test('Faculty + LAB preserves existing resource requiresApproval=true policy', async () => {
  const decision = await evaluateBookingPolicy({
    user: facultyUser,
    resource: makeResource(ResourceCategory.LAB, true),
    startTime,
    endTime,
    prisma: makeMockPrisma(),
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.requiresApproval, true);
  assert.equal(decision.initialStatus, BookingStatus.PENDING);
});
