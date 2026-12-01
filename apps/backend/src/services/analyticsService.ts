// src/services/analyticsService.ts
import { PrismaClient } from "@prisma/client";
import { auditLog } from "./auditLog";

const prisma = new PrismaClient();

// In-memory cache for analytics results
interface CacheKey {
  key: string;
  timestamp: number;
  data: any;
}

const analyticsCache = new Map<string, CacheKey>();
const CACHE_TTL_MS = 60 * 1000; // 60 seconds

function getCacheKey(filters: AnalyticsFilters): string {
  return `analytics:${JSON.stringify(filters)}`;
}

function getCachedAnalytics(filters: AnalyticsFilters): any | null {
  const key = getCacheKey(filters);
  const cached = analyticsCache.get(key);
  
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }
  
  // Expired, remove it
  analyticsCache.delete(key);
  return null;
}

function setCachedAnalytics(filters: AnalyticsFilters, data: any): void {
  const key = getCacheKey(filters);
  analyticsCache.set(key, {
    key,
    timestamp: Date.now(),
    data
  });
}

export interface AnalyticsFilters {
  startDate?: Date;
  endDate?: Date;
  departmentId?: string;
  category?: string;
}

/**
 * Calculate utilisation (booked hours / genuinely available hours)
 * Excludes maintenance windows, timetable slots, and invalid bookings
 */
export async function calculateUtilisation(filters: AnalyticsFilters) {
  const where: any = {
    status: { in: ["CONFIRMED", "CHECKED_IN", "COMPLETED"] }
  };
  
  if (filters.startDate) where.startTime = { gte: filters.startDate };
  if (filters.endDate) where.endTime = { lte: filters.endDate };
  if (filters.category) where.resource = { category: filters.category };
  if (filters.departmentId) where.resource = { departmentId: filters.departmentId };

  const bookings = await prisma.booking.findMany({
    where,
    select: { startTime: true, endTime: true, resourceId: true }
  });

  // Calculate total booked hours
  const totalBookedHours = bookings.reduce((sum, b) => {
    const hours = (b.endTime.getTime() - b.startTime.getTime()) / (1000 * 60 * 60);
    return sum + hours;
  }, 0);

  // Get resources for available hours calculation
  const resourceWhere: any = { deletedAt: null };
  if (filters.departmentId) resourceWhere.departmentId = filters.departmentId;
  if (filters.category) resourceWhere.category = filters.category;

  const resources = await prisma.resource.findMany({
    where: resourceWhere,
    include: {
      maintenanceWindows: true,
      timetableSlots: { where: { validTo: null } }
    }
  });

  // Calculate genuinely available hours
  // For each resource, subtract maintenance + timetable hours
  let totalAvailableHours = 0;

  for (const resource of resources) {
    // Base: 24 hours per day over the date range
    const daysInRange = filters.startDate && filters.endDate
      ? Math.ceil((filters.endDate.getTime() - filters.startDate.getTime()) / (1000 * 60 * 60 * 24))
      : 30; // Default to 30 days
    
    let baseHours = daysInRange * 24;

    // Subtract maintenance windows
    for (const maint of resource.maintenanceWindows) {
      if (filters.startDate && maint.endTime < filters.startDate) continue;
      if (filters.endDate && maint.startTime > filters.endDate) continue;
      
      const start = Math.max(maint.startTime.getTime(), filters.startDate?.getTime() || 0);
      const end = Math.min(maint.endTime.getTime(), filters.endDate?.getTime() || Date.now());
      const hours = (end - start) / (1000 * 60 * 60);
      baseHours -= hours;
    }

    // Subtract timetable slots (recurring every week)
    const weeksInRange = Math.ceil(daysInRange / 7);
    for (const slot of resource.timetableSlots) {
      const slotHours = (slot.endTime.getTime() - slot.startTime.getTime()) / (1000 * 60 * 60);
      baseHours -= slotHours * weeksInRange;
    }

    totalAvailableHours += Math.max(0, baseHours);
  }

  const utilisation = totalAvailableHours > 0
    ? (totalBookedHours / totalAvailableHours) * 100
    : 0;

  return {
    bookedHours: Math.round(totalBookedHours * 100) / 100,
    availableHours: Math.round(totalAvailableHours * 100) / 100,
    utilisation: Math.round(utilisation * 100) / 100,
    resourceCount: resources.length
  };
}

/**
 * Calculate no-show rate
 */
export async function calculateNoShowRate(filters: AnalyticsFilters) {
  const where: any = {
    status: { in: ["CHECKED_IN", "NO_SHOW", "COMPLETED"] }
  };

  if (filters.startDate) where.startTime = { gte: filters.startDate };
  if (filters.endDate) where.endTime = { lte: filters.endDate };
  if (filters.category) where.resource = { category: filters.category };
  if (filters.departmentId) where.resource = { departmentId: filters.departmentId };

  const [total, noShows] = await Promise.all([
    prisma.booking.count({ where }),
    prisma.booking.count({ where: { ...where, status: "NO_SHOW" } })
  ]);

  return {
    total,
    noShows,
    rate: total > 0 ? Math.round((noShows / total) * 10000) / 100 : 0
  };
}

/**
 * Get peak-hour heatmap (bookings per hour of day, 0-23)
 */
export async function getPeakHourHeatmap(filters: AnalyticsFilters) {
  const where: any = {
    status: { in: ["CONFIRMED", "CHECKED_IN", "COMPLETED"] }
  };

  if (filters.startDate) where.startTime = { gte: filters.startDate };
  if (filters.endDate) where.endTime = { lte: filters.endDate };
  if (filters.category) where.resource = { category: filters.category };
  if (filters.departmentId) where.resource = { departmentId: filters.departmentId };

  const bookings = await prisma.booking.findMany({
    where,
    select: { startTime: true, endTime: true }
  });

  // Create heatmap: hour of day → booking count
  const heatmap: Record<number, number> = {};
  for (let h = 0; h < 24; h++) {
    heatmap[h] = 0;
  }

  for (const booking of bookings) {
    const startHour = booking.startTime.getHours();
    const endHour = booking.endTime.getHours();

    for (let h = startHour; h < endHour; h++) {
      heatmap[h]++;
    }
  }

  return Object.entries(heatmap).map(([hour, count]) => ({
    hour: parseInt(hour),
    bookings: count
  }));
}

/**
 * Find idle resources (unused for a threshold)
 */
export async function findIdleResources(filters: AnalyticsFilters, thresholdDays: number = 7) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - thresholdDays);

  const where: any = {
    deletedAt: null
  };

  if (filters.departmentId) where.departmentId = filters.departmentId;
  if (filters.category) where.category = filters.category;

  const resources = await prisma.resource.findMany({
    where,
    include: {
      bookings: {
        where: {
          startTime: { gte: cutoff },
          status: { in: ["CONFIRMED", "CHECKED_IN", "COMPLETED"] }
        },
        select: { id: true }
      }
    }
  });

  return resources
    .filter(r => r.bookings.length === 0)
    .map(r => ({
      id: r.id,
      name: r.name,
      category: r.category,
      departmentId: r.departmentId,
      lastActivityDays: thresholdDays
    }));
}

/**
 * Get top-performing resources (most booked)
 */
export async function getTopResources(filters: AnalyticsFilters, limit: number = 10) {
  const where: any = {
    status: { in: ["CONFIRMED", "CHECKED_IN", "COMPLETED"] }
  };

  if (filters.startDate) where.startTime = { gte: filters.startDate };
  if (filters.endDate) where.endTime = { lte: filters.endDate };
  if (filters.category) where.resource = { category: filters.category };
  if (filters.departmentId) where.resource = { departmentId: filters.departmentId };

  // Get booking counts per resource
  const bookings = await prisma.booking.findMany({
    where,
    select: { resourceId: true }
  });

  const resourceCounts: Record<string, number> = {};
  for (const booking of bookings) {
    resourceCounts[booking.resourceId] = (resourceCounts[booking.resourceId] || 0) + 1;
  }

  const topResourceIds = Object.entries(resourceCounts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, limit)
    .map(([id]) => id);

  const resources = await prisma.resource.findMany({
    where: { id: { in: topResourceIds } }
  });

  const resourceMap = new Map(resources.map(r => [r.id, r]));

  return topResourceIds.map(id => {
    const resource = resourceMap.get(id);
    return {
      resourceId: id,
      resourceName: resource?.name || "Unknown",
      bookingCount: resourceCounts[id],
      category: resource?.category,
      departmentId: resource?.departmentId
    };
  });
}

/**
 * Get bottom-performing resources (least booked)
 */
export async function getBottomResources(filters: AnalyticsFilters, limit: number = 10) {
  const where: any = { deletedAt: null };

  if (filters.departmentId) where.departmentId = filters.departmentId;
  if (filters.category) where.category = filters.category;

  const resources = await prisma.resource.findMany({
    where,
    include: {
      bookings: {
        where: {
          status: { in: ["CONFIRMED", "CHECKED_IN", "COMPLETED"] },
          ...(filters.startDate && { startTime: { gte: filters.startDate } }),
          ...(filters.endDate && { endTime: { lte: filters.endDate } })
        },
        select: { id: true }
      }
    }
  });

  return resources
    .map(r => ({
      resourceId: r.id,
      resourceName: r.name,
      bookingCount: r.bookings.length,
      category: r.category,
      departmentId: r.departmentId
    }))
    .sort((a, b) => a.bookingCount - b.bookingCount)
    .slice(0, limit);
}

/**
 * Get quota usage by department
 */
export async function getQuotaUsageByDepartment(filters: AnalyticsFilters) {
  const where: any = {
    status: { in: ["CONFIRMED", "CHECKED_IN", "COMPLETED"] }
  };

  if (filters.startDate) where.startTime = { gte: filters.startDate };
  if (filters.endDate) where.endTime = { lte: filters.endDate };
  if (filters.departmentId) where.resource = { departmentId: filters.departmentId };

  const bookings = await prisma.booking.findMany({
    where,
    include: { resource: { select: { departmentId: true } } }
  });

  const deptNames: Record<string, string> = {
    "UNASSIGNED": "Unassigned"
  };

  const quotaByDept: Record<string, { hoursBooked: number; quotaLimit?: number }> = {};

  for (const booking of bookings) {
    const deptId = booking.resource.departmentId || "UNASSIGNED";
    if (!quotaByDept[deptId]) {
      quotaByDept[deptId] = { hoursBooked: 0 };
    }
    
    const hours = (booking.endTime.getTime() - booking.startTime.getTime()) / (1000 * 60 * 60);
    quotaByDept[deptId].hoursBooked += hours;
  }

  return Object.entries(quotaByDept).map(([deptId, data]) => {
    return {
      departmentId: deptId,
      departmentName: deptNames[deptId] || deptId,
      hoursBooked: Math.round(data.hoursBooked * 100) / 100,
      quotaLimit: data.quotaLimit
    };
  });
}

/**
 * Get comprehensive analytics summary
 */
export async function getAnalyticsSummary(filters: AnalyticsFilters) {
  // Check cache first
  const cached = getCachedAnalytics(filters);
  if (cached) {
    return cached;
  }

  const [utilisation, noShowRate, heatmap, idleResources, topResources, bottomResources, quotaUsage] = await Promise.all([
    calculateUtilisation(filters),
    calculateNoShowRate(filters),
    getPeakHourHeatmap(filters),
    findIdleResources(filters),
    getTopResources(filters, 10),
    getBottomResources(filters, 10),
    getQuotaUsageByDepartment(filters)
  ]);

  const summary = {
    filters,
    generatedAt: new Date(),
    utilisation,
    noShowRate,
    peakHours: heatmap,
    idleResources,
    topResources,
    bottomResources,
    quotaUsage
  };

  // Cache the result
  setCachedAnalytics(filters, summary);

  return summary;
}

/**
 * Clear analytics cache (useful when data changes)
 */
export function clearAnalyticsCache(): void {
  analyticsCache.clear();
}
