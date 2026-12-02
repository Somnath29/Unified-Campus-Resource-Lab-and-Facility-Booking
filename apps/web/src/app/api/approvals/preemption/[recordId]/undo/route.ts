import { ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { undoPreemption } from '@/services/preemption.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withErrorHandling(
  async (request: Request, context: { params: { recordId: string } }) => {
    const { recordId } = context.params;
    const user = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
    const { undoReason } = await request.json();

    const result = await undoPreemption(recordId, user, undoReason);
    return ok(result);
  }
);
