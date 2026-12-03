import { prisma } from '@/lib/prisma';
import { created, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role, ResourceCategory } from '@prisma/client';
import { encryptResourceSecret, generateResourceSecret } from '@/lib/checkin-crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(async (request: Request) => {
  await requireRole(request, Role.ADMINISTRATOR);
  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10) || 20));
  const search = searchParams.get('search')?.trim();
  const category = searchParams.get('category');

  const where: any = { deletedAt: null };
  if (category) where.category = category as ResourceCategory;
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { code: { contains: search, mode: 'insensitive' } },
      { building: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [total, resources] = await Promise.all([
    prisma.resource.count({ where }),
    prisma.resource.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return ok({ data: resources, resources, total, page, limit, totalPages: Math.ceil(total / limit) });
});

export const POST = withErrorHandling(async (request: Request) => {
  const admin = await requireRole(request, Role.ADMINISTRATOR);
  const data = await request.json().catch(() => ({}));

  const resource = await prisma.resource.create({
    data: {
      code: data.code,
      name: data.name,
      category: data.category as ResourceCategory,
      department: data.department || 'Central Academic Facilities',
      building: data.building,
      floor: data.floor,
      capacity: Number(data.capacity) || 30,
      amenities: Array.isArray(data.amenities) ? data.amenities : [],
      imageUrl:
        data.imageUrl ||
        'https://images.unsplash.com/photo-1580582932707-520aed937b7b?auto=format&fit=crop&w=600&q=80',
      requiresApproval: Boolean(data.requiresApproval),
      isAvailableNow: true,
      isUnderMaintenance: false,
      operatingHours: data.operatingHours || '08:00 AM - 08:00 PM',
      checkInSecretEncrypted: encryptResourceSecret(generateResourceSecret()),
      checkInSecretVersion: 1,
      checkInSecretRotatedAt: new Date(),
    },
  });

  await prisma.auditLog.create({
    data: {
      action: 'RESOURCE_CREATED',
      userId: admin.id,
      entityType: 'Resource',
      entityId: resource.id,
      details: `Created new resource ${resource.name} (${resource.code})`,
    },
  });

  const { checkInSecretEncrypted: _omit, ...safeResource } = resource;
  return created({ resource: safeResource, message: 'Resource created successfully.' });
});
