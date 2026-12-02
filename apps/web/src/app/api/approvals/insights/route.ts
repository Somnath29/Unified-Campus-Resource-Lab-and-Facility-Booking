import { ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { getDepartmentInsights } from '@/services/insights.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(async (request: Request) => {
  const user = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
  const { searchParams } = new URL(request.url);

  const startDate = searchParams.get('startDate') || undefined;
  const endDate = searchParams.get('endDate') || undefined;
  const idleThresholdRaw = searchParams.get('idleThresholdHours');
  const idleThresholdHours = idleThresholdRaw ? Number(idleThresholdRaw) : undefined;

  const insights = await getDepartmentInsights(user, {
    startDate,
    endDate,
    idleThresholdHours,
  });

  return ok(insights);
});
