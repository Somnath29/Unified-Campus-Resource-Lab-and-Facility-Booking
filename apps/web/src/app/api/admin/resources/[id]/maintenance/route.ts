import { prisma } from '@/lib/prisma';
import { created, fail, ok, withErrorHandling } from '@/lib/api-response';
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

const toggleMaintenanceSchema = z.object({
  isUnderMaintenance: z.boolean({
    required_error: 'isUnderMaintenance boolean is required.',
    invalid_type_error: 'isUnderMaintenance must be a boolean.',
  }),
  maintenanceReason: z
    .string()
    .trim()
    .max(300, 'maintenanceReason cannot exceed 300 characters.')
    .nullable()
    .optional(),
});

async function handleToggleMaintenance(
  request: Request,
  { params }: { params: { id: string } }
) {
  const admin = await requireRole(request, Role.ADMINISTRATOR);
  const { id } = params;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return fail(400, 'Valid JSON request body is required.');
  }

  const parsed = toggleMaintenanceSchema.safeParse(body);
  if (!parsed.success) {
    return fail(400, parsed.error.errors[0]?.message || 'Invalid maintenance payload.');
  }

  const existing = await prisma.resource.findUnique({ where: { id } });
  if (!existing || existing.deletedAt) {
    return fail(404, 'Resource not found.');
  }

  const nextReason = parsed.data.isUnderMaintenance
    ? parsed.data.maintenanceReason?.trim() || 'Scheduled maintenance by Admin'
    : null;

  const updated = await prisma.$transaction(async (tx) => {
    const resource = await tx.resource.update({
      where: { id },
      data: {
        isUnderMaintenance: parsed.data.isUnderMaintenance,
        maintenanceReason: nextReason,
      },
      select: {
        id: true,
        code: true,
        name: true,
        isUnderMaintenance: true,
        maintenanceReason: true,
        isAvailableNow: true,
        updatedAt: true,
      },
    });

    await tx.auditLog.create({
      data: {
        action: parsed.data.isUnderMaintenance
          ? 'RESOURCE_MAINTENANCE_ENABLED'
          : 'RESOURCE_MAINTENANCE_CLEARED',
        userId: admin.id,
        entityType: 'Resource',
        entityId: id,
        details: parsed.data.isUnderMaintenance
          ? `Enabled maintenance on ${resource.name} (${resource.code}): ${nextReason}`
          : `Cleared maintenance on ${resource.name} (${resource.code})`,
      },
    });

    return resource;
  });

  return ok({
    resource: updated,
    message: parsed.data.isUnderMaintenance
      ? `${updated.name} placed under maintenance.`
      : `${updated.name} maintenance cleared.`,
  });
}

export const PUT = withErrorHandling(handleToggleMaintenance);
export const PATCH = withErrorHandling(handleToggleMaintenance);
