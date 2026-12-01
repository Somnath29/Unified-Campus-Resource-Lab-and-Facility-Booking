// src/services/authService.ts
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { Request, Response } from "express";
import { env } from "../config/env";

const prisma = new PrismaClient();

// Helper to convert duration strings like "15m" to ms
function ms(str: string): number {
  const match = str.match(/^(\d+)([smhd])$/);
  if (!match) return 15 * 60 * 1000; // fallback 15m
  const val = parseInt(match[1]);
  const unit = match[2];
  const mul: Record<string, number> = { s: 1000, m: 60 * 1000, h: 3600 * 1000, d: 86400 * 1000 };
  return val * mul[unit];
}

/**
 * Helper to generate an access JWT.
 * Payload contains `sub` (user id) and `role`.
 */
function generateAccessToken(userId: string, role: string) {
  return jwt.sign({ sub: userId, role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as any,
  });
}

/**
 * Helper to generate a random opaque refresh token and its SHA‑256 hash.
 */
function generateRefreshToken() {
  const token = crypto.randomBytes(48).toString("hex");
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  return { token, hash };
}

/**
 * Register a new user.
 * - Forces role to STUDENT regardless of request body.
 * - Enforces email domain whitelist (if configured).
 * - Password must be at least 10 characters.
 */
export async function register(req: Request, res: Response) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  // Domain whitelist check
  if (env.ALLOWED_EMAIL_DOMAINS) {
    const allowed = env.ALLOWED_EMAIL_DOMAINS.split(",");
    const domain = email.split("@")[1] ?? "";
    if (!allowed.some(d => domain.endsWith(d.trim()))) {
      return res.status(400).json({ error: "Email domain not allowed" });
    }
  }

  if (password.length < 10) {
    return res.status(400).json({ error: "Password must be at least 10 characters" });
  }

  const passwordHash = await bcrypt.hash(password, 12);

  try {
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: "STUDENT",
        isActive: true,
        passwordChangedAt: new Date(),
      },
    });
    // Do NOT issue tokens on register – user must login.
    return res.status(201).json({ id: user.id, email: user.email, role: user.role });
  } catch (e: any) {
    if (e.code === "P2002") {
      return res.status(409).json({ error: "Email already exists" });
    }
    console.error(e);
    return res.status(500).json({ error: "Internal server error" });
  }
}

/**
 * Login – returns access and refresh tokens as httpOnly cookies.
 * Implements lockout after 5 consecutive failures (15‑minute lock).
 */
export async function login(req: Request, res: Response) {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password required" });
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    // Generic error to avoid enumeration
    return res.status(401).json({ error: "Invalid credentials" });
  }

  // Check lockout
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return res.status(403).json({ error: "Account locked. Try later." });
  }

  const passwordMatch = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatch) {
    // Increment failed count
    const failed = (user.failedLoginCount ?? 0) + 1;
    const updates: any = { failedLoginCount: failed };
    if (failed >= 5) {
      updates.lockedUntil = new Date(Date.now() + 15 * 60 * 1000); // 15 min
      updates.failedLoginCount = 0; // reset after lock
    }
    await prisma.user.update({ where: { id: user.id }, data: updates });
    return res.status(401).json({ error: "Invalid credentials" });
  }

  // Reset failure counters on success
  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null },
  });

  const accessToken = generateAccessToken(user.id, user.role);
  const { token: refreshToken, hash: refreshHash } = generateRefreshToken();

  // Store session
  const session = await prisma.session.create({
    data: {
      userId: user.id,
      refreshTokenHash: refreshHash,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      userAgent: req.headers["user-agent"]?.toString(),
      ip: req.ip,
    },
  });

  const cookieOpts = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    // Access token cookie expires with JWT
    expires: new Date(Date.now() + ms(env.JWT_EXPIRES_IN)),
  };

  res
    .cookie("accessToken", accessToken, cookieOpts)
    .cookie("refreshToken", refreshToken, {
      ...cookieOpts,
      expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    })
    .json({
      message: "Logged in",
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
}

/**
 * Refresh – rotates refresh token and issues new access token.
 */
export async function refresh(req: Request, res: Response) {
  const refreshToken = req.cookies?.refreshToken ?? req.headers["authorization"]?.toString().split(" ")[1];
  if (!refreshToken) {
    return res.status(401).json({ error: "Refresh token missing" });
  }
  const hash = crypto.createHash("sha256").update(refreshToken).digest("hex");
  const session = await prisma.session.findFirst({ where: { refreshTokenHash: hash } });
  if (!session || session.revokedAt) {
    // Revoke all sessions for safety
    await prisma.session.updateMany({
      where: { userId: session?.userId },
      data: { revokedAt: new Date() },
    });
    return res.status(401).json({ error: "Invalid refresh token" });
  }

  // Rotate token
  const { token: newRefresh, hash: newHash } = generateRefreshToken();
  await prisma.session.update({
    where: { id: session.id },
    data: { refreshTokenHash: newHash },
  });

  // Issue new access token
  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user) {
    return res.status(401).json({ error: "User not found" });
  }
  const accessToken = generateAccessToken(user.id, user.role);

  const cookieOpts = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };

  res
    .cookie("accessToken", accessToken, { ...cookieOpts, expires: new Date(Date.now() + ms(env.JWT_EXPIRES_IN)) })
    .cookie("refreshToken", newRefresh, { ...cookieOpts, expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) })
    .json({ message: "Token refreshed" });
}

/**
 * Logout – revokes the current session and clears cookies.
 */
export async function logout(req: Request, res: Response) {
  const accessToken = req.cookies?.accessToken ?? req.headers["authorization"]?.toString().split(" ")[1];
  if (!accessToken) {
    return res.status(200).json({ message: "Already logged out" });
  }
  try {
    const payload = jwt.verify(accessToken, env.JWT_SECRET) as any;
    await prisma.session.updateMany({
      where: { userId: payload.sub, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  } catch (_) {
    // ignore verification errors – just clear cookies
  }
  res.clearCookie("accessToken").clearCookie("refreshToken").json({ message: "Logged out" });
}

/**
 * Logout from all devices – revokes every session for the user.
 */
export async function logoutAll(req: Request, res: Response) {
  const userId = (req as any).user?.sub; // set by authenticateToken middleware
  if (!userId) {
    return res.status(401).json({ error: "Unauthenticated" });
  }
  await prisma.session.updateMany({ where: { userId }, data: { revokedAt: new Date() } });
  res.clearCookie("accessToken").clearCookie("refreshToken").json({ message: "All sessions revoked" });
}

/**
 * Get current authenticated user info
 */
export async function me(req: Request, res: Response) {
  const accessToken = req.cookies?.accessToken ?? req.headers["authorization"]?.toString().split(" ")[1];
  if (!accessToken) {
    return res.status(401).json({ error: "Unauthenticated" });
  }

  try {
    const payload = jwt.verify(accessToken, env.JWT_SECRET) as any;
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, isActive: true, departmentId: true },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({ user });
  } catch (e: any) {
    return res.status(401).json({ error: "Invalid token" });
  }
}
