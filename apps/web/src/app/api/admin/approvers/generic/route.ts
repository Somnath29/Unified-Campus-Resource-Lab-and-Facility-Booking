import { prisma } from '@/lib/prisma';
import { fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { GENERIC_CAMPUS_APPROVER_DESIGNATION } from '@/services/approvalService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withErrorHandling(async (request: Request) => {
  const admin = await requireRole(request, Role.ADMINISTRATOR);
  const body = await request.json().catch(() => ({}));
  const userId = String(body.userId || '').trim();
  const replace = Boolean(body.replace);

  if (!userId) {
    return fail(400, 'userId is required.');
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, isActive: true, designation: true },
  });

  if (!targetUser) {
    return fail(404, 'Approver account not found.');
  }
  if (targetUser.role !== Role.DEPARTMENT_APPROVER) {
    return fail(400, 'Only an account with DEPARTMENT_APPROVER role can be designated as Generic Campus Approver.');
  }
  if (!targetUser.isActive) {
    return fail(400, 'Approver account must be active before designation.');
  }

  const existingGeneric = await prisma.user.findFirst({
    where: {
      role: Role.DEPARTMENT_APPROVER,
      designation: GENERIC_CAMPUS_APPROVER_DESIGNATION,
      id: { not: userId },
    },
    select: { id: true, name: true, email: true },
  });

  if (existingGeneric && !replace) {
    return fail(
      409,
      `${existingGeneric.name} (${existingGeneric.email}) is already designated as Generic Campus Approver. Remove or replace the existing assignment first.`
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (existingGeneric && replace) {
      await tx.user.update({
        where: { id: existingGeneric.id },
        data: { designation: null },
      });
    }
    const nextUser = await tx.user.update({
      where: { id: userId },
      data: { designation: GENERIC_CAMPUS_APPROVER_DESIGNATION },
      select: { id: true, name: true, email: true, role: true, department: true, designation: true },
    });
    await tx.auditLog.create({
      data: {
        action: 'GENERIC_APPROVER_ASSIGNED',
        userId: admin.id,
        entityType: 'User',
        entityId: userId,
        details: JSON.stringify({
          approverEmail: targetUser.email,
          replacedUserId: existingGeneric?.id || null,
        }),
      },
    });
    return nextUser;
  });

  return ok({
    genericApprover: updated,
    message: `${updated.name} is now designated as Generic Campus Approver.`,
  });
});

export const DELETE = withErrorHandling(async (request: Request) => {
  const admin = await requireRole(request, Role.ADMINISTRATOR);
  const { searchParams } = new URL(request.url);
  const userId = String(searchParams.get('userId') || '').trim();

  if (!userId) {
    return fail(400, 'userId query parameter is required.');
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, designation: true },
  });
  if (!targetUser) {
    return fail(404, 'User not found.');
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { designation: null },
    });
    await tx.auditLog.create({
      data: {
        action: 'GENERIC_APPROVER_REMOVED',
        userId: admin.id,
        entityType: 'User',
        entityId: userId,
        details: JSON.stringify({ approverEmail: targetUser.email }),
      },
    });
  });

  return ok({ message: `Removed Generic Campus Approver designation from ${targetUser.name}.` });
});
