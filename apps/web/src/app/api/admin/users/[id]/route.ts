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
    const body = await request.json().catch(() => ({}));

    const data: Record<string, any> = {};
    if (body.name !== undefined) data.name = String(body.name).trim();
    if (body.departmentId !== undefined) {
      const dept = await prisma.department.findUnique({
        where: { id: String(body.departmentId).trim() },
        select: { id: true, name: true },
      });
      if (!dept) {
        return fail(400, 'Invalid departmentId: department does not exist.');
      }
      data.department = dept.name;
    } else if (body.department !== undefined) {
      const deptVal = String(body.department).trim();
      const dept = await prisma.department.findFirst({
        where: {
          OR: [{ id: deptVal }, { code: deptVal }, { name: deptVal }],
        },
        select: { name: true },
      });
      if (!dept) {
        return fail(400, 'Invalid department: select an existing campus department.');
      }
      data.department = dept.name;
    }
    if (body.designation !== undefined) data.designation = body.designation;
    if (body.phone !== undefined) data.phone = body.phone;
    if (body.regNo !== undefined) data.regNo = body.regNo;

    const user = await prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        department: true,
        designation: true,
        phone: true,
        regNo: true,
        isActive: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        action: 'USER_UPDATED',
        userId: admin.id,
        entityType: 'User',
        entityId: id,
        details: `Updated user ${user.email}`,
      },
    });

    return ok({ user });
  }
);
