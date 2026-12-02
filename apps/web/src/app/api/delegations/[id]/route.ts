import { prisma } from '@/lib/prisma';
import { fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const DELETE = withErrorHandling(
  async (request: Request, context: { params: { id: string } }) => {
    const user = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
    const { id } = context.params;

    const delegation = await prisma.delegation.findUnique({
      where: { id },
      include: { toUser: true, fromUser: true },
    });

    if (!delegation) {
      return fail(404, 'Delegation record not found.');
    }

    if (user.role !== Role.ADMINISTRATOR && delegation.fromUserId !== user.id) {
      return fail(403, 'You are not authorized to revoke this delegation.');
    }

    if (delegation.revokedAt) {
      return fail(400, 'Delegation has already been revoked.');
    }

    const updated = await prisma.delegation.update({
      where: { id },
      data: { revokedAt: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        action: 'DELEGATION_REVOKED',
        userId: user.id,
        entityType: 'Delegation',
        entityId: id,
        details: `Revoked delegation to ${delegation.toUser.name}`,
      },
    });

    await prisma.notification.create({
      data: {
        userId: delegation.toUserId,
        title: 'Delegated Authority Revoked',
        message: `${user.name} has revoked your delegated approval authority.`,
        type: 'SYSTEM',
      },
    });

    return ok({ delegation: updated, message: 'Delegation revoked successfully.' });
  }
);
