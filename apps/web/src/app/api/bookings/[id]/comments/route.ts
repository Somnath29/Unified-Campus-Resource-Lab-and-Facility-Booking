import { created, ok, withErrorHandling } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';
import { getBookingComments, addBookingComment } from '@/services/commentHistory.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(
  async (request: Request, context: { params: { id: string } }) => {
    const user = await requireAuth(request);
    const { id } = context.params;
    const comments = await getBookingComments(id, user);
    return ok({ comments });
  }
);

export const POST = withErrorHandling(
  async (request: Request, context: { params: { id: string } }) => {
    const user = await requireAuth(request);
    const { id } = context.params;
    const { body, isInternal = false } = await request.json();
    const result = await addBookingComment(id, user, body, Boolean(isInternal));
    return created(result);
  }
);
