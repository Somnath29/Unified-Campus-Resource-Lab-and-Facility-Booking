import { prisma } from '@/lib/prisma';
import { created, fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const blackoutSchema = z.object({
  name: z.string().trim().min(1, 'Blackout period name is required.'),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  reason: z.string().trim().optional(),
});

export const GET = withErrorHandling(async (request: Request) => {
  await requireRole(request, Role.ADMINISTRATOR);
  const blackouts = await prisma.blackoutPeriod.findMany({
    orderBy: { startDate: 'asc' },
  });
  return ok({ data: blackouts, blackouts });
});

export const POST = withErrorHandling(async (request: Request) => {
  const admin = await requireRole(request, Role.ADMINISTRATOR);
  const data = blackoutSchema.parse(await request.json().catch(() => ({})));

  const startDate = new Date(data.startDate);
  const endDate = new Date(data.endDate);
  if (endDate <= startDate) {
    return fail(400, 'Blackout endDate must be after startDate.');
  }

  const blackout = await prisma.$transaction(async (tx) => {
    const createdBlackout = await tx.blackoutPeriod.create({
      data: {
        name: data.name,
        startDate,
        endDate,
        reason: data.reason || null,
        createdBy: admin.id,
      },
    });

    await tx.auditLog.create({
      data: {
        action: 'BLACKOUT_PERIOD_CREATED',
        userId: admin.id,
        entityType: 'BlackoutPeriod',
        entityId: createdBlackout.id,
        details: `Created blackout period "${data.name}" (${startDate.toISOString()} - ${endDate.toISOString()})`,
      },
    });

    return createdBlackout;
  });

  return created({ blackout });
});
