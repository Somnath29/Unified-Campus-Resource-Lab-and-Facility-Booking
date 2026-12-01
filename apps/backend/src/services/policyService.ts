// src/services/policyService.ts
import { PrismaClient, User, DepartmentPolicy, Booking } from "@prisma/client";
import { auditLog } from "./auditLog";
import { z } from "zod";

const prisma = new PrismaClient() as any;

/**
 * Structured policy decision returned to UI for explanation.
 */
export interface PolicyDecision {
  allowed: boolean;
  requiresApproval: boolean;
  reasons: string[];
  isAutoApproved?: boolean;
}

/**
 * No-show penalty configuration (stored in policy or use defaults).
 */
export interface NoShowPenaltyConfig {
  threshold: number; // N no-shows trigger penalty
  blockDays: number; // M days to block
}

/**
 * Get the ISO week number and start date for a given date.
 */
function getISOWeekInfo(date: Date): { weekStart: Date; weekEnd: Date } {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Adjust when day is Sunday
  const weekStart = new Date(d.setDate(diff));
  weekStart.setHours(0, 0, 0, 0);

  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  return { weekStart, weekEnd };
}

/**
 * Calculate hours used by a user in the ISO week containing startTime.
 * Properly handles bookings that cross week boundaries.
 * Excludes the original booking if modifying.
 */
async function getHoursUsedThisWeek(
  userId: string,
  startTime: Date,
  excludeBookingId?: string
): Promise<number> {
  const { weekStart, weekEnd } = getISOWeekInfo(startTime);

  const bookings = await prisma.booking.findMany({
    where: {
      userId,
      // Bookings that overlap with this week
      startTime: { lt: weekEnd },
      endTime: { gt: weekStart },
      status: { in: ["PENDING", "APPROVED", "CONFIRMED", "CHECKED_IN"] },
      ...(excludeBookingId && { NOT: { id: excludeBookingId } }),
    },
  });

  return bookings.reduce((total: number, b: any) => {
    // Calculate only the hours that fall within this week
    const bookingStart = Math.max(b.startTime.getTime(), weekStart.getTime());
    const bookingEnd = Math.min(b.endTime.getTime(), weekEnd.getTime());
    const hours = (bookingEnd - bookingStart) / (1000 * 60 * 60);
    return total + hours;
  }, 0);
}

/**
 * Get the no-show count for a user in the given period and the most recent no-show.
 * Uses proper database count instead of fetching all records.
 */
async function getNoShowInfo(userId: string, days: number = 30) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);

  // Get total count
  const count = await prisma.booking.count({
    where: {
      userId,
      status: "NO_SHOW",
      updatedAt: { gte: cutoffDate },
    },
  });

  // Get most recent no-show for time calculations
  const lastNoShow = await prisma.booking.findFirst({
    where: {
      userId,
      status: "NO_SHOW",
      updatedAt: { gte: cutoffDate },
    },
    orderBy: { updatedAt: "desc" },
  });

  return {
    count,
    lastNoShow: lastNoShow || null,
  };
}

/**
 * Check if a booking overlaps with any blackout periods.
 */
async function checkBlackoutPeriods(resourceId: string, startTime: Date, endTime: Date): Promise<string | null> {
  // Check resource-specific and campus-wide blackouts
  const blackout = await (prisma as any).blackoutPeriod.findFirst({
    where: {
      OR: [
        { resourceId }, // Resource-specific
        { resourceId: null }, // Campus-wide
      ],
      // Blackout overlaps with booking (using correct field names: startsAt, endsAt)
      startsAt: { lt: endTime },
      endsAt: { gt: startTime },
    },
  });

  if (blackout) {
    return `Booking overlaps with blackout period: ${blackout.reason}`;
  }
  return null;
}

/**
 * Policy validation schema.
 */
export const policyUpdateSchema = z.object({
  maxAdvanceDays: z.number().int().positive().optional(),
  maxBookingHoursPerWeek: z.number().int().positive().optional(),
  autoApproveStudentHours: z.number().int().nonnegative().optional(),
  requireFacultyEndorsement: z.boolean().optional(),
  autoReleaseMinutes: z.number().int().positive().optional(),
  approvalSlaHours: z.number().int().positive().optional(),
  escalateToRole: z.enum(["STUDENT", "FACULTY", "DEPARTMENT_APPROVER", "ADMINISTRATOR"]).optional(),
  noShowThreshold: z.number().int().positive().optional(),
  noShowBlockDays: z.number().int().positive().optional(),
});

/**
 * Evaluate all policy rules for a booking request.
 * Returns a decision with allowed status and reasons for any rejection/approval requirement.
 */
export async function evaluatePolicy(
  user: User,
  resourceId: string,
  startTime: Date,
  endTime: Date,
  options?: {
    isModification?: boolean;
    originalBookingId?: string;
  }
): Promise<PolicyDecision> {
  const reasons: string[] = [];
  const startDateTime = new Date(startTime);
  const endDateTime = new Date(endTime);

  // Get the user's department policy
  // If user has no department, use a permissive default
  let policy: any = null;
  
  if (user.departmentId) {
    policy = await prisma.departmentPolicy.findUnique({
      where: { departmentId: user.departmentId },
    });
  }

  // If no policy found and user has a department, it's a new department - create default
  if (!policy && user.departmentId) {
    policy = await prisma.departmentPolicy.create({
      data: { departmentId: user.departmentId },
    });
  }

  // If still no policy (user has no department), use defaults
  if (!policy) {
    policy = {
      maxAdvanceDays: 30,
      maxBookingHoursPerWeek: 20,
      autoApproveStudentHours: 2,
      requireFacultyEndorsement: true,
      noShowThreshold: 3,
      noShowBlockDays: 7,
    };
  }

  // 1. Check no-show penalty
  const noShowThreshold = (policy as any).noShowThreshold || 3;
  const noShowBlockDays = (policy as any).noShowBlockDays || 7;
  const noShowInfo = await getNoShowInfo(user.id);

  if (noShowInfo.count >= noShowThreshold && noShowInfo.lastNoShow) {
    const daysAgo = Math.floor(
      (new Date().getTime() - noShowInfo.lastNoShow.updatedAt.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (daysAgo < noShowBlockDays) {
      return {
        allowed: false,
        requiresApproval: false,
        reasons: [
          `No-show penalty active: blocked for ${noShowBlockDays - daysAgo} more day${noShowBlockDays - daysAgo !== 1 ? "s" : ""} (${noShowInfo.count} no-shows in 30 days)`,
        ],
      };
    }
  }

  // 2. Check advance booking window
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const startDate = new Date(startDateTime);
  startDate.setHours(0, 0, 0, 0);
  const daysAdvance = Math.floor((startDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  if (daysAdvance > policy.maxAdvanceDays) {
    reasons.push(
      `Booking is ${daysAdvance} days in advance, exceeds limit of ${policy.maxAdvanceDays} days`
    );
  }

  // 3. Check weekly quota (per ISO week)
  const hoursUsed = await getHoursUsedThisWeek(user.id, startDateTime, options?.originalBookingId);
  const durationHours = (endDateTime.getTime() - startDateTime.getTime()) / (1000 * 60 * 60);

  if (hoursUsed + durationHours > policy.maxBookingHoursPerWeek) {
    reasons.push(
      `Weekly quota exceeded: ${hoursUsed.toFixed(1)}h + ${durationHours.toFixed(1)}h = ${(hoursUsed + durationHours).toFixed(1)}h > ${policy.maxBookingHoursPerWeek}h limit`
    );
  }

  // 4. Check blackout periods
  const blackoutReason = await checkBlackoutPeriods(resourceId, startDateTime, endDateTime);
  if (blackoutReason) {
    reasons.push(blackoutReason);
  }

  // 5. Determine if auto-approved or requires approval
  let requiresApproval = false;
  let isAutoApproved = false;

  // Auto-approve short student bookings if no violations
  if (user.role === "STUDENT" && durationHours <= policy.autoApproveStudentHours && reasons.length === 0) {
    isAutoApproved = true;
  }

  // Faculty bookings require endorsement
  if (user.role === "FACULTY" && policy.requireFacultyEndorsement) {
    requiresApproval = true;
    if (reasons.length === 0) {
      reasons.push("Faculty booking requires endorsement");
    }
  }

  // If there are reasons (violations), block entirely; don't auto-approve
  const allowed = reasons.length === 0;

  return {
    allowed,
    requiresApproval: requiresApproval && allowed, // Only require approval if allowed
    reasons,
    isAutoApproved: isAutoApproved && allowed,
  };
}

/**
 * Update policy for a department with audit logging.
 */
export async function updateDepartmentPolicy(
  departmentId: string,
  updates: Partial<DepartmentPolicy>,
  actorId?: string
) {
  const before = await prisma.departmentPolicy.findUnique({
    where: { departmentId },
  });

  const policy = await prisma.departmentPolicy.upsert({
    where: { departmentId },
    update: updates,
    create: { departmentId, ...updates },
  });

  if (actorId) {
    await auditLog({
      actorId,
      action: "POLICY_UPDATE",
      entityId: departmentId,
      entityType: "DEPARTMENT_POLICY",
      before,
      after: policy,
    });
  }

  return policy;
}

/**
 * Get policy for a department.
 */
export async function getDepartmentPolicy(departmentId: string): Promise<DepartmentPolicy | null> {
  return prisma.departmentPolicy.findUnique({
    where: { departmentId },
  });
}
