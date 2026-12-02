import { ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { confirmFacultyPreemptionByAdmin } from '@/services/preemption.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withErrorHandling(
  async (request: Request, context: { params: { recordId: string } }) => {
    const { recordId } = context.params;
    const adminUser = await requireRole(request, Role.ADMINISTRATOR);
    const { approved = true, adminNotes } = await request.json();

    const result = await confirmFacultyPreemptionByAdmin(
      recordId,
      adminUser,
      Boolean(approved),
      adminNotes
    );

    return ok(result);
  }
);
