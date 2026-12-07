import { prisma } from '@/lib/prisma';
import { fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const PUT = withErrorHandling(
  async (request: Request, context: { params: { id: string } }) => {
    const admin = await requireRole(request, Role.ADMINISTRATOR);
    const { id } = context.params;
    const { isActive } = await request.json();

    if (typeof isActive !== 'boolean') {
      return fail(400, 'isActive must be a boolean.');
    }

    const user = await prisma.user.update({
      where: { id },
      data: {
        isActive,
        ...(isActive ? { emailVerified: true } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
        isActive: true,
        emailVerified: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
        userId: admin.id,
        entityType: 'User',
        entityId: id,
        details: `Set user ${user.email} active status to ${isActive}`,
      },
    });

    return ok({ user });
  }
);

export const PATCH = PUT;
