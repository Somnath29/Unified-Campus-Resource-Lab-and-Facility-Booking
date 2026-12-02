import { prisma } from '@/lib/prisma';
import { created, fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createDelegationSchema = z.object({
  toUserId: z.string().uuid(),
  departmentId: z.string().uuid().optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
});

export const GET = withErrorHandling(async (request: Request) => {
  const user = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
  const where: any = {};

  if (user.role !== Role.ADMINISTRATOR) {
    where.OR = [{ fromUserId: user.id }, { toUserId: user.id }];
  }

  const delegations = await prisma.delegation.findMany({
    where,
    include: {
      fromUser: {
        select: { id: true, name: true, email: true, department: true, role: true, isAway: true },
      },
      toUser: {
        select: { id: true, name: true, email: true, department: true, role: true },
      },
      department: {
        select: { id: true, name: true, code: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return ok({ delegations });
});

export const POST = withErrorHandling(async (request: Request) => {
  const user = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
  const data = createDelegationSchema.parse(await request.json());

  const startsAt = new Date(data.startsAt);
  const endsAt = new Date(data.endsAt);

  if (endsAt <= startsAt) {
    return fail(400, 'Delegation end time must be after start time.');
  }

  const toUser = await prisma.user.findUnique({ where: { id: data.toUserId } });
  if (!toUser) {
    return fail(404, 'Designated delegate user not found.');
  }
  if (toUser.id === user.id) {
    return fail(400, 'Cannot delegate approval authority to yourself.');
  }

  let departmentId = data.departmentId;
  if (!departmentId) {
    const assignment = await prisma.approverAssignment.findFirst({
      where: { userId: user.id },
    });
    if (assignment) {
      departmentId = assignment.departmentId;
    } else if (user.department) {
      const dept = await prisma.department.findFirst({
        where: { OR: [{ name: user.department }, { code: user.department }] },
      });
      departmentId = dept?.id;
    }
  }

  if (!departmentId) {
    return fail(400, 'Department ID could not be determined for delegation.');
  }

  if (user.role !== Role.ADMINISTRATOR) {
    const hasAssignment = await prisma.approverAssignment.findFirst({
      where: { userId: user.id, departmentId },
    });
    if (!hasAssignment) {
      const dept = await prisma.department.findUnique({ where: { id: departmentId } });
      if (!dept || (dept.name !== user.department && dept.code !== user.department)) {
        return fail(403, 'You are not authorized to delegate authority for this department.');
      }
    }
  }

  const overlapping = await prisma.delegation.findFirst({
    where: {
      fromUserId: user.id,
      departmentId,
      revokedAt: null,
      OR: [
        { startsAt: { lte: startsAt }, endsAt: { gte: startsAt } },
        { startsAt: { lte: endsAt }, endsAt: { gte: endsAt } },
        { startsAt: { gte: startsAt }, endsAt: { lte: endsAt } },
      ],
    },
  });

  if (overlapping) {
    return fail(409, 'An active delegation already exists for this department covering the requested time frame.');
  }

  const delegation = await prisma.delegation.create({
    data: {
      fromUserId: user.id,
      toUserId: toUser.id,
      departmentId,
      startsAt,
      endsAt,
    },
    include: {
      fromUser: { select: { id: true, name: true, email: true } },
      toUser: { select: { id: true, name: true, email: true } },
      department: { select: { id: true, name: true, code: true } },
    },
  });

  await prisma.auditLog.create({
    data: {
      action: 'DELEGATION_CREATED',
      userId: user.id,
      entityType: 'Delegation',
      entityId: delegation.id,
      details: `Delegated approval authority to ${toUser.name} (${toUser.email}) from ${startsAt.toISOString()} to ${endsAt.toISOString()}`,
    },
  });

  await prisma.notification.create({
    data: {
      userId: toUser.id,
      title: 'Approval Authority Delegated to You',
      message: `${user.name} has delegated their approval authority to you until ${endsAt.toLocaleDateString()}.`,
      type: 'APPROVAL',
      link: '/approvals',
    },
  });

  return created({ delegation, message: 'Delegation created successfully.' });
});
