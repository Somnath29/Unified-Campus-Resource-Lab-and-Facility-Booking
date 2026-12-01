// tests/password.test.ts
// Tests for password reset, email verification, and password change (A3 endpoints)

import request from "supertest";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import app from "../src/server";
import { __mockPrisma, resetAllMocks } from "./__mocks__/prisma";

const API = "/api/password";

beforeEach(() => {
  resetAllMocks();
});

// ────────────────────────────────────────────
// POST /api/password/forgot
// ────────────────────────────────────────────
describe("POST /api/password/forgot", () => {
  it("200 – always returns success (no email enumeration)", async () => {
    __mockPrisma.user.findUnique.mockResolvedValue(null); // user doesn't exist

    const res = await request(app)
      .post(`${API}/forgot`)
      .send({ email: "nobody@uni.edu" });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/if that email exists/i);
  });

  it("200 – creates a token when user exists", async () => {
    __mockPrisma.user.findUnique.mockResolvedValue({ id: "user-1", email: "real@uni.edu" });
    __mockPrisma.passwordResetToken.create.mockResolvedValue({ id: "prt-1" });

    const res = await request(app)
      .post(`${API}/forgot`)
      .send({ email: "real@uni.edu" });

    expect(res.status).toBe(200);
    expect(__mockPrisma.passwordResetToken.create).toHaveBeenCalledTimes(1);
  });

  it("400 – rejects invalid email format", async () => {
    const res = await request(app)
      .post(`${API}/forgot`)
      .send({ email: "not-an-email" });

    expect(res.status).toBe(400);
  });
});

// ────────────────────────────────────────────
// POST /api/password/reset
// ────────────────────────────────────────────
describe("POST /api/password/reset", () => {
  const validToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(validToken).digest("hex");

  it("200 – resets password with valid token", async () => {
    __mockPrisma.user.findUnique.mockResolvedValue({ id: "user-1", email: "user@uni.edu" });
    __mockPrisma.passwordResetToken.findFirst.mockResolvedValue({
      id: "prt-1",
      userId: "user-1",
      tokenHash,
      expiresAt: new Date(Date.now() + 3600000),
      usedAt: null,
    });
    __mockPrisma.$transaction.mockResolvedValue([{}, {}, {}]);

    const res = await request(app)
      .post(`${API}/reset`)
      .send({
        email: "user@uni.edu",
        token: validToken,
        newPassword: "NewStrongPassword123!",
      });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/password has been reset/i);
  });

  it("400 – rejects expired token", async () => {
    __mockPrisma.user.findUnique.mockResolvedValue({ id: "user-1", email: "user@uni.edu" });
    __mockPrisma.passwordResetToken.findFirst.mockResolvedValue(null); // expired / not found

    const res = await request(app)
      .post(`${API}/reset`)
      .send({
        email: "user@uni.edu",
        token: validToken,
        newPassword: "NewStrongPassword123!",
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/invalid or expired/i);
  });

  it("400 – rejects short new password", async () => {
    const res = await request(app)
      .post(`${API}/reset`)
      .send({
        email: "user@uni.edu",
        token: validToken,
        newPassword: "short",
      });

    expect(res.status).toBe(400);
  });

  it("400 – rejects invalid email in reset", async () => {
    __mockPrisma.user.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post(`${API}/reset`)
      .send({
        email: "fake@uni.edu",
        token: validToken,
        newPassword: "NewStrongPassword123!",
      });

    expect(res.status).toBe(400);
  });
});

// ────────────────────────────────────────────
// POST /api/password/verify-email
// ────────────────────────────────────────────
describe("POST /api/password/verify-email", () => {
  it("200 – sends verification email when user exists", async () => {
    __mockPrisma.user.findUnique.mockResolvedValue({ id: "user-1", email: "user@uni.edu" });
    __mockPrisma.emailVerificationToken.create.mockResolvedValue({ id: "evt-1" });

    const res = await request(app)
      .post(`${API}/verify-email`)
      .send({ email: "user@uni.edu" });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/verification email sent/i);
    expect(__mockPrisma.emailVerificationToken.create).toHaveBeenCalledTimes(1);
  });

  it("400 – rejects when user does not exist", async () => {
    __mockPrisma.user.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post(`${API}/verify-email`)
      .send({ email: "nobody@uni.edu" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/user not found/i);
  });
});

// ────────────────────────────────────────────
// POST /api/password/change
// ────────────────────────────────────────────
describe("POST /api/password/change", () => {
  it("401 – rejects unauthenticated request", async () => {
    const res = await request(app)
      .post(`${API}/change`)
      .send({ currentPassword: "old", newPassword: "NewStrongPass1!" });

    expect(res.status).toBe(401);
  });

  it("400 – rejects incorrect current password", async () => {
    const hash = await bcrypt.hash("RealPassword123", 4);
    __mockPrisma.user.findUnique.mockResolvedValue({
      id: "user-1",
      passwordHash: hash,
      isActive: true,
      passwordChangedAt: new Date(Date.now() - 100000),
    });

    const token = jwt.sign({ sub: "user-1", role: "STUDENT" }, process.env.JWT_SECRET!);

    const res = await request(app)
      .post(`${API}/change`)
      .set("Cookie", `accessToken=${token}`)
      .send({ currentPassword: "WrongPassword1!", newPassword: "BrandNewPass123!" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/current password incorrect/i);
  });

  it("200 – changes password with correct current password", async () => {
    const hash = await bcrypt.hash("RealPassword123", 4);
    __mockPrisma.user.findUnique.mockResolvedValue({
      id: "user-1",
      passwordHash: hash,
      isActive: true,
      passwordChangedAt: new Date(Date.now() - 100000),
    });
    __mockPrisma.$transaction.mockResolvedValue([{}, {}]);

    const token = jwt.sign({ sub: "user-1", role: "STUDENT" }, process.env.JWT_SECRET!);

    const res = await request(app)
      .post(`${API}/change`)
      .set("Cookie", `accessToken=${token}`)
      .send({ currentPassword: "RealPassword123", newPassword: "BrandNewPass123!" });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/password changed/i);
  });
});
