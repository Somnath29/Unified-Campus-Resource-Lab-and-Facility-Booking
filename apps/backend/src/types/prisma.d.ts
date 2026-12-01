// Stub declarations for @prisma/client when the real package cannot be generated.
// Provides enough type surface for TypeScript to compile and for tests to mock.

declare module "@prisma/client" {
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

  export interface User {
    id: string;
    email: string;
    passwordHash: string;
    role: Role;
    isActive: boolean;
    isEmailVerified: boolean;
    name: string | null;
    regNo: string | null;
    departmentId: string | null;
    failedLoginCount: number;
    lockedUntil: Date | null;
    passwordChangedAt: Date;
    createdAt: Date;
    updatedAt: Date;
  }

  export interface Session {
    id: string;
    userId: string;
    refreshTokenHash: string;
    userAgent: string | null;
    ip: string | null;
    expiresAt: Date;
    revokedAt: Date | null;
    createdAt: Date;
  }

  export interface Resource {
    id: string;
    name: string;
    description: string | null;
    location: string | null;
    capacity: number | null;
    deletedAt: Date | null;
    maintenanceStart: Date | null;
    maintenanceEnd: Date | null;
    blackoutPeriods: any;
    operatingHours: any;
    equipmentDetails: any;
    vehicleDetails: any;
    createdAt: Date;
    updatedAt: Date;
  }

  export interface Booking {
    id: string;
    userId: string;
    resourceId: string;
    title: string;
    description: string | null;
    startTime: Date;
    endTime: Date;
    status: BookingStatus;
    checkedInAt: Date | null;
    cancelledAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }

  export interface AuditLog {
    id: string;
    actorId: string;
    action: string;
    entityId: string;
    entityType: string;
    before: any;
    after: any;
    createdAt: Date;
  }

  export interface DepartmentPolicy {
    id: string;
    departmentId: string;
    maxAdvanceDays: number;
    maxBookingHoursPerWeek: number;
    autoApproveStudentHours: boolean;
    requireFacultyEndorsement: boolean;
    autoReleaseMinutes: number;
    blackoutPeriods: any;
    createdAt: Date;
    updatedAt: Date;
  }

  // Minimal delegate shapes for Prisma model access
  interface PrismaDelegate {
    findUnique(args: any): Promise<any>;
    findFirst(args: any): Promise<any>;
    findMany(args?: any): Promise<any[]>;
    create(args: any): Promise<any>;
    update(args: any): Promise<any>;
    updateMany(args: any): Promise<any>;
    delete(args: any): Promise<any>;
    deleteMany(args?: any): Promise<any>;
    count(args?: any): Promise<number>;
    upsert(args: any): Promise<any>;
  }

  export class PrismaClient {
    user: PrismaDelegate;
    session: PrismaDelegate;
    resource: PrismaDelegate;
    booking: PrismaDelegate;
    auditLog: PrismaDelegate;
    passwordResetToken: PrismaDelegate;
    emailVerificationToken: PrismaDelegate;
    departmentPolicy: PrismaDelegate;
    timetableSlot: PrismaDelegate;

    $connect(): Promise<void>;
    $disconnect(): Promise<void>;
    $transaction(args: any[]): Promise<any[]>;
    $transaction<T>(fn: (prisma: PrismaClient) => Promise<T>): Promise<T>;
    $queryRaw(query: TemplateStringsArray, ...values: any[]): Promise<any>;
  }

  export const Prisma: any;
}
