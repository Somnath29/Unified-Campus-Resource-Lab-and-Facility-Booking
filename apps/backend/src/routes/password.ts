// src/routes/password.ts
import { Router } from "express";
import { body, validationResult } from "express-validator";
import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import { sendEmail } from "../services/email";
import bcrypt from "bcryptjs";
import { env } from "../config/env";
import { authenticateToken } from "../middleware/authenticateToken";

const router = Router();
const prisma = new PrismaClient();

// Utility to create a hashed token stored in DB
function createHashedToken() {
  const token = crypto.randomBytes(32).toString("hex");
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  return { token, hash };
}

/**
 * POST /api/password/forgot
 * Always returns 200 to avoid leaking whether an email exists.
 */
router.post(
  "/forgot",
  body("email").isEmail(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: "Invalid email" });
    }
    const { email } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      const { token, hash } = createHashedToken();
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hash,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1h
        },
      });
      const resetLink = `${env.FRONTEND_WEB_URL}/reset-password?token=${token}&email=${encodeURIComponent(email)}`;
      await sendEmail(
        email,
        "Password reset",
        `<p>Click <a href="${resetLink}">here</a> to reset your password. The link expires in 1 hour.</p>`
      );
    }
    // Always respond the same way
    return res.json({ message: "If that email exists, a reset link has been sent." });
  }
);

/**
 * POST /api/password/reset
 * Requires token, email, newPassword.
 */
router.post(
  "/reset",
  body("email").isEmail(),
  body("token").isLength({ min: 64, max: 64 }),
  body("newPassword").isLength({ min: 10 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: "Invalid request" });
    }
    const { email, token, newPassword } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(400).json({ error: "Invalid token or email" });
    }
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const reset = await prisma.passwordResetToken.findFirst({
      where: {
        userId: user.id,
        tokenHash,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!reset) {
      return res.status(400).json({ error: "Invalid or expired token" });
    }
    const newHash = await bcrypt.hash(newPassword, 12);
    // Update password and revoke all sessions
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newHash,
          passwordChangedAt: new Date(),
        },
      }),
      prisma.session.updateMany({
        where: { userId: user.id },
        data: { revokedAt: new Date() },
      }),
      prisma.passwordResetToken.update({
        where: { id: reset.id },
        data: { usedAt: new Date() },
      }),
    ]);
    return res.json({ message: "Password has been reset" });
  }
);

/**
 * POST /api/password/verify-email
 * Sends a verification email with a one‑time token.
 */
router.post(
  "/verify-email",
  body("email").isEmail(),
  async (req, res) => {
    const { email } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(400).json({ error: "User not found" });
    }
    const { token, hash } = createHashedToken();
    await prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash: hash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h
      },
    });
    const verifyLink = `${env.FRONTEND_WEB_URL}/verify-email?token=${token}&email=${encodeURIComponent(email)}`;
    await sendEmail(
      email,
      "Verify your email",
      `<p>Click <a href="${verifyLink}">here</a> to verify your email address.</p>`
    );
    return res.json({ message: "Verification email sent" });
  }
);

/**
 * POST /api/password/change
 * Authenticated route – user provides currentPassword and newPassword.
 */
router.post(
  "/change",
  authenticateToken as any,
  body("currentPassword").exists(),
  body("newPassword").isLength({ min: 10 }),
  async (req: any, res) => {
    // req.user is populated by authenticateToken middleware
    const userId = req.user?.sub;
    if (!userId) return res.status(401).json({ error: "Unauthenticated" });
    const { currentPassword, newPassword } = req.body;
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ error: "User not found" });
    const match = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!match) return res.status(400).json({ error: "Current password incorrect" });
    const newHash = await bcrypt.hash(newPassword, 12);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash, passwordChangedAt: new Date() },
      }),
      prisma.session.updateMany({
        where: { userId: user.id },
        data: { revokedAt: new Date() },
      }),
    ]);
    return res.json({ message: "Password changed, all sessions revoked" });
  }
);

export default router;
