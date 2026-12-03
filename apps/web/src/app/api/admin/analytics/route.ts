import { prisma } from '@/lib/prisma';
import { ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { BookingStatus, Role } from '@prisma/client';
import {
  getAdminIdleResources,
  getAdminNoShowRate,
  getAdminQuotaUsage,
  getAdminUtilisation,
  parseAnalyticsFilters,
} from '@/services/adminAnalytics.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(async (request: Request) => {
  await requireRole(request, Role.ADMINISTRATOR);
  const filters = parseAnalyticsFilters(request.url);

  const [
    util,
    noShowStats,
    idleResources,
    quotaRows,
    totalBookings,
    pendingApprovals,
    confirmedBookings,
    totalUsers,
    totalResources,
  ] = await Promise.all([
    getAdminUtilisation(filters),
    getAdminNoShowRate(filters),
    getAdminIdleResources(filters),
    getAdminQuotaUsage(filters),
    prisma.booking.count(),
    prisma.booking.count({ where: { status: BookingStatus.PENDING } }),
    prisma.booking.count({
      where: {
        status: { in: [BookingStatus.CONFIRMED, BookingStatus.CHECKED_IN, BookingStatus.COMPLETED] },
      },
    }),
    prisma.user.count(),
    prisma.resource.count({ where: { deletedAt: null } }),
  ]);

  const quotaUsage: Record<string, number> = {};
  for (const row of quotaRows) {
    quotaUsage[row.role.toLowerCase()] = row.totalHours;
  }

  return ok({
    utilisation: {
      booked: util.bookedHours,
      available: util.availableHours,
      utilisation: util.utilisation,
    },
    noShowRate: noShowStats,
    idleResourcesCount: idleResources.length,
    idleResources,
    quotaUsage,
    totalBookings,
    pendingApprovals,
    confirmedBookings,
    noShowCount: noShowStats.noShows,
    totalUsers,
    totalResources,
  });
});
