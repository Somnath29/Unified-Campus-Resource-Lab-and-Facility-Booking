import { fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { executePreemption } from '@/services/preemption.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withErrorHandling(
  async (request: Request, context: { params: { id: string } }) => {
    const { id } = context.params;
    const approver = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
    const { bumpedBookingId, reason } = await request.json();

    if (!bumpedBookingId) {
      return fail(400, 'bumpedBookingId is required.');
    }

    const result = await executePreemption({
      urgentBookingId: id,
      bumpedBookingId,
      approver,
      reason,
    });

    return ok(result);
  }
);
