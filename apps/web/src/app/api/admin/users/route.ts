import { prisma } from '@/lib/prisma';
import { created, fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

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

  const passwordHash = await bcrypt.hash(String(body.password), 10);
  const user = await prisma.user.create({
    data: {
      email: String(body.email).toLowerCase().trim(),
      name: String(body.name).trim(),
      passwordHash,
      role: (body.role as Role) || Role.STUDENT,
      department: String(body.department || 'Computer Science & Engineering'),
      regNo: body.regNo || null,
      designation: body.designation || null,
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

  await prisma.auditLog.create({
    data: {
      action: 'USER_CREATED',
      userId: admin.id,
      entityType: 'User',
      entityId: user.id,
      details: `Created user ${user.email} (${user.role})`,
    },
  });

  return created({ user });
});
