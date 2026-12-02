import crypto from 'crypto';
import bcrypt from 'bcryptjs';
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

    const targetUser = await prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, name: true },
    });
    if (!targetUser) {
      return fail(404, 'User not found.');
    }

    const tempPassword = crypto.randomBytes(16).toString('base64url');
    const passwordHash = await bcrypt.hash(tempPassword, 12);
    const now = new Date();

    await prisma.$transaction([
      prisma.user.update({
        where: { id },
        data: {
          passwordHash,
          passwordChangedAt: now,
          tokenVersion: { increment: 1 },
        },
      }),
      prisma.userSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now },
      }),
      prisma.auditLog.create({
        data: {
          action: 'USER_PASSWORD_RESET',
          userId: admin.id,
          entityType: 'User',
          entityId: id,
          details: `Administrator reset password and revoked active sessions for ${targetUser.email}`,
        },
      }),
    ]);

    return ok({
      message: 'Password reset processed securely. All active sessions have been revoked.',
    });
  }
);
