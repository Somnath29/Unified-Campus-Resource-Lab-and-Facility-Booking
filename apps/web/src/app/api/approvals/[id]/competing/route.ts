import { fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { getCompetingBookings } from '@/services/alternativeSuggestion.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(
  async (request: Request, context: { params: { id: string } }) => {
    const { id } = context.params;
    const approver = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
    try {
      const result = await getCompetingBookings(id, approver);
      return ok({
        bookingId: id,
        competingBookings: result.competingBookings,
        total: result.competingBookings.length,
      });
    } catch (err: any) {
      if (err.message?.includes('Forbidden')) return fail(403, err.message);
      if (err.message?.includes('not found')) return fail(404, err.message);
      throw err;
    }
  }
);
