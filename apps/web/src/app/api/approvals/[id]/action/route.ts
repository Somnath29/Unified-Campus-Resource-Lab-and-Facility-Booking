import { ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { processApprovalAction } from '@/services/approvalService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withErrorHandling(
  async (request: Request, context: { params: { id: string } }) => {
    const { id } = context.params;
    const approver = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
    const { action, notes, reason, alternateResourceId, newStartTime, newEndTime, question } =
      await request.json();

    const result = await processApprovalAction({
      bookingId: id,
      approver,
      action,
      notes,
      reason,
      alternateResourceId,
      newStartTime,
      newEndTime,
      question,
    });

    return ok(result);
  }
);
