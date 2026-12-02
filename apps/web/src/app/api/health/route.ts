import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      {
        status: 'online',
        database: 'connected',
        timestamp: new Date().toISOString(),
        service: 'LPU Campus Resource Booking API',
        version: '1.0.0',
      },
      { status: 200 }
    );
  } catch {
    const dbUrl = process.env.DATABASE_URL;
    const directUrl = process.env.DIRECT_URL;
    console.error('[health-diag]', {
      hasDatabaseUrl: typeof dbUrl === 'string' && dbUrl.length > 0,
      databaseUrlLength: dbUrl?.length ?? 0,
      databaseUrlValidProtocol:
        typeof dbUrl === 'string' &&
        (dbUrl.startsWith('postgresql://') || dbUrl.startsWith('postgres://')),
      hasDirectUrl: typeof directUrl === 'string' && directUrl.length > 0,
      directUrlLength: directUrl?.length ?? 0,
      directUrlValidProtocol:
        typeof directUrl === 'string' &&
        (directUrl.startsWith('postgresql://') || directUrl.startsWith('postgres://')),
    });
    return NextResponse.json(
      {
        status: 'degraded',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
        service: 'LPU Campus Resource Booking API',
        version: '1.0.0',
      },
      { status: 503 }
    );
  }
}
