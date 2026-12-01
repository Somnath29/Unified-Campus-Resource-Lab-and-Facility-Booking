// src/routes/adminAnalytics.ts
import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";
import { authenticateToken } from "../middleware/authenticateToken";
import {
  getAnalyticsSummary,
  clearAnalyticsCache,
  AnalyticsFilters,
  calculateUtilisation,
  calculateNoShowRate,
  getPeakHourHeatmap,
  findIdleResources,
  getTopResources,
  getBottomResources,
  getQuotaUsageByDepartment
} from "../services/analyticsService";
import { auditLog } from "../services/auditLog";

const router = Router();
const prisma = new PrismaClient();

// Middleware to ensure admin-only access
const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
  const user = (req as any).user;
  if (user?.role !== "ADMINISTRATOR") {
    return res.status(403).json({ error: "Forbidden" });
  }
  next();
};

const analyticsQuerySchema = z.object({
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  departmentId: z.string().optional(),
  category: z.string().optional(),
  page: z.string().optional(),
  pageSize: z.string().optional(),
});

function buildFilters(query: any): AnalyticsFilters {
  return {
    startDate: query.startDate ? new Date(query.startDate) : undefined,
    endDate: query.endDate ? new Date(query.endDate) : undefined,
    departmentId: query.departmentId,
    category: query.category
  };
}

/**
 * Audit-log filters are free text from the admin console: an actor id, name or
 * email, a partial action name, a partial entity type and an optional date range.
 * A date-only end bound is treated as the end of that day.
 */
function buildAuditWhere(query: any) {
  const { actor, action, entity, startDate, endDate } = query;

  const where: any = {};
  if (actor) {
    where.OR = [
      { actorId: actor },
      { actor: { email: { contains: actor, mode: "insensitive" } } },
      { actor: { firstName: { contains: actor, mode: "insensitive" } } },
      { actor: { lastName: { contains: actor, mode: "insensitive" } } },
    ];
  }
  if (action) where.action = { contains: action, mode: "insensitive" };
  if (entity) where.entityType = { contains: entity, mode: "insensitive" };

  if (startDate || endDate) {
    where.createdAt = {};
    if (startDate) where.createdAt.gte = new Date(startDate as string);
    if (endDate) {
      const end = new Date(endDate as string);
      if (end.getHours() === 0 && end.getMinutes() === 0 && end.getSeconds() === 0) {
        end.setHours(23, 59, 59, 999);
      }
      where.createdAt.lte = end;
    }
  }

  return where;
}

/**
 * GET /api/admin/analytics
 * Get comprehensive analytics summary with all reports
 */
router.get(
  "/",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = analyticsQuerySchema.parse(req.query);
      const filters = buildFilters(query);

      const summary = await getAnalyticsSummary(filters);

      res.json(summary);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/admin/analytics/utilisation
 * Get utilisation report
 */
router.get(
  "/utilisation",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = analyticsQuerySchema.parse(req.query);
      const filters = buildFilters(query);

      const utilisation = await calculateUtilisation(filters);

      res.json(utilisation);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/admin/analytics/no-show-rate
 * Get no-show rate report
 */
router.get(
  "/no-show-rate",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = analyticsQuerySchema.parse(req.query);
      const filters = buildFilters(query);

      const noShowRate = await calculateNoShowRate(filters);

      res.json(noShowRate);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/admin/analytics/peak-hours
 * Get peak-hour heatmap
 */
router.get(
  "/peak-hours",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = analyticsQuerySchema.parse(req.query);
      const filters = buildFilters(query);

      const heatmap = await getPeakHourHeatmap(filters);

      res.json({ data: heatmap });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/admin/analytics/idle-resources
 * Get idle resources
 */
router.get(
  "/idle-resources",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { thresholdDays = "7", ...analyticsQuery } = req.query;
      const query = analyticsQuerySchema.parse(analyticsQuery);
      const filters = buildFilters(query);

      const idleResources = await findIdleResources(filters, parseInt(thresholdDays as string));

      res.json({ data: idleResources, count: idleResources.length });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/admin/analytics/top-resources
 * Get top-performing resources
 */
router.get(
  "/top-resources",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { limit = "10", ...analyticsQuery } = req.query;
      const query = analyticsQuerySchema.parse(analyticsQuery);
      const filters = buildFilters(query);

      const topResources = await getTopResources(filters, parseInt(limit as string));

      res.json({ data: topResources });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/admin/analytics/bottom-resources
 * Get bottom-performing resources
 */
router.get(
  "/bottom-resources",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { limit = "10", ...analyticsQuery } = req.query;
      const query = analyticsQuerySchema.parse(analyticsQuery);
      const filters = buildFilters(query);

      const bottomResources = await getBottomResources(filters, parseInt(limit as string));

      res.json({ data: bottomResources });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/admin/analytics/quota-usage
 * Get quota usage by department
 */
router.get(
  "/quota-usage",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = analyticsQuerySchema.parse(req.query);
      const filters = buildFilters(query);

      const quotaUsage = await getQuotaUsageByDepartment(filters);

      res.json({ data: quotaUsage });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/admin/analytics/csv
 * Export analytics summary as CSV
 */
router.get(
  "/csv",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = analyticsQuerySchema.parse(req.query);
      const filters = buildFilters(query);

      const summary = await getAnalyticsSummary(filters);

      // Build CSV
      const rows: string[] = [];
      rows.push("Campus Booking Platform - Analytics Report");
      rows.push(`Generated: ${new Date().toISOString()}`);
      rows.push("");

      // Utilisation section
      rows.push("UTILISATION");
      rows.push(`Booked Hours,Available Hours,Utilisation %,Resources`);
      rows.push(`${summary.utilisation.bookedHours},${summary.utilisation.availableHours},${summary.utilisation.utilisation},${summary.utilisation.resourceCount}`);
      rows.push("");

      // No-show section
      rows.push("NO-SHOW RATE");
      rows.push(`Total Bookings,No-Shows,Rate %`);
      rows.push(`${summary.noShowRate.total},${summary.noShowRate.noShows},${summary.noShowRate.rate}`);
      rows.push("");

      // Peak hours
      rows.push("PEAK HOURS");
      rows.push(`Hour,Bookings`);
      summary.peakHours.forEach((h: any) => {
        rows.push(`${h.hour},${h.bookings}`);
      });
      rows.push("");

      // Idle resources
      rows.push("IDLE RESOURCES");
      rows.push(`Resource Name,Category,Department ID,Inactive Days`);
      summary.idleResources.forEach((r: any) => {
        rows.push(`"${r.name}","${r.category}","${r.departmentId}",${r.lastActivityDays}`);
      });
      rows.push("");

      // Top resources
      rows.push("TOP RESOURCES");
      rows.push(`Resource Name,Booking Count,Category,Department ID`);
      summary.topResources.forEach((r: any) => {
        rows.push(`"${r.resourceName}",${r.bookingCount},"${r.category}","${r.departmentId}"`);
      });
      rows.push("");

      // Bottom resources
      rows.push("BOTTOM RESOURCES");
      rows.push(`Resource Name,Booking Count,Category,Department ID`);
      summary.bottomResources.forEach((r: any) => {
        rows.push(`"${r.resourceName}",${r.bookingCount},"${r.category}","${r.departmentId}"`);
      });
      rows.push("");

      // Quota usage
      rows.push("QUOTA USAGE BY DEPARTMENT");
      rows.push(`Department Name,Hours Booked,Quota Limit`);
      summary.quotaUsage.forEach((q: any) => {
        rows.push(`"${q.departmentName}",${q.hoursBooked},"${q.quotaLimit || 'N/A'}"`);
      });

      const csv = rows.join("\n");

      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", `attachment; filename="analytics-${Date.now()}.csv"`);
      res.send(csv);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/admin/audit-logs
 * Get paginated audit logs with comprehensive filters
 */
router.get(
  "/audit-logs",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { 
        page = "1", 
        pageSize = "50", 
      } = req.query;
      
      const skip = (parseInt(page as string) - 1) * parseInt(pageSize as string);
      const take = parseInt(pageSize as string);

      const where = buildAuditWhere(req.query);

      const [logs, total] = await Promise.all([
        prisma.auditLog.findMany({
          where,
          skip,
          take,
          include: { actor: { select: { id: true, email: true, firstName: true, lastName: true } } },
          orderBy: { createdAt: "desc" },
        }),
        prisma.auditLog.count({ where }),
      ]);

      res.json({
        data: logs,
        total,
        page: parseInt(page as string),
        pageSize: take,
        pages: Math.ceil(total / take),
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/admin/audit-logs/csv
 * Export filtered audit logs as CSV (no pagination limit)
 */
router.get(
  "/audit-logs/csv",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { actor, action, entity, startDate, endDate } = req.query;

      const where = buildAuditWhere(req.query);

      const logs = await prisma.auditLog.findMany({
        where,
        include: { actor: { select: { email: true, firstName: true, lastName: true } } },
        orderBy: { createdAt: "desc" },
      });

      // Build CSV with proper escaping
      const rows: string[] = [];
      rows.push('"ID","Actor Name","Actor Email","Action","Entity Type","Entity ID","Created At","Before","After"');
      
      logs.forEach(log => {
        const actorName = log.actor 
          ? `${log.actor.firstName || ''} ${log.actor.lastName || ''}`.trim() || log.actor.email
          : 'Unknown';
        
        rows.push([
          log.id,
          actorName,
          log.actor?.email || 'Unknown',
          log.action,
          log.entityType,
          log.entityId,
          log.createdAt.toISOString(),
          JSON.stringify(log.before || {}).replace(/"/g, '""'),
          JSON.stringify(log.after || {}).replace(/"/g, '""')
        ].map(cell => `"${cell}"`).join(","));
      });

      const csv = rows.join("\n");

      res.setHeader("Content-Type", "text/csv");
      res.setHeader("Content-Disposition", `attachment; filename="audit-logs-${Date.now()}.csv"`);
      res.send(csv);

      // Log the export action
      const userId = (req as any).user?.sub;
      await auditLog({
        actorId: userId,
        action: "AUDIT_LOG_EXPORT",
        entityId: `${logs.length}-records`,
        entityType: "AUDIT_LOG",
        after: { filters: { actor, action, entity, startDate, endDate }, recordCount: logs.length }
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/admin/analytics/cache/clear
 * Clear analytics cache (admin only, for debugging)
 */
router.post(
  "/cache/clear",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      clearAnalyticsCache();
      
      const userId = (req as any).user?.sub;
      await auditLog({
        actorId: userId,
        action: "ANALYTICS_CACHE_CLEARED",
        entityId: "cache",
        entityType: "ANALYTICS"
      });

      res.json({ message: "Analytics cache cleared" });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
