import { prisma } from '@/lib/prisma';
import { created, fail, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withErrorHandling(
  async (request: Request, context: { params: { id: string } }) => {
    const { id } = context.params;
    const approver = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
    const { body, isInternal = false } = await request.json();

    if (!body || typeof body !== 'string' || body.trim().length === 0) {
      return fail(400, 'Comment body cannot be empty.');
    }

    const comment = await prisma.bookingComment.create({
      data: {
        bookingId: id,
        authorId: approver.id,
        body: body.trim(),
        isInternal: Boolean(isInternal),
      },
      include: {
        author: {
          select: { id: true, name: true, role: true, avatarUrl: true },
        },
      },
    });

    return created({ comment });
  }
);
