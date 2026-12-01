/**
 * Seeds the initial administrator account so the Prisma-backed backend can be
 * logged into once PostgreSQL is reachable.
 *
 * Run with:
 *   npm run db:seed
 *   npx prisma db seed
 *
 * Defaults match the credentials pre-filled on the admin login page:
 *   admin@uni.edu / SecureAdmin123!
 * Override them with SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD / SEED_ADMIN_NAME.
 *
 * The script is idempotent: running it again refreshes the password hash,
 * forces the ADMINISTRATOR role, and clears any lockout on the account.
 */
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { PrismaClient, Role } from "@prisma/client";

/**
 * Loads apps/backend/.env without adding a dependency, so the script behaves
 * the same when run directly with tsx as it does through the Prisma CLI.
 * Values already present in the environment win.
 */
function loadEnvFile(): void {
  const envPath = path.resolve(__dirname, "..", ".env");
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key] !== undefined) continue;
    process.env[key] = rawValue.trim().replace(/^(['"])(.*)\1$/, "$2");
  }
}

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@uni.edu";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "SecureAdmin123!";
const ADMIN_NAME = process.env.SEED_ADMIN_NAME ?? "Admin User";

/** Matches the cost factor used by authService / userService. */
const BCRYPT_ROUNDS = 12;

async function main(): Promise<void> {
  loadEnvFile();

  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set (expected in apps/backend/.env)");
  }

  const prisma = new PrismaClient();

  try {
    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, BCRYPT_ROUNDS);

    const admin = await prisma.user.upsert({
      where: { email: ADMIN_EMAIL },
      update: {
        passwordHash,
        name: ADMIN_NAME,
        role: Role.ADMINISTRATOR,
        isActive: true,
        isEmailVerified: true,
        failedLoginCount: 0,
        lockedUntil: null,
        passwordChangedAt: new Date(),
      },
      create: {
        email: ADMIN_EMAIL,
        passwordHash,
        name: ADMIN_NAME,
        role: Role.ADMINISTRATOR,
        isActive: true,
        isEmailVerified: true,
      },
    });

    console.log(`✔ Administrator ready: ${admin.email} (id: ${admin.id}, role: ${admin.role})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("✖ Seeding failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
