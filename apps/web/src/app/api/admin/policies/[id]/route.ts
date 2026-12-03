import { prisma } from '@/lib/prisma';
import { fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(
  async (request: Request, { params }: { params: { id: string } }) => {
    await requireRole(request, Role.ADMINISTRATOR);
    const policy = await prisma.departmentPolicy.findFirst({
      where: { OR: [{ id: params.id }, { department: params.id }] },
    });
    if (!policy) return fail(404, 'Department policy not found.');
    return ok({ policy });
  }
);

export const PUT = withErrorHandling(
  async (request: Request, { params }: { params: { id: string } }) => {
    await requireRole(request, Role.ADMINISTRATOR);
    const { id } = params;
    const data = await request.json().catch(() => ({}));

    const existing = await prisma.departmentPolicy.findFirst({
      where: { OR: [{ id }, { department: id }] },
    });
    if (!existing) return fail(404, 'Department policy not found.');

    const updated = await prisma.departmentPolicy.update({
      where: { id: existing.id },
      data: {
        maxAdvanceDays: data.maxAdvanceDays ? Number(data.maxAdvanceDays) : undefined,
        maxBookingHoursPerWeek: data.maxBookingHoursPerWeek
          ? Number(data.maxBookingHoursPerWeek)
          : undefined,
        autoReleaseMinutes: data.autoReleaseMinutes ? Number(data.autoReleaseMinutes) : undefined,
        requireFacultyEndorsement:
          data.requireFacultyEndorsement !== undefined
            ? Boolean(data.requireFacultyEndorsement)
            : undefined,
      },
    });

    return ok({ policy: updated, message: 'Department policy updated successfully.' });
  }
);
