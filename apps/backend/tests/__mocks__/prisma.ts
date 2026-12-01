// tests/__mocks__/prisma.ts
// Full mock of @prisma/client for unit testing without a real database.

export enum Role {
  STUDENT = "STUDENT",
  FACULTY = "FACULTY",
  DEPARTMENT_APPROVER = "DEPARTMENT_APPROVER",
  ADMINISTRATOR = "ADMINISTRATOR",
}

export enum BookingStatus {
  PENDING = "PENDING",
  APPROVED = "APPROVED",
  CONFIRMED = "CONFIRMED",
  REJECTED = "REJECTED",
  CANCELLED = "CANCELLED",
  CHECKED_IN = "CHECKED_IN",
  NO_SHOW = "NO_SHOW",
  COMPLETED = "COMPLETED",
}

let mockIdSeq = 0;

// Defaults the services rely on when a test does not configure a method.
// find* return null / [] so "not found" checks behave like real Prisma.
function defaultImpl(method: string): ((...args: any[]) => Promise<any>) | undefined {
  switch (method) {
    case "findUnique":
    case "findFirst":
      return async () => null;
    case "findMany":
      return async () => [];
    case "updateMany":
    case "deleteMany":
      return async () => ({ count: 0 });
    case "count":
      return async () => 0;
    case "create":
      // Echo the data with an id so created records are usable in assertions.
      return async (args: any) => ({ id: `mock-${++mockIdSeq}`, ...(args?.data ?? {}) });
    default:
      return undefined;
  }
}

function createMockDelegate() {
  const delegate: Record<string, jest.Mock> = {};
  for (const method of [
    "findUnique",
    "findFirst",
    "findMany",
    "create",
    "update",
    "updateMany",
    "delete",
    "deleteMany",
    "count",
    "upsert",
  ]) {
    const impl = defaultImpl(method);
    delegate[method] = impl ? jest.fn().mockImplementation(impl) : jest.fn();
  }
  return delegate;
}

// Shared singleton so tests can access and configure mocks
const mockPrismaInstance: any = {
  user: createMockDelegate(),
  session: createMockDelegate(),
  resource: createMockDelegate(),
  booking: createMockDelegate(),
  auditLog: createMockDelegate(),
  passwordResetToken: createMockDelegate(),
  emailVerificationToken: createMockDelegate(),
  departmentPolicy: createMockDelegate(),
  department: createMockDelegate(),
  blackoutPeriod: createMockDelegate(),
  maintenanceWindow: createMockDelegate(),
  timetableSlot: createMockDelegate(),
  $connect: jest.fn().mockResolvedValue(undefined),
  $disconnect: jest.fn().mockResolvedValue(undefined),
  $transaction: jest.fn().mockImplementation(async (args: any) => {
    if (typeof args === "function") return args(mockPrismaInstance);
    return Promise.all(args);
  }),
  $queryRaw: jest.fn().mockResolvedValue([{ "?column?": 1 }]),
};

export class PrismaClient {
  user = mockPrismaInstance.user;
  session = mockPrismaInstance.session;
  resource = mockPrismaInstance.resource;
  booking = mockPrismaInstance.booking;
  auditLog = mockPrismaInstance.auditLog;
  passwordResetToken = mockPrismaInstance.passwordResetToken;
  emailVerificationToken = mockPrismaInstance.emailVerificationToken;
  departmentPolicy = mockPrismaInstance.departmentPolicy;
  department = mockPrismaInstance.department;
  blackoutPeriod = mockPrismaInstance.blackoutPeriod;
  maintenanceWindow = mockPrismaInstance.maintenanceWindow;
  timetableSlot = mockPrismaInstance.timetableSlot;
  $connect = mockPrismaInstance.$connect;
  $disconnect = mockPrismaInstance.$disconnect;
  $transaction = mockPrismaInstance.$transaction;
  $queryRaw = mockPrismaInstance.$queryRaw;
}

export const Prisma: any = {};

// Export the singleton so tests can configure mock return values
export const __mockPrisma = mockPrismaInstance;

// Helper to reset all mocks between tests, restoring the defaults above.
export function resetAllMocks() {
  for (const key of Object.keys(mockPrismaInstance)) {
    const delegate = mockPrismaInstance[key];
    if (delegate && typeof delegate === "object") {
      for (const method of Object.keys(delegate)) {
        if (typeof delegate[method]?.mockReset === "function") {
          delegate[method].mockReset();
          const impl = defaultImpl(method);
          if (impl) delegate[method].mockImplementation(impl);
        }
      }
    }
  }
  mockPrismaInstance.$transaction.mockImplementation(async (args: any) => {
    if (typeof args === "function") return args(mockPrismaInstance);
    return Promise.all(args);
  });
  mockPrismaInstance.$queryRaw.mockResolvedValue([{ "?column?": 1 }]);
}
