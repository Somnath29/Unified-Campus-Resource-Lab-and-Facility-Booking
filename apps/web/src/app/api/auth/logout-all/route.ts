import { prisma } from '@/lib/prisma';
import { ok, withErrorHandling } from '@/lib/api-response';
import { requireAuth } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withErrorHandling(async (request: Request) => {
  const user = await requireAuth(request);

  await prisma.$transaction([
    prisma.userSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { tokenVersion: { increment: 1 } },
    }),
  ]);

  const response = ok({ message: 'Logged out from all sessions.' });
  response.cookies.delete('lpu_token');
  return response;
});
