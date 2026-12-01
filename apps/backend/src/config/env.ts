import fs from "fs";
import { z } from "zod";

// Local development convenience: read apps/backend/.env when present.
// Deployments inject variables instead, and existing values always win.
try {
  if (process.env.NODE_ENV !== "test" && fs.existsSync(".env")) {
    process.loadEnvFile(".env");
  }
} catch {
  // Older Node or an unreadable file: fall back to the schema defaults.
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().default("postgresql://localhost:5432/campus_booking"),
  DIRECT_URL: z.string().default("postgresql://localhost:5432/campus_booking"),
  JWT_SECRET: z.string().default("test-secret-must-be-at-least-32-chars-long!!"),
  JWT_EXPIRES_IN: z.string().default("15m"),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default("7d"),
  ALLOWED_EMAIL_DOMAINS: z.string().optional(),
  FRONTEND_WEB_URL: z.string().optional(),
  FRONTEND_ADMIN_URL: z.string().optional(),
  FRONTEND_URL: z.string().default("http://localhost:5173"),
  ENABLE_DEMO_LOGIN: z.preprocess((val) => Boolean(val), z.boolean()).default(false),
  EMAIL_FROM: z.string().default("no-reply@example.com"),
});

export type Env = z.infer<typeof envSchema>;

// In test mode, we don't want env parsing to fail
export const env: Env = envSchema.parse(process.env);

// Production must never start with development defaults.
if (env.NODE_ENV === "production") {
  if (
    env.JWT_SECRET === "test-secret-must-be-at-least-32-chars-long!!" ||
    env.JWT_SECRET.length < 32
  ) {
    throw new Error("JWT_SECRET must be set to a unique value of at least 32 characters in production");
  }
  if (!env.FRONTEND_ADMIN_URL && !env.FRONTEND_WEB_URL) {
    throw new Error("Set FRONTEND_ADMIN_URL (and optional FRONTEND_WEB_URL) for CORS in production");
  }
}
