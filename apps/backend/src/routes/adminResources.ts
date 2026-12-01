// src/routes/adminResources.ts
import { Router } from "express";
import { authenticateToken } from "../middleware/authenticateToken";
import {
  listResources,
  getResource,
  createResource,
  updateResource,
  deleteResource,
  addMaintenanceWindow,
  removeMaintenanceWindow,
  addBlackoutPeriod,
  removeBlackoutPeriod,
  importResources,
  exportResources,
  ensureResourceAvailable,
} from "../services/resourceService";
import multer from "multer";

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

// All admin resource routes require authentication + admin role
router.use(authenticateToken as any);

function requireAdmin(req: any, res: any, next: any) {
  if (req.user?.role !== "ADMINISTRATOR") {
    return res.status(403).json({ error: "Admin access required" });
  }
  next();
}
router.use(requireAdmin);

// List resources (GET /)
router.get("/", listResources as any);

// Get single resource (GET /:id)
router.get("/:id", getResource as any);

// Create resource (POST /)
router.post("/", createResource as any);

// Update resource (PATCH /:id)
router.patch("/:id", updateResource as any);

// Delete resource (DELETE /:id)
router.delete("/:id", deleteResource as any);

// Add maintenance window (POST /:id/maintenance)
router.post("/:id/maintenance", addMaintenanceWindow as any);

// Remove maintenance window (DELETE /maintenance/:id)
router.delete("/maintenance/:id", removeMaintenanceWindow as any);

// Add blackout period (POST /:id/blackout)
router.post("/:id/blackout", addBlackoutPeriod as any);

// Remove blackout period (DELETE /blackout/:id)
router.delete("/blackout/:id", removeBlackoutPeriod as any);

// Import resources (POST /import)
router.post("/import", upload.single("file") as any, importResources as any);

// Export resources (GET /export)
router.get("/export", exportResources as any);

export default router;