// tests/auth.test.ts
// Comprehensive tests for the Auth API (A2 endpoints)

import request from "supertest";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import app from "../src/server";
import { __mockPrisma, resetAllMocks } from "./__mocks__/prisma";

const API = "/api/auth";

beforeEach(() => {
  resetAllMocks();
});

// ────────────────────────────────────────────
// POST /api/auth/register
// ────────────────────────────────────────────
describe("POST /api/auth/register", () => {
  it("201 – registers a new user with valid email & password", async () => {
    __mockPrisma.user.create.mockResolvedValue({
      id: "user-1",
      email: "student@university.edu",
      role: "STUDENT",
    });

    const res = await request(app)
      .post(`${API}/register`)
      .send({ email: "student@university.edu", password: "StrongPass123!" });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("id");
    expect(res.body.role).toBe("STUDENT");
    expect(__mockPrisma.user.create).toHaveBeenCalledTimes(1);
  });

  it("400 – rejects when email is missing", async () => {
    const res = await request(app)
      .post(`${API}/register`)
      .send({ password: "StrongPass123!" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/email/i);
  });

  it("400 – rejects when password is missing", async () => {
    const res = await request(app)
      .post(`${API}/register`)
      .send({ email: "a@b.com" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/password/i);
  });

  it("400 – rejects password shorter than 10 characters", async () => {
    const res = await request(app)
      .post(`${API}/register`)
      .send({ email: "a@b.com", password: "short" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/10 characters/i);
  });

  it("409 – rejects duplicate email (Prisma P2002)", async () => {
    __mockPrisma.user.create.mockRejectedValue({ code: "P2002" });

    const res = await request(app)
      .post(`${API}/register`)
      .send({ email: "dup@b.com", password: "StrongPass123!" });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already exists/i);
  });

  it("always forces role to STUDENT regardless of request body", async () => {
    __mockPrisma.user.create.mockResolvedValue({
      id: "user-2",
      email: "hacker@b.com",
      role: "STUDENT",
    });

    await request(app)
      .post(`${API}/register`)
      .send({ email: "hacker@b.com", password: "StrongPass123!", role: "ADMINISTRATOR" });

    expect(__mockPrisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ role: "STUDENT" }),
      })
    );
  });
});

// ────────────────────────────────────────────
// POST /api/auth/login
// ────────────────────────────────────────────
describe("POST /api/auth/login", () => {
  const mockUser = {
    id: "user-1",
    email: "test@uni.edu",
    passwordHash: "",
    role: "STUDENT",
    isActive: true,
    failedLoginCount: 0,
    lockedUntil: null,
    passwordChangedAt: new Date(),
  };

  beforeEach(async () => {
    mockUser.passwordHash = await bcrypt.hash("CorrectPass10!", 4); // fast hash for tests
  });

  it("200 – logs in with correct credentials and sets httpOnly cookies", async () => {
    __mockPrisma.user.findUnique.mockResolvedValue(mockUser);
    __mockPrisma.user.update.mockResolvedValue(mockUser);
    __mockPrisma.session.create.mockResolvedValue({ id: "sess-1" });

    const res = await request(app)
      .post(`${API}/login`)
      .send({ email: "test@uni.edu", password: "CorrectPass10!" });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Logged in");

    // Check that cookies were set
    const cookies = res.headers["set-cookie"];
    expect(cookies).toBeDefined();
    const cookieStr = Array.isArray(cookies) ? cookies.join("; ") : cookies;
    expect(cookieStr).toContain("accessToken");
    expect(cookieStr).toContain("refreshToken");
  });

  it("401 – rejects incorrect password", async () => {
    __mockPrisma.user.findUnique.mockResolvedValue(mockUser);
    __mockPrisma.user.update.mockResolvedValue(mockUser);

    const res = await request(app)
      .post(`${API}/login`)
      .send({ email: "test@uni.edu", password: "WrongPassword!" });

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid credentials/i);
  });

  it("401 – rejects non-existent email", async () => {
    __mockPrisma.user.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post(`${API}/login`)
      .send({ email: "nobody@uni.edu", password: "SomePass1234" });

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid credentials/i);
  });

  it("400 – rejects missing email", async () => {
    const res = await request(app)
      .post(`${API}/login`)
      .send({ password: "SomePass1234" });

    expect(res.status).toBe(400);
  });

  it("403 – rejects login when account is locked", async () => {
    __mockPrisma.user.findUnique.mockResolvedValue({
      ...mockUser,
      lockedUntil: new Date(Date.now() + 10 * 60 * 1000), // locked for 10 more mins
    });

    const res = await request(app)
      .post(`${API}/login`)
      .send({ email: "test@uni.edu", password: "CorrectPass10!" });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/locked/i);
  });

  it("increments failedLoginCount on wrong password", async () => {
    __mockPrisma.user.findUnique.mockResolvedValue({ ...mockUser, failedLoginCount: 3 });
    __mockPrisma.user.update.mockResolvedValue({});

    await request(app)
      .post(`${API}/login`)
      .send({ email: "test@uni.edu", password: "WrongPassword!" });

    expect(__mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ failedLoginCount: 4 }),
      })
    );
  });

  it("locks account after 5 failed attempts", async () => {
    __mockPrisma.user.findUnique.mockResolvedValue({ ...mockUser, failedLoginCount: 4 });
    __mockPrisma.user.update.mockResolvedValue({});

    await request(app)
      .post(`${API}/login`)
      .send({ email: "test@uni.edu", password: "WrongPassword!" });

    expect(__mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lockedUntil: expect.any(Date),
          failedLoginCount: 0,
        }),
      })
    );
  });
});

// ────────────────────────────────────────────
// POST /api/auth/refresh
// ────────────────────────────────────────────
describe("POST /api/auth/refresh", () => {
  it("401 – rejects when no refresh token is provided", async () => {
    const res = await request(app).post(`${API}/refresh`).send();

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/refresh token/i);
  });

  it("401 – rejects a revoked session", async () => {
    __mockPrisma.session.findFirst.mockResolvedValue({
      id: "sess-1",
      userId: "user-1",
      revokedAt: new Date(),
    });
    __mockPrisma.session.updateMany.mockResolvedValue({ count: 0 });

    const res = await request(app)
      .post(`${API}/refresh`)
      .set("Authorization", "Bearer fake-refresh-token");

    expect(res.status).toBe(401);
  });
});

// ────────────────────────────────────────────
// POST /api/auth/logout
// ────────────────────────────────────────────
describe("POST /api/auth/logout", () => {
  it("200 – logs out successfully even without a token", async () => {
    const res = await request(app).post(`${API}/logout`).send();

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/logged out/i);
  });

  it("200 – clears cookies and revokes session with valid token", async () => {
    const token = jwt.sign({ sub: "user-1", role: "STUDENT" }, process.env.JWT_SECRET!);
    __mockPrisma.session.updateMany.mockResolvedValue({ count: 1 });

    const res = await request(app)
      .post(`${API}/logout`)
      .set("Cookie", `accessToken=${token}`);

    expect(res.status).toBe(200);
    expect(__mockPrisma.session.updateMany).toHaveBeenCalled();
  });
});

// ────────────────────────────────────────────
// POST /api/auth/logout-all
// ────────────────────────────────────────────
describe("POST /api/auth/logout-all", () => {
  it("401 – rejects unauthenticated request", async () => {
    const res = await request(app).post(`${API}/logout-all`).send();

    expect(res.status).toBe(401);
  });
});

// ────────────────────────────────────────────
// GET /api/health
// ────────────────────────────────────────────
describe("GET /api/health", () => {
  it("200 – returns OK", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
  });
});
