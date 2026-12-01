// src/services/auditLog.ts
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface AuditLogInput {
  actorId: string;
  action: string;
  entityId: string;
  entityType: string;
  before?: any;
  after?: any;
}

export async function auditLog(input: AuditLogInput) {
  return prisma.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      entityId: input.entityId,
      entityType: input.entityType,
      before: input.before ?? undefined,
      after: input.after ?? undefined,
    },
  });
}
