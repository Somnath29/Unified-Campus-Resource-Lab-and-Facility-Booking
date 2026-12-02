import { prisma } from '@/lib/prisma';
import { ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { BookingStatus, Role } from '@prisma/client';
import { getAuthorizedDepartmentIds } from '@/services/approvalService';
import { buildScopeFilter } from '@/lib/approval-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(async (request: Request) => {
  const approver = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
  const authorizedDeptIds = await getAuthorizedDepartmentIds(approver);
  const scopeFilter = buildScopeFilter(authorizedDeptIds, approver);

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [pendingCount, overdueCount, approvedTodayCount, needsInfoCount, decidedBookings] = await Promise.all([
    prisma.booking.count({
      where: {
        ...scopeFilter,
        status: BookingStatus.PENDING,
      },
    }),
    prisma.booking.count({
      where: {
        ...scopeFilter,
        status: BookingStatus.PENDING,
        slaDueAt: { lt: now },
      },
    }),
    prisma.booking.count({
      where: {
        ...scopeFilter,
        status: { in: [BookingStatus.CONFIRMED, BookingStatus.APPROVED] },
        decidedAt: { gte: todayStart },
      },
    }),
    prisma.booking.count({
      where: {
        ...scopeFilter,
        status: BookingStatus.NEEDS_INFO,
      },
    }),
    prisma.booking.findMany({
      where: {
        ...scopeFilter,
        NOT: { decidedAt: null },
      },
      select: { submittedAt: true, decidedAt: true },
      take: 100,
    }),
  ]);

  let averageDecisionTimeMinutes = 0;
  if (decidedBookings.length > 0) {
    const totalMinutes = decidedBookings.reduce((sum, b) => {
      const diffMs = new Date(b.decidedAt!).getTime() - new Date(b.submittedAt).getTime();
      return sum + Math.max(0, diffMs / 60000);
    }, 0);
    averageDecisionTimeMinutes = Math.round(totalMinutes / decidedBookings.length);
  }

  return ok({
    pending: pendingCount,
    overdue: overdueCount,
    approvedToday: approvedTodayCount,
    averageDecisionTimeMinutes,
    needsInfoCount,
  });
});
