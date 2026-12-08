import { prisma } from '@/lib/prisma';
import { created, fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { GENERIC_CAMPUS_APPROVER_DESIGNATION } from '@/services/approvalService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(async (request: Request) => {
  await requireRole(request, Role.ADMINISTRATOR);
  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const limitRaw = searchParams.get('limit');
  const limit = limitRaw ? Math.min(200, Math.max(1, parseInt(limitRaw, 10) || 20)) : 100;

  const [total, users] = await Promise.all([
    prisma.user.count(),
    prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        regNo: true,
        department: true,
        designation: true,
        phone: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      skip: limitRaw ? (page - 1) * limit : 0,
      take: limitRaw ? limit : undefined,
    }),
  ]);

  return ok({ data: users, users, total, page, limit });
});

export const POST = withErrorHandling(async (request: Request) => {
  const admin = await requireRole(request, Role.ADMINISTRATOR);
  const body = await request.json().catch(() => ({}));

  if (!body.email || !body.name || !body.password) {
    return fail(400, 'name, email, and password are required.');
  }

  const targetRole = (body.role as Role) || Role.STUDENT;
  if (!Object.values(Role).includes(targetRole)) {
    return fail(400, 'Invalid user role provided.');
  }

  const approverScope =
    body.approverScope === 'CAMPUS_WIDE' ? 'CAMPUS_WIDE' : 'DEPARTMENT_SPECIFIC';
  const rawDeptId = body.departmentId ? String(body.departmentId).trim() : '';
  const rawDeptName = body.department ? String(body.department).trim() : '';

  let resolvedDept: { id: string; code: string; name: string } | null = null;
  if (rawDeptId && rawDeptId !== 'CAMPUS_WIDE') {
    resolvedDept = await prisma.department.findUnique({
      where: { id: rawDeptId },
      select: { id: true, code: true, name: true },
    });
    if (!resolvedDept) {
      return fail(400, 'Invalid departmentId: department does not exist.');
    }
  } else if (rawDeptName) {
    resolvedDept = await prisma.department.findFirst({
      where: {
        OR: [
          { id: rawDeptName },
          { code: rawDeptName },
          { name: rawDeptName },
        ],
      },
      select: { id: true, code: true, name: true },
    });
    if (!resolvedDept) {
      return fail(400, 'Invalid department: select an existing campus department.');
    }
  }

  if (targetRole === Role.DEPARTMENT_APPROVER && approverScope === 'DEPARTMENT_SPECIFIC' && !resolvedDept) {
    return fail(400, 'Department-specific approvers require a valid department selection.');
  }

  if (targetRole === Role.DEPARTMENT_APPROVER && approverScope === 'CAMPUS_WIDE') {
    const existingGeneric = await prisma.user.findFirst({
      where: {
        role: Role.DEPARTMENT_APPROVER,
        designation: GENERIC_CAMPUS_APPROVER_DESIGNATION,
        isActive: true,
      },
      select: { email: true, name: true },
    });
    if (existingGeneric) {
      return fail(
        409,
        `${existingGeneric.name} (${existingGeneric.email}) is already designated as Generic Campus Approver.`
      );
    }
  }

  // Fallback department name only when optional (e.g. STUDENT / ADMINISTRATOR / CAMPUS_WIDE without specific dept)
  let departmentLabel = resolvedDept?.name || '';
  if (!departmentLabel) {
    const fallbackDept = await prisma.department.findFirst({
      orderBy: { name: 'asc' },
      select: { name: true },
    });
    departmentLabel = fallbackDept?.name || 'Central Estate & Events';
  }

  const passwordHash = await bcrypt.hash(String(body.password), 10);
  const designationValue =
    targetRole === Role.DEPARTMENT_APPROVER && approverScope === 'CAMPUS_WIDE'
      ? GENERIC_CAMPUS_APPROVER_DESIGNATION
      : body.designation || null;

  const user = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        email: String(body.email).toLowerCase().trim(),
        name: String(body.name).trim(),
        passwordHash,
        role: targetRole,
        department: departmentLabel,
        regNo: body.regNo || null,
        designation: designationValue,
        phone: body.phone || null,
        emailVerified: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        regNo: true,
        department: true,
        designation: true,
        phone: true,
        isActive: true,
        createdAt: true,
      },
    });

    if (
      targetRole === Role.DEPARTMENT_APPROVER &&
      approverScope === 'DEPARTMENT_SPECIFIC' &&
      resolvedDept
    ) {
      await tx.approverAssignment.upsert({
        where: {
          userId_departmentId: {
            userId: createdUser.id,
            departmentId: resolvedDept.id,
          },
        },
        update: { isPrimary: true },
        create: {
          userId: createdUser.id,
          departmentId: resolvedDept.id,
          isPrimary: true,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        action: 'USER_CREATED',
        userId: admin.id,
        entityType: 'User',
        entityId: createdUser.id,
        details: `Created user ${createdUser.email} (${createdUser.role}${
          approverScope === 'CAMPUS_WIDE' ? ', CAMPUS_WIDE' : ''
        })`,
      },
    });

    return createdUser;
  });

  return created({ user });
});
