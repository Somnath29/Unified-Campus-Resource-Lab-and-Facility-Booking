import { created, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { sendPolicyChangeRequest } from '@/services/insights.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withErrorHandling(async (request: Request) => {
  const user = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
  const { department, resourceId, subject, details, suggestedPolicy } = await request.json();

  const result = await sendPolicyChangeRequest(user, {
    department,
    resourceId,
    subject,
    details,
    suggestedPolicy,
  });

  return created(result);
});
