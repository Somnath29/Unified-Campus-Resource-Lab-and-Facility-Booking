import { prisma } from '@/lib/prisma';
import { created, fail, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const maintenanceSchema = z.object({
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  reason: z.string().trim().min(1, 'Maintenance reason is required.'),
});

export const POST = withErrorHandling(
  async (request: Request, { params }: { params: { id: string } }) => {
    const admin = await requireRole(request, Role.ADMINISTRATOR);
    const { id } = params;
    const data = maintenanceSchema.parse(await request.json().catch(() => ({})));

    const startTime = new Date(data.startTime);
    const endTime = new Date(data.endTime);
    if (endTime <= startTime) {
      return fail(400, 'Maintenance endTime must be after startTime.');
    }

    const resource = await prisma.resource.findUnique({ where: { id } });
    if (!resource || resource.deletedAt) {
      return fail(404, 'Resource not found.');
    }

    const now = new Date();
    const isCurrentlyActive = startTime <= now && endTime >= now;

    const maintenance = await prisma.$transaction(async (tx) => {
      const win = await tx.maintenanceWindow.create({
        data: {
          resourceId: id,
          startTime,
          endTime,
          reason: data.reason,
          createdBy: admin.id,
        },
      });

      if (isCurrentlyActive) {
        await tx.resource.update({
          where: { id },
          data: {
            isUnderMaintenance: true,
            maintenanceReason: data.reason,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          action: 'MAINTENANCE_WINDOW_CREATED',
          userId: admin.id,
          entityType: 'MaintenanceWindow',
          entityId: win.id,
          details: `Scheduled maintenance on ${resource.name} (${startTime.toISOString()} - ${endTime.toISOString()}): ${data.reason}`,
        },
      });

      return win;
    });

    return created({ maintenance });
  }
);
