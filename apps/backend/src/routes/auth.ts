// src/routes/auth.ts
import { Router } from "express";
import cookieParser from "cookie-parser";
import { register, login, refresh, logout, logoutAll, me } from "../services/authService";
import rateLimit from "express-rate-limit";
import { env } from "../config/env";
import { asyncHandler } from "../lib/asyncHandler";

const router = Router();

// Apply cookie parser to all auth routes
router.use(cookieParser());

// Rate limiting – stricter on auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 100, // limit each IP to 100 requests per window
  standardHeaders: true,
  legacyHeaders: false,
});
router.use(authLimiter);

router.post("/register", asyncHandler(register));
router.post("/login", asyncHandler(login));
router.post("/refresh", asyncHandler(refresh));
router.post("/logout", asyncHandler(logout));
router.post("/logout-all", asyncHandler(logoutAll));
router.get("/me", asyncHandler(me));

export default router;
