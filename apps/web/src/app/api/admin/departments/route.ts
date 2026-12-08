import { prisma } from '@/lib/prisma';
import { created, fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(async (request: Request) => {
  await requireRole(request, Role.ADMINISTRATOR);

  const [departments, approvers] = await Promise.all([
    prisma.department.findMany({
      include: {
        approvers: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
                isActive: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        _count: {
          select: {
            bookings: true,
            approvers: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.user.findMany({
      where: {
        role: { in: [Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR] },
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
      },
      orderBy: { name: 'asc' },
    }),
  ]);

  return ok({ departments, eligibleApprovers: approvers });
});

export const POST = withErrorHandling(async (request: Request) => {
  const admin = await requireRole(request, Role.ADMINISTRATOR);
  const body = await request.json().catch(() => ({}));

  const code = String(body.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, '_');
  const name = String(body.name || '').trim();

  if (!code || !name) {
    return fail(400, 'Department code and name are required.');
  }

  const existing = await prisma.department.findUnique({ where: { code } });
  if (existing) {
    return fail(409, `Department with code ${code} already exists.`);
  }

  const department = await prisma.department.create({
    data: { code, name },
  });

  await prisma.auditLog.create({
    data: {
      action: 'DEPARTMENT_CREATED',
      userId: admin.id,
      entityType: 'Department',
      entityId: department.id,
      details: JSON.stringify({ code, name }),
    },
  });

  return created({ department, message: 'Department created successfully.' });
});
