import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

globalForPrisma.prisma = prisma;

const TRANSIENT_PRISMA_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'P2024']);

export function isTransientDbError(err: any): boolean {
  const code = typeof err?.code === 'string' ? err.code : '';
  if (TRANSIENT_PRISMA_CODES.has(code)) return true;
  const msg = String(err?.message || '').toLowerCase();
  return (
    msg.includes("can't reach database server") ||
    msg.includes('connection reset') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('server has closed the connection') ||
    msg.includes('timed out fetching a new connection')
  );
}

/**
 * Bounded retry helper for transient Neon autosuspend / cold-start errors.
 * Never calls $disconnect() on the shared PrismaClient so concurrent requests stay safe.
 */
export async function withDbRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 1500
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (!isTransientDbError(err) || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs * attempt));
    }
  }
  throw lastError;
}

export default prisma;
