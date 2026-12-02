import { prisma } from '@/lib/prisma';
import { ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const PUT = withErrorHandling(
  async (request: Request, context: { params: { id: string } }) => {
    const admin = await requireRole(request, Role.ADMINISTRATOR);
    const { id } = context.params;
    const body = await request.json();

    const data: Record<string, any> = {};
    if (body.name !== undefined) data.name = String(body.name);
    if (body.department !== undefined) data.department = String(body.department);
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
