import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { created, fail, withErrorHandling } from '@/lib/api-response';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { buildRegisterSchema } from '@/lib/registration';
import { Role } from '@prisma/client';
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
    return fail(409, 'An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  const isFacultyRegistration = data.role === 'FACULTY';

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
      avatarUrl: '/images/avatar-fallback.svg',
      isActive: !isFacultyRegistration,
      emailVerified: true,
      emailVerificationTokenHash: null,
      emailVerificationExpiresAt: null,
    },
  });

  if (isFacultyRegistration) {
    return created({
      requiresAdminApproval: true,
      requiresEmailVerification: false,
      email: user.email,
      role: user.role,
      message:
        'Faculty registration submitted! Administrator approval is required before you can sign in.',
    });
  }

  const { passwordHash: _, ...userWithoutPassword } = user;
  return created({
    user: userWithoutPassword,
    email: user.email,
    role: user.role,
    requiresAdminApproval: false,
    requiresEmailVerification: false,
    message: 'Registration successful! You can now sign in with your email and password.',
  });
});
