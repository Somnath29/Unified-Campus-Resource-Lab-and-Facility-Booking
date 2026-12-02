import { ok, withErrorHandling } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { getBookingHistory } from '@/services/commentHistory.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(
  async (request: Request, context: { params: { id: string } }) => {
    const user = await requireAuth(request);
    const { id } = context.params;
    const history = await getBookingHistory(id, user);
    return ok(history);
  }
);
