import { NextResponse } from 'next/server';
import { prisma, isTransientDbError, withDbRetry } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const startedAt = Date.now();
  const dbUrl = process.env.DATABASE_URL;
  const hasValidDbProtocol =
    typeof dbUrl === 'string' &&
    (dbUrl.startsWith('postgresql://') || dbUrl.startsWith('postgres://'));

  if (!hasValidDbProtocol) {
    return NextResponse.json(
      {
        status: 'misconfigured',
        database: 'disconnected',
        reason: 'configuration_error',
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
        service: 'LPU Campus Resource Booking API',
        version: '1.0.0',
      },
      { status: 500 }
    );
  }

  try {
    await withDbRetry(() => prisma.$queryRaw`SELECT 1`, 4, 1500);
    return NextResponse.json(
      {
        status: 'online',
        database: 'connected',
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
        service: 'LPU Campus Resource Booking API',
        version: '1.0.0',
      },
      { status: 200 }
    );
  } catch (err: any) {
    const transient = isTransientDbError(err);
    console.error('[health-diag]', {
      errorName: err?.name || 'Error',
      errorCode: err?.code || null,
      transient,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json(
      {
        status: transient ? 'degraded' : 'error',
        database: 'disconnected',
        reason: transient ? 'transient_unavailable' : 'database_error',
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
        service: 'LPU Campus Resource Booking API',
        version: '1.0.0',
      },
      { status: 503 }
    );
  }
}
