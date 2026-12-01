// tests/users.test.ts
// Tests for Admin User Management API (A5 endpoints)
//
// These exercise the API as implemented:
//   GET    /api/admin/users              -> { data, total, page, limit }
//   GET    /api/admin/users/:id          -> user (passwordHash never selected)
//   PUT    /api/admin/users/:id/role     -> { role }
//   PUT    /api/admin/users/:id/status   -> { isActive }
//   POST   /api/admin/users/import       -> multipart CSV, ?confirm=true to commit

import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../src/server";
import { __mockPrisma, resetAllMocks } from "./__mocks__/prisma";

const API = "/api/admin/users";

function token(id: string, role: string) {
  return jwt.sign({ sub: id, role }, process.env.JWT_SECRET!);
}

const ADMIN = {
  id: "admin-1",
  email: "admin@uni.edu",
  role: "ADMINISTRATOR",
  isActive: true,
  passwordChangedAt: new Date(Date.now() - 100000),
  passwordHash: "hashed",
};

beforeEach(() => {
  resetAllMocks();
  __mockPrisma.user.findUnique.mockImplementation(async (args: any) => {
    const users: any = {
      "admin-1": { ...ADMIN },
      "admin-2": { ...ADMIN, id: "admin-2", email: "admin2@uni.edu" },
      "student-1": {
        id: "student-1",
        email: "student@uni.edu",
        role: "STUDENT",
        isActive: true,
        passwordChangedAt: new Date(Date.now() - 100000),
        passwordHash: "hashed",
      },
    };
    return users[args.where.id] || users[args.where.email] || null;
  });
});

// ────────────────────────────────────────────
// GET /api/admin/users (list)
// ────────────────────────────────────────────
describe("GET /api/admin/users", () => {
  it("200 – admin can list users with pagination", async () => {
    __mockPrisma.user.findMany.mockResolvedValue([
      { id: "u1", email: "a@b.com", role: "STUDENT", isActive: true },
    ]);
    __mockPrisma.user.count.mockResolvedValue(1);

    const res = await request(app)
      .get(API)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.total).toBe(1);
    expect(res.body.page).toBe(1);
    expect(res.body.data[0]).not.toHaveProperty("passwordHash");
  });

  it("403 – student cannot list users", async () => {
    const res = await request(app)
      .get(API)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`);

    expect(res.status).toBe(403);
  });

  it("401 – unauthenticated request is rejected", async () => {
    const res = await request(app).get(API);
    expect(res.status).toBe(401);
  });
});

// ────────────────────────────────────────────
// GET /api/admin/users/:id
// ────────────────────────────────────────────
describe("GET /api/admin/users/:id", () => {
  it("200 – returns user without selecting passwordHash", async () => {
    const res = await request(app)
      .get(`${API}/student-1`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe("student-1");

    // The handler must request an explicit field list that omits passwordHash,
    // so the hash can never reach the response.
    const calls = __mockPrisma.user.findUnique.mock.calls;
    const getCall = calls[calls.length - 1][0];
    expect(getCall.where).toEqual({ id: "student-1" });
    expect(getCall.select).toBeDefined();
    expect(getCall.select.passwordHash).toBeUndefined();
  });

  it("404 – returns 404 for non-existent user", async () => {
    const res = await request(app)
      .get(`${API}/nobody`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`);

    expect(res.status).toBe(404);
  });
});

// ────────────────────────────────────────────
// PUT /api/admin/users/:id/role
// ────────────────────────────────────────────
describe("PUT /api/admin/users/:id/role", () => {
  it("200 – admin can update a user's role", async () => {
    __mockPrisma.user.update.mockResolvedValue({
      id: "student-1",
      role: "FACULTY",
      isActive: true,
    });

    const res = await request(app)
      .put(`${API}/student-1/role`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`)
      .send({ role: "FACULTY" });

    expect(res.status).toBe(200);
    expect(res.body.role).toBe("FACULTY");
    expect(res.body).not.toHaveProperty("passwordHash");
  });

  it("400 – admin cannot demote themselves", async () => {
    const res = await request(app)
      .put(`${API}/admin-1/role`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`)
      .send({ role: "STUDENT" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/demote yourself/i);
  });

  it("400 – cannot demote the last admin", async () => {
    __mockPrisma.user.count.mockResolvedValue(1); // only 1 active admin

    const res = await request(app)
      .put(`${API}/admin-2/role`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`)
      .send({ role: "STUDENT" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/last active ADMINISTRATOR/i);
  });

  it("400 – rejects an unknown role", async () => {
    const res = await request(app)
      .put(`${API}/student-1/role`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`)
      .send({ role: "SUPERUSER" });

    expect(res.status).toBe(400);
  });
});

// ────────────────────────────────────────────
// PUT /api/admin/users/:id/status
// ────────────────────────────────────────────
describe("PUT /api/admin/users/:id/status", () => {
  it("400 – admin cannot deactivate themselves", async () => {
    const res = await request(app)
      .put(`${API}/admin-1/status`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`)
      .send({ isActive: false });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/deactivate yourself/i);
  });

  it("400 – cannot deactivate the last admin", async () => {
    __mockPrisma.user.count.mockResolvedValue(1); // only 1 active admin

    const res = await request(app)
      .put(`${API}/admin-2/status`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`)
      .send({ isActive: false });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/last active ADMINISTRATOR/i);
  });

  it("200 – revokes sessions when deactivating an admin with others remaining", async () => {
    __mockPrisma.user.count.mockResolvedValue(3);
    __mockPrisma.user.update.mockResolvedValue({
      id: "admin-2",
      isActive: false,
      role: "ADMINISTRATOR",
    });

    const res = await request(app)
      .put(`${API}/admin-2/status`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`)
      .send({ isActive: false });

    expect(res.status).toBe(200);
    expect(res.body.isActive).toBe(false);
    expect(__mockPrisma.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ userId: "admin-2" }) })
    );
  });
});

// ────────────────────────────────────────────
// POST /api/admin/users/import (CSV)
// ────────────────────────────────────────────
describe("POST /api/admin/users/import", () => {
  const csv =
    "email,name,role\nnew1@uni.edu,New User 1,STUDENT\nnew2@uni.edu,New User 2,FACULTY\n";

  it("200 – previews valid rows without creating users", async () => {
    const res = await request(app)
      .post(`${API}/import`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`)
      .attach("file", Buffer.from(csv), "users.csv");

    expect(res.status).toBe(200);
    expect(res.body.summary.total).toBe(2);
    expect(res.body.summary.ready).toBe(2);
    expect(__mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it("200 – creates users from valid import data when confirmed", async () => {
    const res = await request(app)
      .post(`${API}/import`)
      .query({ confirm: "true" })
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`)
      .attach("file", Buffer.from(csv), "users.csv");

    expect(res.status).toBe(200);
    expect(res.body.created).toBe(2);
    expect(res.body.total).toBe(2);
  });

  it("200 – skips already-existing users", async () => {
    __mockPrisma.user.findUnique.mockImplementation(async (args: any) => {
      if (args.where.id === "admin-1") return { ...ADMIN };
      if (args.where.email === "existing@uni.edu") return { id: "existing-user" };
      return null;
    });

    const res = await request(app)
      .post(`${API}/import`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`)
      .attach(
        "file",
        Buffer.from("email,name\nexisting@uni.edu,Existing\nbrand-new@uni.edu,Brand New\n"),
        "users.csv"
      );

    expect(res.status).toBe(200);
    expect(res.body.summary.skipped).toBe(1);
    expect(res.body.summary.ready).toBe(1);
  });

  it("400 – rejects a request without a CSV file", async () => {
    const res = await request(app)
      .post(`${API}/import`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`)
      .send({ users: [] });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/csv file required/i);
  });
});
