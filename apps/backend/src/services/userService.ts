// src/services/userService.ts
import { PrismaClient } from "@prisma/client";
import { Request, Response, NextFunction } from "express";
import { auditLog } from "./auditLog";
import { sendEmail } from "./email";
import bcrypt from "bcryptjs";
import { z } from "zod";
import crypto from "crypto";

const prisma = new PrismaClient();

const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().optional(),
  regNo: z.string().optional(),
  role: z.enum(["STUDENT", "FACULTY", "DEPARTMENT_APPROVER", "ADMINISTRATOR"]).default("STUDENT"),
  departmentId: z.string().optional(),
});

const updateUserSchema = z.object({
  name: z.string().optional(),
  regNo: z.string().optional(),
  departmentId: z.string().optional(),
});

const updateRoleSchema = z.object({
  role: z.enum(["STUDENT", "FACULTY", "DEPARTMENT_APPROVER", "ADMINISTRATOR"]),
});

const updateStatusSchema = z.object({
  isActive: z.boolean(),
});

const csvUserSchema = z.object({
  email: z.string().email(),
  name: z.string().optional(),
  regNo: z.string().optional(),
  role: z.enum(["STUDENT", "FACULTY", "DEPARTMENT_APPROVER", "ADMINISTRATOR"]).default("STUDENT"),
  departmentId: z.string().optional(),
});

/**
 * Admin: list all users with pagination, search, and filters.
 * Query params: page, limit, search (name/email/regNo), role, status, department
 */
export async function listUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const skip = (page - 1) * limit;
    const search = (req.query.search as string)?.toLowerCase() || "";
    const role = req.query.role as string;
    const status = req.query.status as string;
    const department = req.query.department as string;

    const where: any = {};
    if (search) {
      where.OR = [
        { email: { contains: search, mode: "insensitive" } },
        { name: { contains: search, mode: "insensitive" } },
        { regNo: { contains: search, mode: "insensitive" } },
      ];
    }
    if (role && ["STUDENT", "FACULTY", "DEPARTMENT_APPROVER", "ADMINISTRATOR"].includes(role)) {
      where.role = role;
    }
    if (status === "active") {
      where.isActive = true;
    } else if (status === "inactive") {
      where.isActive = false;
    }
    if (department) {
      where.departmentId = department;
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          email: true,
          name: true,
          regNo: true,
          role: true,
          isActive: true,
          departmentId: true,
          createdAt: true,
          isEmailVerified: true,
        },
      }),
      prisma.user.count({ where }),
    ]);

    return res.json({ data: users, total, page, limit });
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: get a single user by ID.
 */
export async function getUser(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true,
        regNo: true,
        role: true,
        isActive: true,
        isEmailVerified: true,
        departmentId: true,
        createdAt: true,
      },
    });
    if (!user) return res.status(404).json({ error: "User not found" });
    return res.json(user);
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: create a new user (invitation flow).
 * Generates a temporary password, sends invitation email with set-password link.
 */
export async function createUser(req: Request, res: Response, next: NextFunction) {
  try {
    const actorId = (req as any).user?.sub;
    const data = createUserSchema.parse(req.body);

    // Check if user already exists
    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing) {
      return res.status(400).json({ error: "User with this email already exists" });
    }

    // Generate temporary password
    const tempPassword = `TempPass${crypto.randomBytes(6).toString("hex")}!`;
    const passwordHash = await bcrypt.hash(tempPassword, 12);

    const user = await prisma.user.create({
      data: {
        email: data.email,
        passwordHash,
        name: data.name,
        regNo: data.regNo,
        role: (data.role || "STUDENT") as any,
        departmentId: data.departmentId,
        isActive: true,
        isEmailVerified: false,
        passwordChangedAt: new Date(),
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
      },
    });

    // Send invitation email
    const inviteLink = `${process.env.FRONTEND_URL || "http://localhost:5173"}/set-password?userId=${user.id}`;
    await sendEmail(
      user.email,
      "Campus Booking Platform - Account Invitation",
      `<p>You have been invited to join the Campus Booking Platform as a <strong>${user.role.replace(/_/g, " ").toLowerCase()}</strong>.</p>
       <p>Click the link below to set your password:</p>
       <p><a href="${inviteLink}" style="background-color: #d97706; color: white; padding: 10px 20px; border-radius: 4px; text-decoration: none;">${inviteLink}</a></p>
       <p>This link expires in 24 hours.</p>`
    );

    await auditLog({
      actorId,
      action: "USER_CREATED",
      entityId: user.id,
      entityType: "USER",
      after: user,
    });

    return res.status(201).json(user);
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: update user profile (name, regNo, departmentId).
 */
export async function updateUser(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const actorId = (req as any).user?.sub;
    const data = updateUserSchema.parse(req.body);

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ error: "User not found" });

    const before = { ...target };
    const updated = await prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        email: true,
        name: true,
        regNo: true,
        role: true,
        isActive: true,
        departmentId: true,
      },
    });

    await auditLog({
      actorId,
      action: "USER_PROFILE_UPDATE",
      entityId: id,
      entityType: "USER",
      before,
      after: updated,
    });

    return res.json(updated);
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: update user role with protections.
 * Guards:
 *  - Cannot demote self from ADMINISTRATOR
 *  - Cannot demote the last active ADMINISTRATOR
 */
export async function updateUserRole(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const actorId = (req as any).user?.sub;
    const data = updateRoleSchema.parse(req.body);

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ error: "User not found" });

    // Guard: self-demotion
    if (id === actorId && data.role !== "ADMINISTRATOR" && target.role === "ADMINISTRATOR") {
      return res.status(400).json({ error: "Cannot demote yourself from ADMINISTRATOR" });
    }

    // Guard: last admin protection
    if (target.role === "ADMINISTRATOR" && data.role !== "ADMINISTRATOR") {
      const adminCount = await prisma.user.count({
        where: { role: "ADMINISTRATOR", isActive: true },
      });
      if (adminCount <= 1) {
        return res.status(400).json({ error: "Cannot demote the last active ADMINISTRATOR" });
      }
    }

    const before = { ...target };
    const updated = await prisma.user.update({
      where: { id },
      data: { role: data.role as any },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
      },
    });

    await auditLog({
      actorId,
      action: "USER_ROLE_CHANGE",
      entityId: id,
      entityType: "USER",
      before: { role: target.role },
      after: { role: updated.role },
    });

    return res.json(updated);
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: update user activation status.
 * When deactivating: revokes all sessions and sends notification.
 * Guards:
 *  - Cannot self-deactivate
 *  - Cannot deactivate the last active ADMINISTRATOR
 */
export async function updateUserStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const actorId = (req as any).user?.sub;
    const data = updateStatusSchema.parse(req.body);

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ error: "User not found" });

    // Guard: self-deactivation
    if (id === actorId && data.isActive === false) {
      return res.status(400).json({ error: "Cannot deactivate yourself" });
    }

    // Guard: last admin protection
    if (target.role === "ADMINISTRATOR" && data.isActive === false) {
      const adminCount = await prisma.user.count({
        where: { role: "ADMINISTRATOR", isActive: true },
      });
      if (adminCount <= 1) {
        return res.status(400).json({ error: "Cannot deactivate the last active ADMINISTRATOR" });
      }
    }

    const before = { isActive: target.isActive };
    const updated = await prisma.user.update({
      where: { id },
      data: { isActive: data.isActive },
      select: {
        id: true,
        email: true,
        name: true,
        isActive: true,
        role: true,
      },
    });

    // If deactivating, revoke all sessions
    if (!data.isActive) {
      await prisma.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await auditLog({
      actorId,
      action: "USER_STATUS_CHANGE",
      entityId: id,
      entityType: "USER",
      before,
      after: { isActive: updated.isActive },
    });

    return res.json(updated);
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: send password reset email.
 * Creates a password reset token and sends email with reset link.
 */
export async function resetUserPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const actorId = (req as any).user?.sub;

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ error: "User not found" });

    // Create password reset token (valid for 24 hours)
    const tokenRaw = crypto.randomBytes(32).toString("hex");
    const tokenHash = await bcrypt.hash(tokenRaw, 12);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.passwordResetToken.create({
      data: {
        userId: id,
        tokenHash,
        expiresAt,
      },
    });

    // Send reset email
    const resetLink = `${process.env.FRONTEND_URL || "http://localhost:5173"}/reset-password?token=${tokenRaw}&userId=${id}`;
    await sendEmail(
      target.email,
      "Campus Booking Platform - Password Reset",
      `<p>You have requested a password reset for your account.</p>
       <p>Click the link below to reset your password:</p>
       <p><a href="${resetLink}" style="background-color: #d97706; color: white; padding: 10px 20px; border-radius: 4px; text-decoration: none;">Reset Password</a></p>
       <p>This link expires in 24 hours. If you did not request this, ignore this email.</p>`
    );

    await auditLog({
      actorId,
      action: "PASSWORD_RESET_REQUESTED",
      entityId: id,
      entityType: "USER",
    });

    return res.json({ message: "Password reset email sent" });
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: CSV bulk import users (dry-run preview).
 * Query param: ?confirm=false for preview, ?confirm=true for execution
 * Expects multipart/form-data with 'file' field containing CSV
 */
export async function csvImportUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const actorId = (req as any).user?.sub;
    const confirm = req.query.confirm === "true";
    
    // Parse CSV from file (assuming a CSV parsing library or simple parsing)
    if (!req.file) {
      return res.status(400).json({ error: "CSV file required" });
    }

    const csv = req.file.buffer.toString("utf-8");
    const lines = csv.trim().split("\n");
    const headers = lines[0].split(",").map(h => h.trim().toLowerCase());
    const rows = lines.slice(1).map(line => {
      const values = line.split(",").map(v => v.trim());
      const obj: any = {};
      headers.forEach((h, i) => {
        obj[h] = values[i] || "";
      });
      return obj;
    });

    // Validate and collect results
    const toCreate: any[] = [];
    const errors: string[] = [];
    const preview: any[] = [];

    for (let i = 0; i < rows.length; i++) {
      try {
        const parsed = csvUserSchema.parse({
          email: rows[i].email || "",
          name: rows[i].name,
          regNo: rows[i].regno || rows[i].regno,
          role: rows[i].role || "STUDENT",
          departmentId: rows[i].departmentid || rows[i].department_id,
        });

        const existing = await prisma.user.findUnique({ where: { email: parsed.email } });
        if (existing) {
          preview.push({ row: i + 2, email: parsed.email, status: "SKIPPED", reason: "User already exists" });
          continue;
        }

        toCreate.push(parsed);
        preview.push({ row: i + 2, email: parsed.email, name: parsed.name, role: parsed.role, status: "READY" });
      } catch (err: any) {
        errors.push(`Row ${i + 2}: ${err.message}`);
        preview.push({ row: i + 2, status: "ERROR", reason: err.message });
      }
    }

    // If not confirmed, return preview
    if (!confirm) {
      return res.json({
        preview,
        summary: {
          total: rows.length,
          ready: toCreate.length,
          errors: errors.length,
          skipped: preview.filter((p: any) => p.status === "SKIPPED").length,
        },
        errors,
      });
    }

    // Otherwise, execute import in transaction
    const results = await prisma.$transaction(async (tx: any) => {
      let created = 0;
      for (const data of toCreate) {
        const tempPassword = `TempPass${crypto.randomBytes(6).toString("hex")}!`;
        const passwordHash = await bcrypt.hash(tempPassword, 12);

        await tx.user.create({
          data: {
            email: data.email,
            passwordHash,
            name: data.name,
            regNo: data.regNo,
            role: data.role as any,
            departmentId: data.departmentId,
            isActive: true,
            isEmailVerified: false,
            passwordChangedAt: new Date(),
          },
        });
        created++;
      }
      return { created };
    });

    await auditLog({
      actorId,
      action: "USER_CSV_IMPORT",
      entityId: "bulk",
      entityType: "USER",
      after: { created: results.created, total: rows.length },
    });

    return res.json({
      message: "Users imported successfully",
      created: results.created,
      total: rows.length,
    });
  } catch (err) {
    next(err);
  }
}
