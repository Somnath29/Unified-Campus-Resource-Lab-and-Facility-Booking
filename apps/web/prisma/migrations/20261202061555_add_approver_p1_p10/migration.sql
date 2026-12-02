-- CreateEnum
CREATE TYPE "PreemptionStatus" AS ENUM ('PENDING_ADMIN_CONFIRMATION', 'COMPLETED', 'REJECTED', 'UNDONE');

-- AlterEnum
ALTER TYPE "BookingStatus" ADD VALUE 'NEEDS_INFO';

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "decidedAt" TIMESTAMP(3),
ADD COLUMN     "decidedById" TEXT,
ADD COLUMN     "departmentRefId" TEXT,
ADD COLUMN     "slaDueAt" TIMESTAMP(3),
ADD COLUMN     "slaEscalated" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "slaEscalatedAt" TIMESTAMP(3),
ADD COLUMN     "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "DepartmentPolicy" ADD COLUMN     "approvalSlaHours" INTEGER NOT NULL DEFAULT 24,
ADD COLUMN     "escalateToRole" "Role" NOT NULL DEFAULT 'ADMINISTRATOR';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "awayMessage" TEXT,
ADD COLUMN     "isAway" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Department" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApproverAssignment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApproverAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Delegation" (
    "id" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Delegation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingComment" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "isInternal" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookingComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApprovalDecision" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "approverId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT,
    "before" JSONB,
    "after" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApprovalDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PreemptionRecord" (
    "id" TEXT NOT NULL,
    "targetBookingId" TEXT NOT NULL,
    "bumpedBookingId" TEXT NOT NULL,
    "initiatorId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "requiresAdminConfirmation" BOOLEAN NOT NULL DEFAULT false,
    "adminApproverId" TEXT,
    "adminConfirmedAt" TIMESTAMP(3),
    "status" "PreemptionStatus" NOT NULL DEFAULT 'COMPLETED',
    "canUndoUntil" TIMESTAMP(3),
    "undoneAt" TIMESTAMP(3),
    "undoneById" TEXT,
    "undoReason" TEXT,
    "bumpedOriginalCheckInToken" TEXT,
    "bumpedOriginalReleaseDeadline" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PreemptionRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Department_code_key" ON "Department"("code");

-- CreateIndex
CREATE INDEX "ApproverAssignment_departmentId_idx" ON "ApproverAssignment"("departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "ApproverAssignment_userId_departmentId_key" ON "ApproverAssignment"("userId", "departmentId");

-- CreateIndex
CREATE INDEX "Delegation_fromUserId_revokedAt_startsAt_endsAt_idx" ON "Delegation"("fromUserId", "revokedAt", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "Delegation_toUserId_revokedAt_startsAt_endsAt_idx" ON "Delegation"("toUserId", "revokedAt", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "BookingComment_bookingId_createdAt_idx" ON "BookingComment"("bookingId", "createdAt");

-- CreateIndex
CREATE INDEX "ApprovalDecision_bookingId_idx" ON "ApprovalDecision"("bookingId");

-- CreateIndex
CREATE INDEX "ApprovalDecision_approverId_idx" ON "ApprovalDecision"("approverId");

-- CreateIndex
CREATE INDEX "PreemptionRecord_targetBookingId_idx" ON "PreemptionRecord"("targetBookingId");

-- CreateIndex
CREATE INDEX "PreemptionRecord_bumpedBookingId_idx" ON "PreemptionRecord"("bumpedBookingId");

-- CreateIndex
CREATE INDEX "PreemptionRecord_status_idx" ON "PreemptionRecord"("status");

-- CreateIndex
CREATE INDEX "Booking_slaDueAt_status_idx" ON "Booking"("slaDueAt", "status");

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_departmentRefId_fkey" FOREIGN KEY ("departmentRefId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApproverAssignment" ADD CONSTRAINT "ApproverAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApproverAssignment" ADD CONSTRAINT "ApproverAssignment_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delegation" ADD CONSTRAINT "Delegation_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delegation" ADD CONSTRAINT "Delegation_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Delegation" ADD CONSTRAINT "Delegation_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingComment" ADD CONSTRAINT "BookingComment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingComment" ADD CONSTRAINT "BookingComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalDecision" ADD CONSTRAINT "ApprovalDecision_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalDecision" ADD CONSTRAINT "ApprovalDecision_approverId_fkey" FOREIGN KEY ("approverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreemptionRecord" ADD CONSTRAINT "PreemptionRecord_targetBookingId_fkey" FOREIGN KEY ("targetBookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreemptionRecord" ADD CONSTRAINT "PreemptionRecord_bumpedBookingId_fkey" FOREIGN KEY ("bumpedBookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreemptionRecord" ADD CONSTRAINT "PreemptionRecord_initiatorId_fkey" FOREIGN KEY ("initiatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreemptionRecord" ADD CONSTRAINT "PreemptionRecord_adminApproverId_fkey" FOREIGN KEY ("adminApproverId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
