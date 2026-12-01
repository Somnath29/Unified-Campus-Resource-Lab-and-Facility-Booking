// src/middleware/authenticateToken.ts
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export interface AuthenticatedRequest extends Request {
  user?: { sub: string; role: string; iat: number; exp: number };
}

/**
 * Middleware that validates the access token (from httpOnly cookie or Authorization header).
 * It also checks:
 *   - user.isActive === true
 *   - token issued after passwordChangedAt (to invalidate old tokens)
 */
export async function authenticateToken(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.accessToken ?? req.headers["authorization"]?.toString().split(" ")[1];
  if (!token) {
    return res.status(401).json({ error: "Missing access token" });
  }
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as any;
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }
    if (!user.isActive) {
      return res.status(403).json({ error: "User is deactivated" });
    }
    // Invalidate tokens issued before password change
    if (payload.iat * 1000 < new Date(user.passwordChangedAt).getTime()) {
      return res.status(401).json({ error: "Token issued before password change" });
    }
    // Attach user info to request for downstream handlers
    (req as any).user = { sub: user.id, role: user.role, iat: payload.iat, exp: payload.exp };
    next();
  } catch (e) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}
