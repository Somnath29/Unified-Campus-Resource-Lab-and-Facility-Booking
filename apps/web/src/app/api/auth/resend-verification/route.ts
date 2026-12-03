import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { ok, withErrorHandling } from '@/lib/api-response';
import { DeliveryStatus } from '@prisma/client';
import { EmailService } from '@/services/emailService';
import { escapeHtml } from '@/lib/email-templates';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import env from '@/config/env';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const resendSchema = z.object({
  email: z.string().email().refine((val) => val.toLowerCase().endsWith('@lpu.in'), {
    message: 'Resend verification is restricted to official @lpu.in university emails.',
  }),
});

const GENERIC_SUCCESS_MESSAGE =
  'If an unverified @lpu.in account exists for this email, a new verification link has been sent.';

export const POST = withErrorHandling(async (request: Request) => {
  const ip = getClientIp(request);
  await enforceRateLimit({
    key: `resend-verification:ip:${ip}`,
    maxRequests: 10,
    windowSeconds: 15 * 60,
    label: 'verification resend requests',
  });

  const body = await request.json().catch(() => ({}));
  const data = resendSchema.parse(body);
  const emailLower = data.email.toLowerCase().trim();

  await enforceRateLimit({
    key: `resend-verification:email:${emailLower}`,
    maxRequests: 3,
    windowSeconds: 15 * 60,
    label: 'verification resend requests for this email',
  });

  const user = await prisma.user.findUnique({
    where: { email: emailLower },
    select: {
      id: true,
      email: true,
      name: true,
      emailVerified: true,
    },
  });

  if (!user || user.emailVerified) {
    return ok({
      sent: true,
      message: GENERIC_SUCCESS_MESSAGE,
    });
  }

  const verificationToken = crypto.randomBytes(32).toString('hex');
  const verificationTokenHash = crypto.createHash('sha256').update(verificationToken).digest('hex');
  const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerificationTokenHash: verificationTokenHash,
      emailVerificationExpiresAt: verificationExpiresAt,
    },
  });

  const verifyUrl = `${env.APP_URL.replace(/\/+$/, '')}/verify-email?token=${verificationToken}`;
  const subject = 'Verify your LPU Campus Booking Account';
  const textBody = `Hello ${user.name},\n\nPlease verify your @lpu.in account by opening this link:\n${verifyUrl}\n\nThis link expires in 24 hours.`;
  const htmlBody = `<p>Hello ${escapeHtml(user.name)},</p><p>Please verify your @lpu.in account to activate bookings:</p><p><a href="${escapeHtml(verifyUrl)}">Verify Email Address</a></p>`;

  const sendRes = await EmailService.send({
    to: user.email,
    subject,
    html: htmlBody,
    text: textBody,
  });

  if (!sendRes.accepted) {
    console.error('[EmailService] Resend verification failed:', sendRes.error);
  }

  await prisma.$transaction([
    prisma.notificationDelivery.create({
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
    }),
    prisma.auditLog.create({
      data: {
        action: 'EMAIL_VERIFICATION_RESENT',
        userId: user.id,
        entityType: 'User',
        entityId: user.id,
        details: JSON.stringify({
          email: user.email,
          deliveryAccepted: sendRes.accepted,
          transportMode: sendRes.transportMode,
        }),
      },
    }),
  ]);

  return ok({
    sent: true,
    message: GENERIC_SUCCESS_MESSAGE,
  });
});
