// src/services/__tests__/userService.test.ts
// Unit tests for the admin user-management service handlers.
// Prisma is replaced by the shared in-memory mock (see jest.config.js).

import {
  listUsers,
  updateUserRole,
  updateUserStatus,
  createUser,
  resetUserPassword,
} from "../userService";
import { __mockPrisma, resetAllMocks } from "../../../tests/__mocks__/prisma";

jest.mock("../email", () => ({ sendEmail: jest.fn() }));
jest.mock("../auditLog", () => ({ auditLog: jest.fn() }));

const { sendEmail } = require("../email");

const admin = {
  id: "admin-1",
  email: "admin@test.com",
  role: "ADMINISTRATOR",
  isActive: true,
  passwordHash: "hash",
  passwordChangedAt: new Date(),
};

const student = {
  id: "user-1",
  email: "user@test.com",
  role: "STUDENT",
  isActive: true,
  passwordHash: "hash",
  passwordChangedAt: new Date(),
};

function jsonRes() {
  return { status: jest.fn().mockReturnThis(), json: jest.fn() };
}

beforeEach(() => {
  resetAllMocks();
  sendEmail.mockClear();
  __mockPrisma.user.findUnique.mockImplementation(async (args: any) => {
    if (args.where.id === admin.id || args.where.email === admin.email) return admin;
    if (args.where.id === student.id || args.where.email === student.email) return student;
    return null;
  });
});

describe("User Management Service", () => {
  describe("listUsers", () => {
    it("returns a paginated envelope", async () => {
      __mockPrisma.user.findMany.mockResolvedValue([student]);
      __mockPrisma.user.count.mockResolvedValue(1);

      const res: any = jsonRes();
      await listUsers({ query: { page: "1", limit: "10" }, user: { sub: admin.id } } as any, res, jest.fn());

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ data: [student], total: 1, page: 1, limit: 10 })
      );
    });

    it("passes a role filter to the query", async () => {
      __mockPrisma.user.findMany.mockResolvedValue([]);
      const res: any = jsonRes();

      await listUsers(
        { query: { role: "ADMINISTRATOR" }, user: { sub: admin.id } } as any,
        res,
        jest.fn()
      );

      expect(__mockPrisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ role: "ADMINISTRATOR" }) })
      );
    });

    it("searches across email, name and regNo", async () => {
      __mockPrisma.user.findMany.mockResolvedValue([]);
      const res: any = jsonRes();

      await listUsers(
        { query: { search: "admin" }, user: { sub: admin.id } } as any,
        res,
        jest.fn()
      );

      const where = __mockPrisma.user.findMany.mock.calls[0][0].where;
      expect(where.OR).toEqual(
        expect.arrayContaining([
          { email: { contains: "admin", mode: "insensitive" } },
          { name: { contains: "admin", mode: "insensitive" } },
          { regNo: { contains: "admin", mode: "insensitive" } },
        ])
      );
    });
  });

  describe("updateUserRole", () => {
    it("prevents self-demotion from ADMINISTRATOR", async () => {
      const res: any = jsonRes();
      await updateUserRole(
        { params: { id: admin.id }, body: { role: "STUDENT" }, user: { sub: admin.id } } as any,
        res,
        jest.fn()
      );

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.stringMatching(/Cannot demote yourself/) })
      );
      expect(__mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it("prevents demoting the last active administrator", async () => {
      __mockPrisma.user.count.mockResolvedValue(1);

      const res: any = jsonRes();
      await updateUserRole(
        { params: { id: admin.id }, body: { role: "FACULTY" }, user: { sub: student.id } } as any,
        res,
        jest.fn()
      );

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.stringMatching(/last active ADMINISTRATOR/) })
      );
    });

    it("allows a valid role change and audits it", async () => {
      __mockPrisma.user.update.mockResolvedValue({ id: student.id, role: "FACULTY", isActive: true });

      const res: any = jsonRes();
      await updateUserRole(
        { params: { id: student.id }, body: { role: "FACULTY" }, user: { sub: admin.id } } as any,
        res,
        jest.fn()
      );

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ id: student.id, role: "FACULTY" })
      );
      const { auditLog } = require("../auditLog");
      expect(auditLog).toHaveBeenCalledWith(
        expect.objectContaining({ action: "USER_ROLE_CHANGE", entityId: student.id })
      );
    });

    it("404s for an unknown user", async () => {
      const res: any = jsonRes();
      await updateUserRole(
        { params: { id: "missing" }, body: { role: "STUDENT" }, user: { sub: admin.id } } as any,
        res,
        jest.fn()
      );

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  describe("updateUserStatus", () => {
    it("prevents self-deactivation", async () => {
      const res: any = jsonRes();
      await updateUserStatus(
        { params: { id: admin.id }, body: { isActive: false }, user: { sub: admin.id } } as any,
        res,
        jest.fn()
      );

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.stringMatching(/Cannot deactivate yourself/) })
      );
    });

    it("prevents deactivating the last active administrator", async () => {
      __mockPrisma.user.count.mockResolvedValue(1);

      const res: any = jsonRes();
      await updateUserStatus(
        { params: { id: admin.id }, body: { isActive: false }, user: { sub: student.id } } as any,
        res,
        jest.fn()
      );

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.stringMatching(/last active ADMINISTRATOR/) })
      );
    });

    it("revokes sessions when deactivating a user", async () => {
      __mockPrisma.user.update.mockResolvedValue({
        id: student.id,
        role: "STUDENT",
        isActive: false,
      });

      const res: any = jsonRes();
      await updateUserStatus(
        { params: { id: student.id }, body: { isActive: false }, user: { sub: admin.id } } as any,
        res,
        jest.fn()
      );

      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ isActive: false }));
      expect(__mockPrisma.session.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ userId: student.id, revokedAt: null }),
          data: expect.objectContaining({ revokedAt: expect.any(Date) }),
        })
      );
    });
  });

  describe("createUser", () => {
    it("creates a user and sends an invitation email", async () => {
      __mockPrisma.user.create.mockResolvedValue({
        id: "new-1",
        email: "newuser@test.com",
        name: "New User",
        role: "STUDENT",
        isActive: true,
      });

      const res: any = jsonRes();
      await createUser(
        {
          body: { email: "newuser@test.com", name: "New User", role: "STUDENT" },
          user: { sub: admin.id },
        } as any,
        res,
        jest.fn()
      );

      expect(res.status).toHaveBeenCalledWith(201);
      expect(sendEmail).toHaveBeenCalledWith(
        "newuser@test.com",
        expect.any(String),
        expect.stringMatching(/invited/i)
      );
      expect(__mockPrisma.user.create).toHaveBeenCalledTimes(1);
    });

    it("rejects a duplicate email", async () => {
      const res: any = jsonRes();
      await createUser(
        {
          body: { email: student.email, name: "Duplicate", role: "STUDENT" },
          user: { sub: admin.id },
        } as any,
        res,
        jest.fn()
      );

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.stringMatching(/already exists/) })
      );
      expect(__mockPrisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe("resetUserPassword", () => {
    it("sends a password reset email", async () => {
      const res: any = jsonRes();
      await resetUserPassword(
        { params: { id: student.id }, user: { sub: admin.id } } as any,
        res,
        jest.fn()
      );

      expect(__mockPrisma.passwordResetToken.create).toHaveBeenCalledTimes(1);
      expect(sendEmail).toHaveBeenCalledWith(
        student.email,
        expect.stringMatching(/password reset/i),
        expect.any(String)
      );
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.stringMatching(/reset email sent/i) })
      );
    });

    it("404s for an unknown user", async () => {
      const res: any = jsonRes();
      await resetUserPassword(
        { params: { id: "missing" }, user: { sub: admin.id } } as any,
        res,
        jest.fn()
      );

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });
});
