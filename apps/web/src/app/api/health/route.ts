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
