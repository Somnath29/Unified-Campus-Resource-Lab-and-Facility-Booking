// tests/bookings.test.ts
// Tests for Booking API endpoints

import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../src/server";
import { __mockPrisma, resetAllMocks } from "./__mocks__/prisma";

const API = "/api/bookings";

function token(id: string, role: string) {
  return jwt.sign({ sub: id, role }, process.env.JWT_SECRET!);
}

beforeEach(() => {
  resetAllMocks();
  __mockPrisma.user.findUnique.mockImplementation(async (args: any) => {
    const users: any = {
      "admin-1": { id: "admin-1", role: "ADMINISTRATOR", isActive: true, passwordChangedAt: new Date(Date.now() - 100000) },
      "student-1": { id: "student-1", role: "STUDENT", isActive: true, passwordChangedAt: new Date(Date.now() - 100000) },
      "approver-1": { id: "approver-1", role: "DEPARTMENT_APPROVER", isActive: true, passwordChangedAt: new Date(Date.now() - 100000) },
    };
    return users[args.where.id] || null;
  });
});

// ────────────────────────────────────────────
// POST /api/bookings (create)
// ────────────────────────────────────────────
describe("POST /api/bookings", () => {
  const validBooking = {
    resourceId: "r1",
    title: "Study Session",
    startTime: new Date(Date.now() + 86400000).toISOString(),
    endTime: new Date(Date.now() + 90000000).toISOString(),
  };

  it("201 – creates a booking for an available resource", async () => {
    // ensureResourceAvailable middleware
    __mockPrisma.resource.findUnique.mockResolvedValue({
      id: "r1",
      name: "Room A",
      deletedAt: null,
      maintenanceStart: null,
      maintenanceEnd: null,
      blackoutPeriods: null,
    });
    // No overlapping bookings
    __mockPrisma.booking.findFirst.mockResolvedValue(null);
    __mockPrisma.booking.create.mockImplementation(async (args: any) => ({
      id: "b1",
      ...validBooking,
      userId: "student-1",
      ...args.data,
    }));
    __mockPrisma.auditLog.create.mockResolvedValue({ id: "al-1" });

    const res = await request(app)
      .post(API)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`)
      .send(validBooking);

    expect(res.status).toBe(201);
    // 1h student booking is inside the 2h auto-approve window
    expect(res.body.booking.id).toBe("b1");
    expect(res.body.booking.status).toBe("APPROVED");
    expect(res.body.policyDecision.appliedStatus).toBe("APPROVED");
  });

  it("400 – rejects booking for a resource under maintenance", async () => {
    __mockPrisma.resource.findUnique.mockResolvedValue({
      id: "r1",
      deletedAt: null,
      blackoutPeriods: [],
      maintenanceWindows: [
        {
          id: "mw-1",
          startsAt: new Date(Date.now() - 3600000),
          endsAt: new Date(Date.now() + 3600000),
          reason: "HVAC service",
        },
      ],
    });

    const res = await request(app)
      .post(API)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`)
      .send(validBooking);

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/maintenance|blackout/i);
  });

  it("400 – rejects booking for a soft-deleted resource", async () => {
    __mockPrisma.resource.findUnique.mockResolvedValue({
      id: "r1",
      deletedAt: new Date(),
      maintenanceStart: null,
      maintenanceEnd: null,
      blackoutPeriods: null,
    });

    const res = await request(app)
      .post(API)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`)
      .send(validBooking);

    expect(res.status).toBe(400);
  });

  it("400 – rejects booking for a resource in blackout period", async () => {
    __mockPrisma.resource.findUnique.mockResolvedValue({
      id: "r1",
      deletedAt: null,
      maintenanceStart: null,
      maintenanceEnd: null,
      blackoutPeriods: [
        {
          start: new Date(Date.now() - 3600000).toISOString(),
          end: new Date(Date.now() + 3600000).toISOString(),
        },
      ],
    });

    const res = await request(app)
      .post(API)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`)
      .send(validBooking);

    expect(res.status).toBe(400);
  });

  it("409 – rejects overlapping booking", async () => {
    __mockPrisma.resource.findUnique.mockResolvedValue({
      id: "r1",
      deletedAt: null,
      maintenanceStart: null,
      maintenanceEnd: null,
      blackoutPeriods: null,
    });
    __mockPrisma.booking.findFirst.mockResolvedValue({ id: "existing-booking" });

    const res = await request(app)
      .post(API)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`)
      .send(validBooking);

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/conflicts/i);
  });

  it("404 – rejects booking for non-existent resource", async () => {
    __mockPrisma.resource.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post(API)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`)
      .send(validBooking);

    expect(res.status).toBe(404);
  });

  it("401 – rejects unauthenticated request", async () => {
    const res = await request(app).post(API).send(validBooking);
    expect(res.status).toBe(401);
  });
});

// ────────────────────────────────────────────
// GET /api/bookings/mine
// ────────────────────────────────────────────
describe("GET /api/bookings/mine", () => {
  it("200 – returns bookings for the authenticated user", async () => {
    __mockPrisma.booking.findMany.mockResolvedValue([
      { id: "b1", userId: "student-1", status: "PENDING" },
    ]);

    const res = await request(app)
      .get(`${API}/mine`)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });
});

// ────────────────────────────────────────────
// GET /api/bookings/:id
// ────────────────────────────────────────────
describe("GET /api/bookings/:id", () => {
  it("200 – returns booking to its owner", async () => {
    __mockPrisma.booking.findUnique.mockResolvedValue({
      id: "b1",
      userId: "student-1",
      status: "PENDING",
    });

    const res = await request(app)
      .get(`${API}/b1`)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`);

    expect(res.status).toBe(200);
  });

  it("403 – denies access to another user's booking", async () => {
    __mockPrisma.booking.findUnique.mockResolvedValue({
      id: "b1",
      userId: "other-user",
      status: "PENDING",
    });

    const res = await request(app)
      .get(`${API}/b1`)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`);

    expect(res.status).toBe(403);
  });

  it("200 – admin can view any booking", async () => {
    __mockPrisma.booking.findUnique.mockResolvedValue({
      id: "b1",
      userId: "other-user",
      status: "PENDING",
    });

    const res = await request(app)
      .get(`${API}/b1`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`);

    expect(res.status).toBe(200);
  });

  it("404 – returns 404 for non-existent booking", async () => {
    __mockPrisma.booking.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get(`${API}/nonexistent`)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`);

    expect(res.status).toBe(404);
  });
});

// ────────────────────────────────────────────
// POST /api/bookings/:id/cancel
// ────────────────────────────────────────────
describe("POST /api/bookings/:id/cancel", () => {
  it("200 – owner can cancel a PENDING booking", async () => {
    __mockPrisma.booking.findUnique.mockResolvedValue({
      id: "b1",
      userId: "student-1",
      status: "PENDING",
    });
    __mockPrisma.booking.update.mockResolvedValue({
      id: "b1",
      status: "CANCELLED",
      cancelledAt: new Date(),
    });
    __mockPrisma.auditLog.create.mockResolvedValue({ id: "al-1" });

    const res = await request(app)
      .post(`${API}/b1/cancel`)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`);

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("CANCELLED");
  });

  it("400 – cannot cancel a COMPLETED booking", async () => {
    __mockPrisma.booking.findUnique.mockResolvedValue({
      id: "b1",
      userId: "student-1",
      status: "COMPLETED",
    });

    const res = await request(app)
      .post(`${API}/b1/cancel`)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`);

    expect(res.status).toBe(400);
  });

  it("403 – cannot cancel another user's booking", async () => {
    __mockPrisma.booking.findUnique.mockResolvedValue({
      id: "b1",
      userId: "other-user",
      status: "PENDING",
    });

    const res = await request(app)
      .post(`${API}/b1/cancel`)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`);

    expect(res.status).toBe(403);
  });
});

// ────────────────────────────────────────────
// PATCH /api/bookings/:id/status (admin/approver)
// ────────────────────────────────────────────
describe("PATCH /api/bookings/:id/status", () => {
  it("200 – approver can approve a PENDING booking", async () => {
    __mockPrisma.booking.findUnique.mockResolvedValue({
      id: "b1",
      userId: "student-1",
      status: "PENDING",
    });
    __mockPrisma.booking.update.mockResolvedValue({
      id: "b1",
      status: "APPROVED",
    });
    __mockPrisma.auditLog.create.mockResolvedValue({ id: "al-1" });

    const res = await request(app)
      .patch(`${API}/b1/status`)
      .set("Cookie", `accessToken=${token("approver-1", "DEPARTMENT_APPROVER")}`)
      .send({ status: "APPROVED" });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("APPROVED");
  });

  it("400 – rejects invalid state transition (PENDING → COMPLETED)", async () => {
    __mockPrisma.booking.findUnique.mockResolvedValue({
      id: "b1",
      status: "PENDING",
    });

    const res = await request(app)
      .patch(`${API}/b1/status`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`)
      .send({ status: "COMPLETED" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/cannot transition/i);
  });

  it("403 – student cannot update booking status", async () => {
    const res = await request(app)
      .patch(`${API}/b1/status`)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`)
      .send({ status: "APPROVED" });

    expect(res.status).toBe(403);
  });
});

// ────────────────────────────────────────────
// GET /api/bookings/admin/all
// ────────────────────────────────────────────
describe("GET /api/bookings/admin/all", () => {
  it("200 – admin can list all bookings", async () => {
    __mockPrisma.booking.findMany.mockResolvedValue([
      { id: "b1" },
      { id: "b2" },
    ]);

    const res = await request(app)
      .get(`${API}/admin/all`)
      .set("Cookie", `accessToken=${token("admin-1", "ADMINISTRATOR")}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  it("403 – student cannot list all bookings", async () => {
    const res = await request(app)
      .get(`${API}/admin/all`)
      .set("Cookie", `accessToken=${token("student-1", "STUDENT")}`);

    expect(res.status).toBe(403);
  });
});
