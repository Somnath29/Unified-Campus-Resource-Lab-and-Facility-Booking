// tests/resources.test.ts
// Tests for Resource CRUD API (A6 endpoints)

import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../src/server";
import { __mockPrisma, resetAllMocks } from "./__mocks__/prisma";

const API = "/api/admin/resources";

function adminToken() {
  return jwt.sign({ sub: "admin-1", role: "ADMINISTRATOR" }, process.env.JWT_SECRET!);
}

function studentToken() {
  return jwt.sign({ sub: "student-1", role: "STUDENT" }, process.env.JWT_SECRET!);
}

beforeEach(() => {
  resetAllMocks();
  // authenticateToken looks up user – provide a default admin mock
  __mockPrisma.user.findUnique.mockImplementation(async (args: any) => {
    if (args.where.id === "admin-1") {
      return {
        id: "admin-1",
        role: "ADMINISTRATOR",
        isActive: true,
        passwordChangedAt: new Date(Date.now() - 100000),
      };
    }
    if (args.where.id === "student-1") {
      return {
        id: "student-1",
        role: "STUDENT",
        isActive: true,
        passwordChangedAt: new Date(Date.now() - 100000),
      };
    }
    return null;
  });
});

// ────────────────────────────────────────────
// GET /api/admin/resources
// ────────────────────────────────────────────
describe("GET /api/admin/resources", () => {
  it("200 – lists resources for authenticated user", async () => {
    __mockPrisma.resource.findMany.mockResolvedValue([
      { id: "r1", name: "Room A", deletedAt: null },
    ]);

    const res = await request(app)
      .get(API)
      .set("Cookie", `accessToken=${adminToken()}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.total).toBe(0);
    expect(res.body.data[0].name).toBe("Room A");
  });

  it("401 – rejects unauthenticated request", async () => {
    const res = await request(app).get(API);
    expect(res.status).toBe(401);
  });

  it("filters out soft-deleted resources by default", async () => {
    __mockPrisma.resource.findMany.mockResolvedValue([]);

    await request(app)
      .get(API)
      .set("Cookie", `accessToken=${adminToken()}`);

    expect(__mockPrisma.resource.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { deletedAt: null } })
    );
  });

  it("returns only soft-deleted resources when status=deleted", async () => {
    __mockPrisma.resource.findMany.mockResolvedValue([]);

    await request(app)
      .get(`${API}?status=deleted`)
      .set("Cookie", `accessToken=${adminToken()}`);

    expect(__mockPrisma.resource.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ deletedAt: { not: null } }),
      })
    );
  });
});

// ────────────────────────────────────────────
// GET /api/admin/resources/:id
// ────────────────────────────────────────────
describe("GET /api/admin/resources/:id", () => {
  it("200 – returns a specific resource", async () => {
    __mockPrisma.resource.findUnique.mockResolvedValue({
      id: "r1",
      name: "Lab B",
      deletedAt: null,
    });

    const res = await request(app)
      .get(`${API}/r1`)
      .set("Cookie", `accessToken=${adminToken()}`);

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Lab B");
  });

  it("404 – returns 404 for non-existent resource", async () => {
    __mockPrisma.resource.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get(`${API}/nonexistent`)
      .set("Cookie", `accessToken=${adminToken()}`);

    expect(res.status).toBe(404);
  });
});

// ────────────────────────────────────────────
// POST /api/admin/resources
// ────────────────────────────────────────────
describe("POST /api/admin/resources", () => {
  it("201 – creates a resource as admin", async () => {
    __mockPrisma.resource.create.mockResolvedValue({
      id: "r-new",
      name: "Conference Room",
      description: "Large room",
    });
    __mockPrisma.auditLog.create.mockResolvedValue({ id: "al-1" });

    const res = await request(app)
      .post(API)
      .set("Cookie", `accessToken=${adminToken()}`)
      .send({ name: "Conference Room", description: "Large room", capacity: 50 });

    expect(res.status).toBe(201);
    expect(res.body.name).toBe("Conference Room");
    expect(__mockPrisma.resource.create).toHaveBeenCalledTimes(1);
    expect(__mockPrisma.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it("403 – denies creation for non-admin (student)", async () => {
    const res = await request(app)
      .post(API)
      .set("Cookie", `accessToken=${studentToken()}`)
      .send({ name: "Sneaky Room" });

    expect(res.status).toBe(403);
  });

  it("400 – rejects resource without a name", async () => {
    const res = await request(app)
      .post(API)
      .set("Cookie", `accessToken=${adminToken()}`)
      .send({ description: "No name given" });

    expect(res.status).toBe(400);
  });
});

// ────────────────────────────────────────────
// PATCH /api/admin/resources/:id
// ────────────────────────────────────────────
describe("PATCH /api/admin/resources/:id", () => {
  it("200 – updates a resource", async () => {
    __mockPrisma.resource.update.mockResolvedValue({
      id: "r1",
      name: "Updated Name",
    });
    __mockPrisma.resource.findUnique.mockResolvedValue({ id: "r1", name: "Old Name" });
    __mockPrisma.auditLog.create.mockResolvedValue({ id: "al-1" });

    const res = await request(app)
      .patch(`${API}/r1`)
      .set("Cookie", `accessToken=${adminToken()}`)
      .send({ name: "Updated Name" });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Updated Name");
  });

  it("403 – denies update for non-admin", async () => {
    const res = await request(app)
      .patch(`${API}/r1`)
      .set("Cookie", `accessToken=${studentToken()}`)
      .send({ name: "Hacked" });

    expect(res.status).toBe(403);
  });
});

// ────────────────────────────────────────────
// DELETE /api/admin/resources/:id
// ────────────────────────────────────────────
describe("DELETE /api/admin/resources/:id", () => {
  it("200 – soft-deletes a resource with no future bookings", async () => {
    __mockPrisma.booking.findFirst.mockResolvedValue(null);
    __mockPrisma.resource.findUnique.mockResolvedValue({ id: "r1", name: "Room" });
    __mockPrisma.resource.update.mockResolvedValue({
      id: "r1",
      name: "Room",
      deletedAt: new Date(),
    });
    __mockPrisma.auditLog.create.mockResolvedValue({ id: "al-1" });

    const res = await request(app)
      .delete(`${API}/r1`)
      .set("Cookie", `accessToken=${adminToken()}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/deleted/i);
    expect(__mockPrisma.resource.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ deletedAt: expect.any(Date) }) })
    );
  });

  it("400 – refuses to delete a resource with future bookings unless cancelled", async () => {
    __mockPrisma.resource.findUnique.mockResolvedValue({ id: "r1", name: "Room" });
    __mockPrisma.booking.findFirst.mockResolvedValue({ id: "b1" });

    const res = await request(app)
      .delete(`${API}/r1`)
      .set("Cookie", `accessToken=${adminToken()}`);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/future bookings/i);
  });

  it("403 – denies deletion for non-admin", async () => {
    const res = await request(app)
      .delete(`${API}/r1`)
      .set("Cookie", `accessToken=${studentToken()}`);

    expect(res.status).toBe(403);
  });
});
