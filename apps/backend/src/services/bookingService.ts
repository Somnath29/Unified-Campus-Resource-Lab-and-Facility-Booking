// src/services/bookingService.ts
import { PrismaClient, BookingStatus } from "@prisma/client";
import { Request, Response, NextFunction } from "express";
import { auditLog } from "./auditLog";
import { evaluatePolicy } from "./policyService";
import { z } from "zod";

const prisma = new PrismaClient();

const createBookingSchema = z.object({
  resourceId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
});

const updateBookingStatusSchema = z.object({
  status: z.enum([
    "APPROVED",
    "REJECTED",
    "CANCELLED",
    "CHECKED_IN",
    "NO_SHOW",
    "COMPLETED",
  ]),
});

/**
 * Create a new booking.
 * Policy evaluation and resource availability checks happen before this handler.
 */
export async function createBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const data = createBookingSchema.parse(req.body);
    const userId = (req as any).user?.sub;
    if (!userId) return res.status(401).json({ error: "Unauthenticated" });

    // Get user for policy evaluation
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ error: "User not found" });

    // 1. Evaluate policy
    const policyDecision = await evaluatePolicy(user, data.resourceId, new Date(data.startTime), new Date(data.endTime));

    if (!policyDecision.allowed) {
      return res.status(400).json({
        error: "Booking violates policy",
        details: {
          allowed: false,
          requiresApproval: false,
          reasons: policyDecision.reasons,
        },
      });
    }

    // 2. Check for overlapping bookings on the same resource
    const overlap = await prisma.booking.findFirst({
      where: {
        resourceId: data.resourceId,
        status: { notIn: ["CANCELLED", "REJECTED", "NO_SHOW", "COMPLETED"] },
        startTime: { lt: new Date(data.endTime) },
        endTime: { gt: new Date(data.startTime) },
      },
    });
    if (overlap) {
      return res.status(409).json({ error: "Time slot conflicts with an existing booking" });
    }

    // 3. Create booking with appropriate initial status
    const initialStatus = policyDecision.isAutoApproved ? "APPROVED" : "PENDING";

    const booking = await prisma.booking.create({
      data: {
        userId,
        resourceId: data.resourceId,
        title: data.title,
        description: data.description,
        startTime: new Date(data.startTime),
        endTime: new Date(data.endTime),
        status: initialStatus,
      },
    });

    await auditLog({
      actorId: userId,
      action: "BOOKING_CREATE",
      entityId: booking.id,
      entityType: "BOOKING",
      after: {
        ...booking,
        policyDecision,
      },
    });

    return res.status(201).json({
      booking,
      policyDecision: {
        ...policyDecision,
        appliedStatus: initialStatus,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * List bookings for the authenticated user.
 */
export async function listMyBookings(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).user?.sub;
    if (!userId) return res.status(401).json({ error: "Unauthenticated" });

    const bookings = await prisma.booking.findMany({
      where: { userId },
    });
    return res.json(bookings);
  } catch (err) {
    next(err);
  }
}

/**
 * Get a single booking by ID (owner or admin).
 */
export async function getBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const userId = (req as any).user?.sub;
    const role = (req as any).user?.role;

    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) return res.status(404).json({ error: "Booking not found" });

    // Only owner or admin/approver can view
    if (booking.userId !== userId && role !== "ADMINISTRATOR" && role !== "DEPARTMENT_APPROVER") {
      return res.status(403).json({ error: "Forbidden" });
    }
    return res.json(booking);
  } catch (err) {
    next(err);
  }
}

/**
 * Cancel a booking (owner only, must be PENDING or APPROVED).
 */
export async function cancelBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const userId = (req as any).user?.sub;

    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    if (booking.userId !== userId) return res.status(403).json({ error: "Forbidden" });
    if (!["PENDING", "APPROVED", "CONFIRMED"].includes(booking.status)) {
      return res.status(400).json({ error: "Cannot cancel a booking in this state" });
    }

    const updated = await prisma.booking.update({
      where: { id },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });

    await auditLog({
      actorId: userId,
      action: "BOOKING_CANCEL",
      entityId: id,
      entityType: "BOOKING",
      before: booking,
      after: updated,
    });

    return res.json(updated);
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: list all bookings with optional filters.
 */
export async function listAllBookings(req: Request, res: Response, next: NextFunction) {
  try {
    const { resourceId, status, userId } = req.query as any;
    const where: any = {};
    if (resourceId) where.resourceId = resourceId;
    if (status) where.status = status;
    if (userId) where.userId = userId;

    const bookings = await prisma.booking.findMany({ where });
    return res.json(bookings);
  } catch (err) {
    next(err);
  }
}

/**
 * Admin/Approver: update booking status (approve, reject, check-in, no-show, complete).
 * Re-evaluates policy if modifying resource/time.
 */
export async function updateBookingStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const actorId = (req as any).user?.sub;
    const { status, startTime, endTime, resourceId } = req.body;

    // Validate new status if provided
    if (status && updateBookingStatusSchema.pick({ status: true }).safeParse({ status }).error) {
      return res.status(400).json({ error: "Invalid status" });
    }

    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) return res.status(404).json({ error: "Booking not found" });

    // If modifying time/resource, re-evaluate policy
    if (startTime || endTime || resourceId) {
      const user = await prisma.user.findUnique({ where: { id: booking.userId } });
      if (!user) return res.status(404).json({ error: "User not found" });

      const newStartTime = startTime ? new Date(startTime) : booking.startTime;
      const newEndTime = endTime ? new Date(endTime) : booking.endTime;
      const newResourceId = resourceId || booking.resourceId;

      const policyDecision = await evaluatePolicy(user, newResourceId, newStartTime, newEndTime, {
        isModification: true,
        originalBookingId: id,
      });

      if (!policyDecision.allowed) {
        return res.status(400).json({
          error: "Modified booking violates policy",
          details: {
            allowed: false,
            reasons: policyDecision.reasons,
          },
        });
      }

      // Update the booking
      const updated = await prisma.booking.update({
        where: { id },
        data: {
          startTime: newStartTime,
          endTime: newEndTime,
          resourceId: newResourceId,
        },
      });

      await auditLog({
        actorId,
        action: "BOOKING_MODIFY",
        entityId: id,
        entityType: "BOOKING",
        before: booking,
        after: { ...updated, policyDecision },
      });

      return res.json({ booking: updated, policyDecision });
    }

    // Status-only update
    if (!status) {
      return res.status(400).json({ error: "No status provided" });
    }

    // State transition validation
    const validTransitions: Record<string, string[]> = {
      PENDING: ["APPROVED", "REJECTED"],
      APPROVED: ["CONFIRMED", "CANCELLED", "CHECKED_IN"],
      CONFIRMED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
      CHECKED_IN: ["COMPLETED"],
    };

    const allowed = validTransitions[booking.status] ?? [];
    if (!allowed.includes(status)) {
      return res.status(400).json({
        error: `Cannot transition from ${booking.status} to ${status}`,
      });
    }

    const data: any = { status };
    if (status === "CHECKED_IN") data.checkedInAt = new Date();
    if (status === "CANCELLED") data.cancelledAt = new Date();

    const updated = await prisma.booking.update({ where: { id }, data });

    await auditLog({
      actorId,
      action: `BOOKING_${status}`,
      entityId: id,
      entityType: "BOOKING",
      before: booking,
      after: updated,
    });

    return res.json(updated);
  } catch (err) {
    next(err);
  }
}
