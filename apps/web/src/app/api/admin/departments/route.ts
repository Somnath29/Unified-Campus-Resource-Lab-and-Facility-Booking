import { prisma } from '@/lib/prisma';
import { created, fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { BookingStatus, Role } from '@prisma/client';
import { GENERIC_CAMPUS_APPROVER_DESIGNATION } from '@/services/approvalService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(async (request: Request) => {
  await requireRole(request, Role.ADMINISTRATOR);

  const [departments, approvers, genericApprover, pendingBookings] = await Promise.all([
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
                isAway: true,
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
        designation: true,
      },
      orderBy: { name: 'asc' },
    }),
    prisma.user.findFirst({
      where: {
        role: Role.DEPARTMENT_APPROVER,
        designation: GENERIC_CAMPUS_APPROVER_DESIGNATION,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        department: true,
        designation: true,
        isAway: true,
      },
    }),
    prisma.booking.findMany({
      where: { status: BookingStatus.PENDING },
      select: {
        id: true,
        bookingNumber: true,
        startTime: true,
        endTime: true,
        departmentId: true,
        resource: { select: { name: true, code: true, department: true } },
        user: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
  ]);

  const coveredKeys = new Set<string>();
  for (const dept of departments) {
    const hasActiveDeptApprover = dept.approvers.some(
      (a) => a.user.isActive && !a.user.isAway && a.user.role === Role.DEPARTMENT_APPROVER
    );
    if (hasActiveDeptApprover) {
      coveredKeys.add(dept.id);
      coveredKeys.add(dept.code);
      coveredKeys.add(dept.name);
    }
  }

  const hasActiveGeneric = Boolean(genericApprover && !genericApprover.isAway);
  const unassignedPendingBookings = hasActiveGeneric
    ? []
    : pendingBookings.filter((b) => {
        const key = b.resource?.department || b.departmentId || '';
        return !coveredKeys.has(key);
      });

  return ok({
    departments,
    eligibleApprovers: approvers,
    genericApprover,
    unassignedPendingCount: unassignedPendingBookings.length,
    unassignedPendingBookings,
  });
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
