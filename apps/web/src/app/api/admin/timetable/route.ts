import { prisma } from '@/lib/prisma';
import { ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(async (request: Request) => {
  await requireRole(request, Role.ADMINISTRATOR);
  const { searchParams } = new URL(request.url);

  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get('pageSize') || '50', 10) || 50));
  const resourceId = searchParams.get('resourceId');
  const dayOfWeek = searchParams.get('dayOfWeek');
  const semester = searchParams.get('semester');

  const where: any = {};
  if (resourceId) where.resourceId = resourceId;
  if (dayOfWeek !== null && dayOfWeek !== '') where.dayOfWeek = parseInt(dayOfWeek, 10);
  if (semester) where.semester = semester;

  const [total, entries] = await Promise.all([
    prisma.timetableEntry.count({ where }),
    prisma.timetableEntry.findMany({
      where,
      include: {
        resource: { select: { id: true, name: true, code: true, building: true } },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return ok({
    data: entries,
    entries,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  });
});
