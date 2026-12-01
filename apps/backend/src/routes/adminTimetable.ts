// src/routes/adminTimetable.ts
import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";
import multer from "multer";
import { authenticateToken } from "../middleware/authenticateToken";
import {
  validateTimetableImport,
  commitTimetableImport,
  getTimetableForResource,
  TimetableRow,
} from "../services/timetableService";

const router = Router();
const prisma = new PrismaClient();
const upload = multer({ storage: multer.memoryStorage() });

// Middleware to ensure admin-only access
const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
  const user = (req as any).user;
  if (user?.role !== "ADMINISTRATOR") {
    return res.status(403).json({ error: "Forbidden" });
  }
  next();
};

/**
 * POST /api/admin/timetable/import
 * Preview or confirm timetable import from CSV/XLSX.
 */
router.post(
  "/import",
  authenticateToken,
  requireAdmin,
  upload.single("file") as any,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      const { confirm, replaceSemester, semester } = req.body;
      const userId = (req as any).user?.sub;

      // Validate file
      try {
        const { errors, warnings, validated, summary } = await validateTimetableImport(
          req.file.buffer,
          req.file.originalname,
          replaceSemester || semester
        );

        // Return preview
        if (!confirm) {
          return res.json({
            errors,
            warnings,
            preview: validated.slice(0, 25),
            summary,
            readyToImport: errors.length === 0,
          });
        }

        // Reject if there are errors
        if (errors.length > 0) {
          return res.status(400).json({
            error: "Import rejected due to validation errors",
            errors,
            errorCount: errors.length,
          });
        }

        // Commit import in transaction
        const result = await commitTimetableImport(validated, {
          replaceSemester: replaceSemester || semester,
          actorId: userId,
        });

        return res.json({
          success: true,
          created: result.createdCount,
          deleted: result.deletedCount,
          semester: replaceSemester || semester,
        });
      } catch (parseErr: any) {
        return res.status(400).json({
          error: parseErr.message || "File parsing failed",
        });
      }
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/admin/timetable
 * List timetable slots with filters.
 */
router.get(
  "/",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { resourceId, semester, page = "1", pageSize = "50" } = req.query;
      const skip = (parseInt(page as string) - 1) * parseInt(pageSize as string);

      const where: any = { validTo: null }; // Only active entries
      if (resourceId) where.resourceId = resourceId;
      if (semester) where.semester = semester;

      const [slots, total] = await Promise.all([
        prisma.timetableSlot.findMany({
          where,
          skip,
          take: parseInt(pageSize as string),
          include: { resource: { select: { id: true, name: true } } },
          orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
        }),
        prisma.timetableSlot.count({ where }),
      ]);

      res.json({
        data: slots,
        total,
        page: parseInt(page as string),
        pageSize: parseInt(pageSize as string),
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /api/admin/timetable/semesters
 * List all semesters in timetable.
 */
router.get(
  "/semesters",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const semesters = await prisma.timetableSlot.findMany({
        where: { validTo: null },
        select: { semester: true },
        distinct: ["semester"],
      });

      const semesterList = semesters
        .map(s => s.semester)
        .filter(Boolean)
        .sort();

      res.json({ semesters: semesterList });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
