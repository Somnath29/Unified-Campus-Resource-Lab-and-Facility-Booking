import { prisma } from '@/lib/prisma';
import { ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { BookingStatus, Role } from '@prisma/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(async (request: Request) => {
  await requireRole(request, Role.ADMINISTRATOR);

  const [
    totalBookings,
    pendingApprovals,
    confirmedBookings,
    noShowCount,
    totalUsers,
    totalResources,
  ] = await Promise.all([
    prisma.booking.count(),
    prisma.booking.count({ where: { status: BookingStatus.PENDING } }),
    prisma.booking.count({
      where: { status: { in: [BookingStatus.CONFIRMED, BookingStatus.CHECKED_IN, BookingStatus.COMPLETED] } },
    }),
    prisma.booking.count({ where: { status: BookingStatus.NO_SHOW } }),
    prisma.user.count(),
    prisma.resource.count({ where: { deletedAt: null } }),
  ]);

  return ok({
    totalBookings,
    pendingApprovals,
    confirmedBookings,
    noShowCount,
    noShowRate: totalBookings > 0 ? Math.round((noShowCount / totalBookings) * 1000) / 10 : 0,
    totalUsers,
    totalResources,
  });
});
