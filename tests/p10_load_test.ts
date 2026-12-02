import { prisma } from '../apps/backend/src/lib/prisma';
import { Role } from '@prisma/client';
import http from 'http';
import jwt from 'jsonwebtoken';
import { app } from '../apps/backend/src/index';

const JWT_SECRET = process.env.JWT_SECRET || 'lpu_campus_secret_key_2026_production';
let targetPort = 5001;

interface LoadTestOptions {
  concurrency: number;
  totalRequests: number;
}

interface BenchmarkResult {
  endpoint: string;
  totalRequests: number;
  concurrency: number;
  successCount: number;
  errorCount: number;
  p50: number;
  p90: number;
  p95: number;
  p99: number;
  avg: number;
  min: number;
  max: number;
  durationMs: number;
  rps: number;
}

function sendHttpRequest(
  path: string,
  method: string,
  headers: Record<string, string>,
  body?: string
): Promise<{ statusCode: number; durationMs: number }> {
  return new Promise((resolve, reject) => {
    const start = process.hrtime.bigint();
    const req = http.request(
      {
        hostname: 'localhost',
        port: targetPort,
        path,
        method,
        headers,
      },
      (res) => {
        res.on('data', () => {});
        res.on('end', () => {
          const end = process.hrtime.bigint();
          const durationMs = Number(end - start) / 1_000_000;
          resolve({ statusCode: res.statusCode || 500, durationMs });
        });
      }
    );

    req.on('error', (err) => {
      const end = process.hrtime.bigint();
      const durationMs = Number(end - start) / 1_000_000;
      resolve({ statusCode: 500, durationMs });
    });

    if (body) req.write(body);
    req.end();
  });
}

async function benchmarkEndpoint(
  name: string,
  path: string,
  method: string,
  headers: Record<string, string>,
  body: any,
  options: LoadTestOptions
): Promise<BenchmarkResult> {
  const { concurrency, totalRequests } = options;
  const latencies: number[] = [];
  let successCount = 0;
  let errorCount = 0;

  const bodyStr = body ? JSON.stringify(body) : undefined;
  const overallStart = Date.now();

  let completedRequests = 0;
  let currentActive = 0;

  await new Promise<void>((resolve) => {
    function launchNext() {
      if (completedRequests >= totalRequests) {
        if (currentActive === 0) resolve();
        return;
      }

      currentActive++;
      sendHttpRequest(path, method, headers, bodyStr)
        .then((res) => {
          latencies.push(res.durationMs);
          if (res.statusCode >= 200 && res.statusCode < 400) {
            successCount++;
          } else {
            errorCount++;
          }
        })
        .finally(() => {
          currentActive--;
          completedRequests++;
          if (completedRequests < totalRequests) {
            launchNext();
          } else if (currentActive === 0) {
            resolve();
          }
        });
    }

    // Ramp up to target concurrency
    for (let i = 0; i < concurrency && i < totalRequests; i++) {
      launchNext();
    }
  });

  const durationMs = Date.now() - overallStart;
  latencies.sort((a, b) => a - b);

  const getPercentile = (p: number) => {
    if (latencies.length === 0) return 0;
    const index = Math.ceil((p / 100) * latencies.length) - 1;
    return Math.round(latencies[Math.max(0, index)] * 10) / 10;
  };

  const avg = latencies.length > 0 ? Math.round((latencies.reduce((a, b) => a + b, 0) / latencies.length) * 10) / 10 : 0;
  const rps = durationMs > 0 ? Math.round((completedRequests / (durationMs / 1000)) * 10) / 10 : 0;

  return {
    endpoint: name,
    totalRequests,
    concurrency,
    successCount,
    errorCount,
    p50: getPercentile(50),
    p90: getPercentile(90),
    p95: getPercentile(95),
    p99: getPercentile(99),
    avg,
    min: Math.round((latencies[0] || 0) * 10) / 10,
    max: Math.round((latencies[latencies.length - 1] || 0) * 10) / 10,
    durationMs,
    rps,
  };
}

async function runLoadTests() {
  console.log('--- STARTING P10 200 CONCURRENT USERS LOAD BENCHMARK ---');

  // Start dedicated test HTTP server on ephemeral port
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  targetPort = (server.address() as any).port;

  // Obtain test users
  const approver = await prisma.user.findFirst({
    where: { role: Role.DEPARTMENT_APPROVER },
  });
  const student = await prisma.user.findFirst({
    where: { role: Role.STUDENT },
  });

  if (!approver || !student) {
    throw new Error('Approver or student fixture not found.');
  }

  const approverToken = jwt.sign({ id: approver.id, role: approver.role }, JWT_SECRET, { expiresIn: '1h' });
  const studentToken = jwt.sign({ id: student.id, role: student.role }, JWT_SECRET, { expiresIn: '1h' });

  const resource = await prisma.resource.findFirst({
    where: { isAvailableNow: true },
  });

  const CONCURRENCY = 200;
  const TOTAL_REQUESTS_PER_ENDPOINT = 1000;

  console.log(`Parameters: Concurrency = ${CONCURRENCY}, Total requests per target = ${TOTAL_REQUESTS_PER_ENDPOINT}`);
  console.log('Target SLA: p95 latency < 500 ms\n');

  // Benchmark 1: Approvals Queue
  console.log('1. Benchmarking Approver Queue (/api/approvals?status=PENDING)...');
  const resApprovals = await benchmarkEndpoint(
    'GET /api/approvals?status=PENDING',
    '/api/approvals?status=PENDING',
    'GET',
    { Authorization: `Bearer ${approverToken}` },
    null,
    { concurrency: CONCURRENCY, totalRequests: TOTAL_REQUESTS_PER_ENDPOINT }
  );

  // Benchmark 2: Resource Availability
  console.log('2. Benchmarking Resource Catalog & Availability (/api/resources)...');
  const resAvailability = await benchmarkEndpoint(
    'GET /api/resources',
    '/api/resources',
    'GET',
    { Authorization: `Bearer ${studentToken}` },
    null,
    { concurrency: CONCURRENCY, totalRequests: TOTAL_REQUESTS_PER_ENDPOINT }
  );

  // Benchmark 3: Booking List & My Bookings
  console.log('3. Benchmarking Bookings Endpoint (/api/bookings)...');
  const resBookings = await benchmarkEndpoint(
    'GET /api/bookings?myOnly=true',
    '/api/bookings?myOnly=true',
    'GET',
    { Authorization: `Bearer ${studentToken}` },
    null,
    { concurrency: CONCURRENCY, totalRequests: TOTAL_REQUESTS_PER_ENDPOINT }
  );

  // Print results
  const results = [resApprovals, resAvailability, resBookings];
  console.log('\n========================================================================================');
  console.log('LOAD TEST BENCHMARK RESULTS (200 CONCURRENT CLIENTS)');
  console.log('========================================================================================');
  console.table(
    results.map((r) => ({
      Endpoint: r.endpoint,
      Reqs: r.totalRequests,
      Success: r.successCount,
      RPS: r.rps,
      Avg: `${r.avg}ms`,
      p50: `${r.p50}ms`,
      p90: `${r.p90}ms`,
      p95: `${r.p95}ms`,
      p99: `${r.p99}ms`,
      'p95 < 500ms': r.p95 < 500 ? 'YES (PASS)' : 'NO (FAIL)',
    }))
  );

  const allPassedP95 = results.every((r) => r.p95 < 500);
  server.close();
  await prisma.$disconnect();

  if (allPassedP95) {
    console.log('SUCCESS: All endpoints achieved p95 latency under 500ms target under 200 concurrent users.');
    process.exit(0);
  } else {
    console.error('FAILURE: One or more endpoints exceeded 500ms p95 threshold.');
    process.exit(1);
  }
}

if (require.main === module) {
  runLoadTests();
}

export { runLoadTests };
