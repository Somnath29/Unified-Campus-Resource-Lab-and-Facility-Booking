// src/routes/adminUsers.ts
import { Router } from "express";
import { authenticateToken } from "../middleware/authenticateToken";
import {
  listUsers,
  getUser,
  createUser,
  updateUser,
  updateUserRole,
  updateUserStatus,
  resetUserPassword,
  csvImportUsers,
} from "../services/userService";
import multer from "multer";

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

// All admin user routes require authentication + admin role
router.use(authenticateToken as any);

function requireAdmin(req: any, res: any, next: any) {
  if (req.user?.role !== "ADMINISTRATOR") {
    return res.status(403).json({ error: "Admin access required" });
  }
  next();
}
router.use(requireAdmin);

// List users (GET /)
router.get("/", listUsers as any);

// Get single user (GET /:id)
router.get("/:id", getUser as any);

// Create user (POST /)
router.post("/", createUser as any);

// Update user profile (PUT /:id)
router.put("/:id", updateUser as any);

// Update user role (PUT /:id/role)
router.put("/:id/role", updateUserRole as any);

// Update user status/activation (PUT /:id/status)
router.put("/:id/status", updateUserStatus as any);

// Reset password (POST /:id/reset-password)
router.post("/:id/reset-password", resetUserPassword as any);

// CSV import (POST /import)
router.post("/import", upload.single("file") as any, csvImportUsers as any);

export default router;
