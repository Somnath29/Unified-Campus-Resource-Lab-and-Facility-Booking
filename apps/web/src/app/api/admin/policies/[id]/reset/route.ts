import { prisma } from '@/lib/prisma';
import { fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withErrorHandling(
  async (request: Request, { params }: { params: { id: string } }) => {
    const admin = await requireRole(request, Role.ADMINISTRATOR);
    const { id } = params;

    const existing = await prisma.departmentPolicy.findFirst({
      where: { OR: [{ id }, { department: id }] },
    });
    if (!existing) {
      return fail(404, 'Department policy not found.');
    }

    const policy = await prisma.$transaction(async (tx) => {
      const updated = await tx.departmentPolicy.update({
        where: { id: existing.id },
        data: {
          maxAdvanceDays: 14,
          maxBookingHoursPerWeek: 20,
          requireFacultyEndorsement: true,
          autoReleaseMinutes: 15,
          autoApproveStudentHours: 2,
          approvalSlaHours: 24,
          escalateToRole: Role.ADMINISTRATOR,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'POLICY_RESET',
          userId: admin.id,
          entityType: 'DepartmentPolicy',
          entityId: existing.id,
          details: `Reset policy for ${existing.department} to default values`,
        },
      });

      return updated;
    });

    return ok({ policy, message: 'Department policy reset to defaults.' });
  }
);
