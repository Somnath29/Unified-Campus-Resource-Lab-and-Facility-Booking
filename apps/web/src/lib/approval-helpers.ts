import { prisma } from '@/lib/prisma';
import { AuthenticatedUser } from '@/lib/auth';
import { BookingStatus, Role } from '@prisma/client';
import { calculatePriorityScore } from '@/services/preemption.service';

/**
 * Builds Prisma where-clause conditions to enforce department authorization scoping
 * and prevents approver self-reservations from appearing in the actionable queue.
 */
export function buildScopeFilter(authorizedDeptIds: string[] | null, approver?: AuthenticatedUser) {
  if (authorizedDeptIds === null) {
    return {}; // Admin has no department scope restriction
  }
  if (authorizedDeptIds.length === 0) {
    return { id: '__no_access__' };
  }

  const filter: any = {
    OR: [
      { departmentId: { in: authorizedDeptIds } },
      { departmentRefId: { in: authorizedDeptIds } },
      { resource: { department: { in: authorizedDeptIds } } },
    ],
  };

  if (approver && approver.role === Role.DEPARTMENT_APPROVER) {
    filter.userId = { not: approver.id };
  }

  return filter;
}

/**
 * Enriches a booking record with Requester Summary, SLA metrics, and Competing Requests.
 */
export async function enrichBooking(booking: any) {
  const now = new Date();

  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);
  const startOfWeek = new Date(now);
  const day = startOfWeek.getDay();
  const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1);
  startOfWeek.setDate(diff);
  startOfWeek.setHours(0, 0, 0, 0);

  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);
  endOfWeek.setHours(23, 59, 59, 999);

  const [recentNoShowCount, weeklyBookings] = await Promise.all([
    prisma.booking.count({
      where: {
        userId: booking.userId,
        status: BookingStatus.NO_SHOW,
        startTime: { gte: thirtyDaysAgo },
      },
    }),
    prisma.booking.findMany({
      where: {
        userId: booking.userId,
        status: { in: [BookingStatus.CONFIRMED, BookingStatus.CHECKED_IN, BookingStatus.COMPLETED] },
        startTime: { gte: startOfWeek, lte: endOfWeek },
      },
      select: { startTime: true, endTime: true },
    }),
  ]);

  const hoursUsedThisWeek = weeklyBookings.reduce((acc, b) => {
    const duration = (new Date(b.endTime).getTime() - new Date(b.startTime).getTime()) / 3600000;
    return acc + Math.max(0, duration);
  }, 0);

  let slaRemainingMs: number | null = null;
  let slaStatus: 'ON_TIME' | 'DUE_SOON' | 'OVERDUE' = 'ON_TIME';

  if (booking.slaDueAt) {
    const dueTime = new Date(booking.slaDueAt).getTime();
    slaRemainingMs = dueTime - now.getTime();
    if (slaRemainingMs < 0) {
      slaStatus = 'OVERDUE';
    } else if (slaRemainingMs <= 4 * 3600000) {
      slaStatus = 'DUE_SOON';
    } else {
      slaStatus = 'ON_TIME';
    }
  }

  const competingBookings = await prisma.booking.findMany({
    where: {
      resourceId: booking.resourceId,
      id: { not: booking.id },
      status: BookingStatus.PENDING,
      startTime: { lt: booking.endTime },
      endTime: { gt: booking.startTime },
    },
    select: { id: true, bookingNumber: true, expectedAttendance: true, priority: true },
  });

  const deptKey = booking.resource?.department || booking.departmentId;
  const [policy, deptApprovers, genericApprovers] = await Promise.all([
    deptKey ? prisma.departmentPolicy.findFirst({ where: { department: deptKey } }) : null,
    deptKey
      ? prisma.approverAssignment.findMany({
          where: {
            department: {
              OR: [{ id: deptKey }, { code: deptKey }, { name: deptKey }],
            },
            user: { isActive: true, isAway: false, role: Role.DEPARTMENT_APPROVER },
          },
          include: { user: { select: { id: true, name: true, email: true } } },
        })
      : Promise.resolve([]),
    prisma.user.findMany({
      where: {
        role: Role.DEPARTMENT_APPROVER,
        designation: 'Generic Campus Approver',
        isActive: true,
        isAway: false,
      },
      select: { id: true, name: true, email: true },
    }),
  ]);

  let routingScope: 'DEPARTMENT_SPECIFIC' | 'GENERIC_CAMPUS' | 'UNASSIGNED' = 'UNASSIGNED';
  let routingLabel = 'Unassigned (Admin Review)';
  let responsibleApprovers: { id: string; name: string; email: string }[] = [];

  if (deptApprovers.length > 0) {
    routingScope = 'DEPARTMENT_SPECIFIC';
    routingLabel = 'Department Approver';
    responsibleApprovers = deptApprovers.map((a) => a.user);
  } else if (genericApprovers.length > 0) {
    routingScope = 'GENERIC_CAMPUS';
    routingLabel = 'Generic Campus Approver';
    responsibleApprovers = genericApprovers;
  }

  const priorityScore = calculatePriorityScore({
    priority: booking.priority,
    activityType: booking.activityType,
    userRole: booking.user?.role,
    submittedAt: booking.submittedAt,
  });

  return {
    ...booking,
    priorityScore,
    routingScope,
    routingLabel,
    responsibleApprovers,
    requesterSummary: {
      role: booking.user?.role || Role.STUDENT,
      recentNoShowCount,
      hoursUsedThisWeek: Math.round(hoursUsedThisWeek * 10) / 10,
    },
    sla: {
      slaDueAt: booking.slaDueAt ? booking.slaDueAt.toISOString() : null,
      remainingMs: slaRemainingMs,
      status: slaStatus,
    },
    issues: {
      hasCompetingPending: competingBookings.length > 0,
      competingCount: competingBookings.length,
      competingBookings,
    },
    policy,
  };
}
