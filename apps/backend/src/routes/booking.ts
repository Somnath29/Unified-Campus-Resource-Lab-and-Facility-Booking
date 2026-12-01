// src/routes/booking.ts
import { Router } from "express";
import { authenticateToken } from "../middleware/authenticateToken";
import { ensureResourceAvailable } from "../services/resourceService";
import {
  createBooking,
  listMyBookings,
  getBooking,
  cancelBooking,
  listAllBookings,
  updateBookingStatus,
} from "../services/bookingService";

const router = Router();

// All booking routes require authentication
router.use(authenticateToken as any);

// Student/Faculty endpoints
router.post("/", ensureResourceAvailable as any, createBooking as any);
router.get("/mine", listMyBookings as any);
router.get("/:id", getBooking as any);
router.post("/:id/cancel", cancelBooking as any);

// Admin/Approver endpoints
function requireAdminOrApprover(req: any, res: any, next: any) {
  if (req.user?.role !== "ADMINISTRATOR" && req.user?.role !== "DEPARTMENT_APPROVER") {
    return res.status(403).json({ error: "Admin or approver access required" });
  }
  next();
}

router.get("/admin/all", requireAdminOrApprover, listAllBookings as any);
router.patch("/:id/status", requireAdminOrApprover, updateBookingStatus as any);

export default router;
