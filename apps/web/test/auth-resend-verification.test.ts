/**
 * Automated Test Suite for POST /api/auth/resend-verification
 * Run with: npx tsx --tsconfig apps/web/tsconfig.json apps/web/test/auth-resend-verification.test.ts
 */

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/prisma';
import { Role } from '@prisma/client';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (cond) {
    console.log(`  ✓ PASSED: ${msg}`);
    passed++;
  } else {
    console.error(`  ❌ FAILED: ${msg}`);
    failed++;
    throw new Error(`Assertion failed: ${msg}`);
  }
}

async function postResend(email: string, ipSuffix = '1') {
  const res = await fetch(`${BASE_URL}/api/auth/resend-verification`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': `10.0.0.${ipSuffix}`,
    },
    body: JSON.stringify({ email }),
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body, text };
}

async function main() {
  console.log('\n======================================================');
  console.log('🚀 INITIALIZING RESEND-VERIFICATION TEST SUITE');
  console.log('======================================================\n');

  const ts = Date.now();
  const unverifiedEmail = `resend.unverified.${ts}@lpu.in`;
  const verifiedEmail = `resend.verified.${ts}@lpu.in`;
  const oldHash = crypto.createHash('sha256').update(`old-token-${ts}`).digest('hex');
  const pwHash = await bcrypt.hash('TestPass123!', 10);

  const unverifiedUser = await prisma.user.create({
    data: {
      email: unverifiedEmail,
      passwordHash: pwHash,
      name: 'Unverified Student',
      role: Role.STUDENT,
      department: 'School of Computer Science & Engineering',
      emailVerified: false,
      emailVerificationTokenHash: oldHash,
      emailVerificationExpiresAt: new Date(Date.now() - 3600 * 1000),
    },
  });

  const verifiedUser = await prisma.user.create({
    data: {
      email: verifiedEmail,
      passwordHash: pwHash,
      name: 'Verified Student',
      role: Role.STUDENT,
      department: 'School of Computer Science & Engineering',
      emailVerified: true,
    },
  });

  try {
    // 1. Non-LPU email rejected
    const badDomain = await postResend('user@gmail.com', '10');
    assert(badDomain.status === 400, 'Non-@lpu.in email rejected with 400');

    // 2. Non-existent email returns generic 200 (no enumeration)
    const unknown = await postResend(`nobody.${ts}@lpu.in`, '11');
    assert(unknown.status === 200 && unknown.body.sent === true, 'Unknown @lpu.in email returns generic 200');

    // 3. Verified user returns generic 200 and does not set token
    const verifiedRes = await postResend(verifiedEmail, '12');
    assert(verifiedRes.status === 200 && verifiedRes.body.sent === true, 'Verified user returns generic 200');
    const verifiedAfter = await prisma.user.findUnique({ where: { id: verifiedUser.id } });
    assert(
      verifiedAfter!.emailVerified === true && verifiedAfter!.emailVerificationTokenHash === null,
      'Verified user remains verified with null token hash'
    );

    // 4. Unverified user rotates token hash, sets future expiry, records delivery + audit log
    const r1 = await postResend(unverifiedEmail, '13');
    assert(r1.status === 200 && r1.body.sent === true, 'Unverified user resend returns 200');
    assert(
      !r1.text.includes('emailVerificationTokenHash') && !r1.body.token,
      'Response never exposes token or hash'
    );

    const updatedUnverified = await prisma.user.findUnique({ where: { id: unverifiedUser.id } });
    assert(
      Boolean(updatedUnverified!.emailVerificationTokenHash) &&
        updatedUnverified!.emailVerificationTokenHash !== oldHash,
      'Verification token hash rotated in DB'
    );
    assert(
      Boolean(updatedUnverified!.emailVerificationExpiresAt) &&
        updatedUnverified!.emailVerificationExpiresAt!.getTime() > Date.now() + 23 * 3600 * 1000,
      'Verification expiry updated to ~24h in future'
    );

    const delivery = await prisma.notificationDelivery.findFirst({
      where: { userId: unverifiedUser.id, notificationType: 'EMAIL_VERIFICATION' },
    });
    assert(Boolean(delivery), 'NotificationDelivery record created');

    const audit = await prisma.auditLog.findFirst({
      where: { userId: unverifiedUser.id, action: 'EMAIL_VERIFICATION_RESENT' },
    });
    assert(Boolean(audit), 'AuditLog EMAIL_VERIFICATION_RESENT created');

    // 5. Rate limiting after 3 requests for same email
    const r2 = await postResend(unverifiedEmail, '14');
    const r3 = await postResend(unverifiedEmail, '15');
    const r4 = await postResend(unverifiedEmail, '16');
    assert(r2.status === 200 && r3.status === 200, '2nd and 3rd resend requests succeed');
    assert(r4.status === 429, '4th resend request within 15m rejected with 429');
  } finally {
    await prisma.notificationDelivery.deleteMany({
      where: { userId: { in: [unverifiedUser.id, verifiedUser.id] } },
    });
    await prisma.auditLog.deleteMany({
      where: { userId: { in: [unverifiedUser.id, verifiedUser.id] } },
    });
    await prisma.rateLimitBucket.deleteMany({
      where: { key: { contains: `${ts}` } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [unverifiedUser.id, verifiedUser.id] } },
    });
  }

  console.log('\n======================================================');
  console.log(`🎉 RESEND-VERIFICATION TESTS COMPLETED: ${passed} passed, ${failed} failed`);
  console.log('======================================================\n');
}

main()
  .catch((err) => {
    console.error('❌ RESEND-VERIFICATION TEST RUNNER ABORTED:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
