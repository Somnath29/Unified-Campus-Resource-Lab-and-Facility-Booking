import { z } from 'zod';

export function buildRegisterSchema(demoMode: boolean) {
  const baseEmail = z.string().trim().email('Please enter a valid email address.');
  const emailSchema = demoMode
    ? baseEmail
    : baseEmail.refine((val) => val.toLowerCase().endsWith('@lpu.in'), {
        message: 'Registration is restricted to official @lpu.in university emails.',
      });

  return z.object({
    email: emailSchema,
    password: z.string().min(6, 'Password must be at least 6 characters long.'),
    name: z.string().trim().min(2, 'Name must be at least 2 characters long.'),
    role: z
      .enum(['STUDENT', 'FACULTY'], {
        errorMap: () => ({
          message: 'Public registration is restricted to Student and Faculty roles only.',
        }),
      })
      .optional()
      .default('STUDENT'),
    regNo: z.string().optional(),
    department: z.string().default('School of Computer Science & Engineering'),
    designation: z.string().optional(),
    phone: z.string().optional(),
  });
}
