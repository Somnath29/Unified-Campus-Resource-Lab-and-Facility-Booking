import { prisma } from '@/lib/prisma';
import { ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { BookingStatus, Role, ResourceCategory } from '@prisma/client';
import { getAuthorizedDepartmentIds } from '@/services/approvalService';
import { buildScopeFilter, enrichBooking } from '@/lib/approval-helpers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrorHandling(async (request: Request) => {
  const approver = await requireRole(request, Role.DEPARTMENT_APPROVER, Role.ADMINISTRATOR);
  const authorizedDeptIds = await getAuthorizedDepartmentIds(approver);

  if (authorizedDeptIds !== null && authorizedDeptIds.length === 0) {
    return ok({
      requests: [],
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 0,
    });
  }

  const scopeFilter = buildScopeFilter(authorizedDeptIds, approver);
  const { searchParams } = new URL(request.url);

  const status = searchParams.get('status');
  const department = searchParams.get('department');
  const category = searchParams.get('category');
  const requesterRole = searchParams.get('requesterRole');
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  const overdue = searchParams.get('overdue');
  const unassigned = searchParams.get('unassigned');
  const search = searchParams.get('search');
  const sortBy = searchParams.get('sortBy') || 'createdAt';
  const sortOrder = searchParams.get('sortOrder') || 'desc';
  const pageNum = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '10', 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  const where: any = {
    AND: [scopeFilter],
  };

  if (status && status !== 'ALL') {
    where.AND.push({ status: status as BookingStatus });
  } else if (!status) {
    where.AND.push({ status: BookingStatus.PENDING });
  }

  if (department) {
    where.AND.push({
      OR: [
        { departmentId: String(department) },
        { departmentRefId: String(department) },
        { departmentRef: { name: { contains: String(department), mode: 'insensitive' } } },
        { departmentRef: { code: { equals: String(department), mode: 'insensitive' } } },
        { resource: { department: { contains: String(department), mode: 'insensitive' } } },
      ],
    });
  }

  if (category) {
    where.AND.push({
      resource: { category: category as ResourceCategory },
    });
  }

  if (requesterRole) {
    where.AND.push({
      user: { role: requesterRole as Role },
    });
  }

  if (from || to) {
    const dateFilter: any = {};
    if (from) dateFilter.gte = new Date(from);
    if (to) dateFilter.lte = new Date(to);
    where.AND.push({ startTime: dateFilter });
  }

  if (overdue === 'true') {
    where.AND.push({
      slaDueAt: { lt: new Date() },
      status: BookingStatus.PENDING,
    });
  }

  if (search && search.trim() !== '') {
    const query = search.trim();
    where.AND.push({
      OR: [
        { bookingNumber: { contains: query, mode: 'insensitive' } },
        { user: { name: { contains: query, mode: 'insensitive' } } },
        { user: { email: { contains: query, mode: 'insensitive' } } },
        { user: { regNo: { contains: query, mode: 'insensitive' } } },
        { resource: { name: { contains: query, mode: 'insensitive' } } },
      ],
    });
  }

  const orderDirection = sortOrder.toLowerCase() === 'asc' ? 'asc' : 'desc';
  let orderBy: any = { createdAt: orderDirection };
  if (sortBy === 'priority') {
    orderBy = { priority: orderDirection };
  } else if (sortBy === 'slaDueAt') {
    orderBy = { slaDueAt: orderDirection };
  } else if (sortBy === 'startTime') {
    orderBy = { startTime: orderDirection };
  }

  const [total, rawBookings] = await Promise.all([
    prisma.booking.count({ where }),
    prisma.booking.findMany({
      where,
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
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy,
      skip,
      take: limitNum,
    }),
  ]);

  const requests = await Promise.all(rawBookings.map((b) => enrichBooking(b)));

  if (unassigned === 'true' && approver.role === Role.ADMINISTRATOR) {
    const filteredRequests = requests.filter((r: any) => r.routingScope === 'UNASSIGNED');
    return ok({
      requests: filteredRequests,
      total: filteredRequests.length,
      page: 1,
      limit: limitNum,
      totalPages: Math.ceil(filteredRequests.length / limitNum),
    });
  }

  return ok({
    requests,
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum),
  });
});
