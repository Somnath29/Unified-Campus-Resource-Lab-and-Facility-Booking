import { created, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { addNoShowInternalNote } from '@/services/insights.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withErrorHandling(async (request: Request) => {
  const user = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
  const { targetUserId, note } = await request.json();

  const result = await addNoShowInternalNote(user, {
    targetUserId,
    note,
  });

  return created(result);
});
