import { ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { getAdminBottomResources, parseAnalyticsFilters } from '@/services/adminAnalytics.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(async (request: Request) => {
  await requireRole(request, Role.ADMINISTRATOR);
  return ok(await getAdminBottomResources(parseAnalyticsFilters(request.url)));
});
