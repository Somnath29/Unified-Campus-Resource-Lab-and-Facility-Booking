import { prisma } from '@/lib/prisma';
import { created, fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withErrorHandling(async (request: Request) => {
  const admin = await requireRole(request, Role.ADMINISTRATOR);
  const body = await request.json().catch(() => ({}));

  const userId = String(body.userId || '').trim();
  const departmentId = String(body.departmentId || '').trim();
  const isPrimary = body.isPrimary !== undefined ? Boolean(body.isPrimary) : true;

  if (!userId || !departmentId) {
    return fail(400, 'userId and departmentId are required.');
  }

  const [targetUser, targetDept] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true, isActive: true },
    }),
    prisma.department.findUnique({
      where: { id: departmentId },
      select: { id: true, code: true, name: true },
    }),
  ]);

  if (!targetUser) {
    return fail(404, 'User not found.');
  }
  if (!targetDept) {
    return fail(404, 'Department not found.');
  }
  if (targetUser.role !== Role.DEPARTMENT_APPROVER && targetUser.role !== Role.ADMINISTRATOR) {
    return fail(400, 'Only users with DEPARTMENT_APPROVER or ADMINISTRATOR role can be assigned.');
  }

  const assignment = await prisma.approverAssignment.upsert({
    where: {
      userId_departmentId: {
        userId,
        departmentId,
      },
    },
    update: { isPrimary },
    create: { userId, departmentId, isPrimary },
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
      department: { select: { id: true, code: true, name: true } },
    },
  });

  await prisma.auditLog.create({
    data: {
      action: 'APPROVER_ASSIGNED',
      userId: admin.id,
      entityType: 'ApproverAssignment',
      entityId: assignment.id,
      details: JSON.stringify({
        approverEmail: targetUser.email,
        departmentCode: targetDept.code,
        isPrimary,
      }),
    },
  });

  return created({ assignment, message: 'Department approver assigned successfully.' });
});

export const DELETE = withErrorHandling(async (request: Request) => {
  const admin = await requireRole(request, Role.ADMINISTRATOR);
  const { searchParams } = new URL(request.url);
  const assignmentId = searchParams.get('id');

  if (!assignmentId) {
    return fail(400, 'Assignment id query parameter is required.');
  }

  const existing = await prisma.approverAssignment.findUnique({
    where: { id: assignmentId },
  });

  if (!existing) {
    return fail(404, 'Approver assignment not found.');
  }

  await prisma.approverAssignment.delete({
    where: { id: assignmentId },
  });

  await prisma.auditLog.create({
    data: {
      action: 'APPROVER_UNASSIGNED',
      userId: admin.id,
      entityType: 'ApproverAssignment',
      entityId: assignmentId,
      details: JSON.stringify({
        userId: existing.userId,
        departmentId: existing.departmentId,
      }),
    },
  });

  return ok({ message: 'Approver assignment removed.' });
});
