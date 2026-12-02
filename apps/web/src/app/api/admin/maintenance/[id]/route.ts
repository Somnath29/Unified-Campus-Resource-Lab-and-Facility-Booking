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

    const existing = await prisma.maintenanceWindow.findUnique({ where: { id } });
    if (!existing) {
      return fail(404, 'Maintenance window not found.');
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.maintenanceWindow.delete({ where: { id } });

      const remainingActive = await tx.maintenanceWindow.findFirst({
        where: {
          resourceId: existing.resourceId,
          startTime: { lte: now },
          endTime: { gte: now },
        },
      });

      if (!remainingActive) {
        await tx.resource.update({
          where: { id: existing.resourceId },
          data: {
            isUnderMaintenance: false,
            maintenanceReason: null,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          action: 'MAINTENANCE_WINDOW_DELETED',
          userId: admin.id,
          entityType: 'MaintenanceWindow',
          entityId: id,
          details: `Removed maintenance window for resource ${existing.resourceId}`,
        },
      });
    });

    return ok({ message: 'Maintenance window removed.' });
  }
);
