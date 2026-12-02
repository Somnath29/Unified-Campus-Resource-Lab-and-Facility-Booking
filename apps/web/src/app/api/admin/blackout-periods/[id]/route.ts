import { prisma } from '@/lib/prisma';
import { fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const DELETE = withErrorHandling(
  async (request: Request, { params }: { params: { id: string } }) => {
    const admin = await requireRole(request, Role.ADMINISTRATOR);
    const { id } = params;

    const existing = await prisma.blackoutPeriod.findUnique({ where: { id } });
    if (!existing) {
      return fail(404, 'Blackout period not found.');
    }

    await prisma.$transaction([
      prisma.blackoutPeriod.delete({ where: { id } }),
      prisma.auditLog.create({
        data: {
          action: 'BLACKOUT_PERIOD_DELETED',
          userId: admin.id,
          entityType: 'BlackoutPeriod',
          entityId: id,
          details: `Removed blackout period "${existing.name}"`,
        },
      }),
    ]);

    return ok({ message: 'Blackout period removed.' });
  }
);
