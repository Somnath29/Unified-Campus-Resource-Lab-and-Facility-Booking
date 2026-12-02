import { prisma } from '@/lib/prisma';
import { fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import { getAuthorizedDepartmentIds } from '@/services/approvalService';
import { enrichBooking } from '@/lib/approval-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(
  async (request: Request, context: { params: { id: string } }) => {
    const { id } = context.params;
    const approver = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
    const authorizedDeptIds = await getAuthorizedDepartmentIds(approver);

    const booking = await prisma.booking.findUnique({
      where: { id },
      include: {
        resource: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            regNo: true,
            department: true,
            avatarUrl: true,
            phone: true,
          },
        },
        departmentRef: true,
        comments: {
          include: {
            author: {
              select: { id: true, name: true, role: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        approvalDecisions: {
          include: {
            approver: {
              select: { id: true, name: true, role: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!booking) {
      return fail(404, 'Booking request not found.');
    }

    if (authorizedDeptIds !== null) {
      const candidates = [booking.departmentRefId, booking.departmentId, booking.resource?.department].filter(
        (v): v is string => Boolean(v)
      );
      const isAuthorized = candidates.some((c) => authorizedDeptIds.includes(c));

      if (!isAuthorized) {
        return fail(403, 'Forbidden: You do not have approval permissions for this department resource.');
      }
    }

    const enriched = await enrichBooking(booking);
    return ok({ request: enriched });
  }
);
