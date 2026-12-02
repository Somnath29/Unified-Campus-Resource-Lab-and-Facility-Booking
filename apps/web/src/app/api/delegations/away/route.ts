import { prisma } from '@/lib/prisma';
import { fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const PATCH = withErrorHandling(async (request: Request) => {
  const user = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
  const { isAway, awayMessage } = await request.json();

  if (typeof isAway !== 'boolean') {
    return fail(400, 'isAway must be a boolean.');
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      isAway,
      awayMessage: isAway ? (awayMessage || 'Currently away from campus.') : null,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      department: true,
      isAway: true,
      awayMessage: true,
    },
  });

  await prisma.auditLog.create({
    data: {
      action: isAway ? 'APPROVER_AWAY_ENABLED' : 'APPROVER_AWAY_DISABLED',
      userId: user.id,
      entityType: 'User',
      entityId: user.id,
      details: `Approver set away status to ${isAway}. Message: ${awayMessage || 'N/A'}`,
    },
  });

  return ok({
    user: updatedUser,
    message: isAway ? 'Away mode enabled.' : 'Away mode disabled. Welcome back!',
  });
});
