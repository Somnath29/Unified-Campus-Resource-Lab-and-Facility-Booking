// src/routes/adminPolicy.ts
import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";
import { authenticateToken } from "../middleware/authenticateToken";
import { auditLog } from "../services/auditLog";
import {
  getDepartmentPolicy,
  updateDepartmentPolicy,
  policyUpdateSchema,
} from "../services/policyService";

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

// Defaults used by the "reset" endpoint (keep in sync with the schema defaults)
const DEFAULT_POLICY = {
  maxAdvanceDays: 30,
  maxBookingHoursPerWeek: 20,
  autoApproveStudentHours: 2,
  requireFacultyEndorsement: true,
  autoReleaseMinutes: 60,
  approvalSlaHours: 24,
  noShowThreshold: 3,
  noShowBlockDays: 7,
};

/**
 * Shared create/update handler. Unknown fields (e.g. the client sending the whole
 * entity back) are stripped by the schema.
 */
async function upsertPolicy(req: Request, res: Response, next: NextFunction) {
  try {
    const { departmentId } = req.params;
    const data = policyUpdateSchema.parse(req.body);
    const userId = (req as any).user?.sub;

    // Get old policy for audit
    const oldPolicy = await getDepartmentPolicy(departmentId);

    const policy = await updateDepartmentPolicy(departmentId, data as any);

    await auditLog({
      actorId: userId,
      action: "POLICY_UPDATE",
      entityId: policy.id,
      entityType: "POLICY",
      before: oldPolicy,
      after: policy,
    });

    res.json(policy);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "Validation failed", details: err.errors });
    }
    next(err);
  }
}

/**
 * GET /api/admin/policies/:departmentId
 * Get policy for a department
 */
router.get(
  "/:departmentId",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { departmentId } = req.params;
      const policy = await getDepartmentPolicy(departmentId);
      if (!policy) {
        return res.status(404).json({ error: "Policy not found" });
      }
      res.json(policy);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/admin/policies/:departmentId
 * PUT  /api/admin/policies/:departmentId
 * Create or update policy for a department
 */
router.post("/:departmentId", authenticateToken, requireAdmin, upsertPolicy);
router.put("/:departmentId", authenticateToken, requireAdmin, upsertPolicy);

/**
 * POST /api/admin/policies/:departmentId/reset
 * Reset a department policy to the platform defaults
 */
router.post(
  "/:departmentId/reset",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { departmentId } = req.params;
      const userId = (req as any).user?.sub;

      const oldPolicy = await getDepartmentPolicy(departmentId);

      const policy = await updateDepartmentPolicy(departmentId, DEFAULT_POLICY as any);

      await auditLog({
        actorId: userId,
        action: "POLICY_RESET",
        entityId: policy.id,
        entityType: "POLICY",
        before: oldPolicy,
        after: policy,
      });

      res.json(policy);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/admin/policies
 * List all department policies with pagination
 */
router.get(
  "/",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const pageSize = parseInt(req.query.pageSize as string) || 20;
      const skip = (page - 1) * pageSize;

      const [policies, total] = await Promise.all([
        prisma.departmentPolicy.findMany({
          skip,
          take: pageSize,
          include: { department: true },
        }),
        prisma.departmentPolicy.count(),
      ]);

      res.json({
        data: policies,
        total,
        page,
        pageSize,
        pages: Math.ceil(total / pageSize),
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
