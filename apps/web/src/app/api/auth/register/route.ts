import crypto from 'crypto';
import { cookies } from 'next/headers';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { created, fail, withErrorHandling } from '@/lib/api-response';
import { createSessionAndToken } from '@/lib/auth';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { buildRegisterSchema } from '@/lib/registration';
import { Role, DeliveryStatus } from '@prisma/client';
import { EmailService } from '@/services/emailService';
import { escapeHtml } from '@/lib/email-templates';
import env from '@/config/env';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withErrorHandling(async (request: Request) => {
  const ip = getClientIp(request);
  await enforceRateLimit({
    key: `register:ip:${ip}`,
    maxRequests: 10,
    windowSeconds: 15 * 60,
    label: 'registration requests',
  });

  const body = await request.json();
  const data = buildRegisterSchema(env.DEMO_MODE).parse(body);
  const emailLower = data.email.toLowerCase();

  const existing = await prisma.user.findUnique({
    where: { email: emailLower },
  });

  if (existing) {
    return fail(
      409,
      env.DEMO_MODE
        ? 'An account with this email already exists.'
        : 'An account with this @lpu.in email already exists.'
    );
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  const isDemoMode = env.DEMO_MODE;
  const isFacultyRegistration = data.role === 'FACULTY';
  const verificationToken =
    isDemoMode || isFacultyRegistration ? null : crypto.randomBytes(32).toString('hex');
  const verificationTokenHash = verificationToken
    ? crypto.createHash('sha256').update(verificationToken).digest('hex')
    : null;
  const verificationExpiresAt =
    isDemoMode || isFacultyRegistration ? null : new Date(Date.now() + 24 * 60 * 60 * 1000);

  const user = await prisma.user.create({
    data: {
      email: emailLower,
      passwordHash,
      name: data.name.trim(),
      role: isFacultyRegistration ? Role.FACULTY : Role.STUDENT,
      regNo: data.regNo?.trim(),
      department: data.department,
      designation: data.designation,
      phone: data.phone,
      avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(data.name)}`,
      isActive: !isFacultyRegistration,
      emailVerified: isFacultyRegistration ? false : isDemoMode,
      emailVerificationTokenHash: verificationTokenHash,
      emailVerificationExpiresAt: verificationExpiresAt,
    },
  });

  if (isFacultyRegistration) {
    return created({
      requiresAdminApproval: true,
      requiresEmailVerification: false,
      email: user.email,
      role: user.role,
      message:
        'Faculty registration submitted! Your account is pending administrator verification before you can sign in.',
    });
  }

  if (isDemoMode) {
    const { token } = await createSessionAndToken({
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion,
      },
      request,
    });

    const crossSite = process.env.CROSS_SITE_COOKIES === 'true';
    cookies().set('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: crossSite ? 'none' : 'lax',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });

    const { passwordHash: _, ...userWithoutPassword } = user;
    return created({
      token,
      user: userWithoutPassword,
      requiresEmailVerification: false,
      demoMode: true,
      message: 'Demo registration successful! Signed in as Student.',
    });
  }

  const verifyUrl = `${env.APP_URL.replace(/\/+$/, '')}/verify-email?token=${verificationToken}`;
  const subject = 'Verify your LPU Campus Booking Account';
  const textBody = `Hello ${user.name},\n\nPlease verify your @lpu.in account by opening this link:\n${verifyUrl}\n\nThis link expires in 24 hours.`;
  const htmlBody = `<p>Hello ${escapeHtml(user.name)},</p><p>Please verify your @lpu.in account to activate bookings:</p><p><a href="${escapeHtml(verifyUrl)}">Verify Email Address</a></p>`;

  // Send verification email through EmailService (Nodemailer SMTP or jsonTransport in dev/test)
  const sendRes = await EmailService.send({
    to: user.email,
    subject,
    html: htmlBody,
    text: textBody,
  });

  if (!sendRes.accepted) {
    console.error('[EmailService] Registration verification failed:', sendRes.error);
  }

  // Record delivery in NotificationDelivery outbox
  await prisma.notificationDelivery.create({
    data: {
      userId: user.id,
      notificationType: 'EMAIL_VERIFICATION',
      scheduledFor: new Date(),
      status: sendRes.accepted ? DeliveryStatus.SENT : DeliveryStatus.FAILED,
      attemptCount: 1,
      sentAt: sendRes.accepted ? new Date() : null,
      lastError: sendRes.accepted ? null : (sendRes.error ?? 'Unknown email transport error'),
      recipientEmail: user.email,
      subject,
      htmlBody,
      textBody,
    },
  });

  return created({
    requiresEmailVerification: true,
    email: user.email,
    message: 'Registration successful! Please verify your @lpu.in email before signing in.',
  });
});
