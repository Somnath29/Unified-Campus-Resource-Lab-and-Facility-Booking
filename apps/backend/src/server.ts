import express from "express";
import path from "path";
import fs from "fs";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import { requestId } from "./middleware/requestId";
import authRouter from "./routes/auth";
import passwordRouter from "./routes/password";
import adminResourcesRouter from "./routes/adminResources";
import adminUsersRouter from "./routes/adminUsers";
import adminPolicyRouter from "./routes/adminPolicy";
import adminTimetableRouter from "./routes/adminTimetable";
import adminAnalyticsRouter from "./routes/adminAnalytics";
import bookingRouter from "./routes/booking";

const app = express();

// Behind a reverse proxy/load balancer, trust its forwarded headers so rate
// limiting and secure cookies behave correctly.
if (process.env.TRUST_PROXY === "true") {
  app.set("trust proxy", 1);
}

// ─── Global middleware ───
app.use(helmet());
app.use(cors({
  origin: [env.FRONTEND_WEB_URL, env.FRONTEND_ADMIN_URL].filter(Boolean) as string[],
  credentials: true,
}));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(morgan("combined"));
app.use(requestId);

// ─── Routes ───
app.use("/api/auth", authRouter);
app.use("/api/password", passwordRouter);
app.use("/api/admin/resources", adminResourcesRouter);
app.use("/api/admin/users", adminUsersRouter);
app.use("/api/admin/policies", adminPolicyRouter);
app.use("/api/admin/timetable", adminTimetableRouter);
app.use("/api/admin/analytics", adminAnalyticsRouter);
app.use("/api/bookings", bookingRouter);

// ─── Health endpoints ───
app.get("/api/health", (_req, res) => res.sendStatus(200));
app.get("/api/ready", async (_req, res) => {
  try {
    const { PrismaClient } = require("@prisma/client");
    const prisma = new PrismaClient();
    await prisma.$queryRaw`SELECT 1`;
    await prisma.$disconnect();
    res.sendStatus(200);
  } catch (e) {
    console.error(e);
    res.sendStatus(500);
  }
});

// ─── Static admin build (single-service deployment) ───
// When the built admin app is present, serve it from the same origin so the
// SPA can call /api without CORS. Disable with SERVE_ADMIN=false.
// Built entry lives at dist/src/server.js, so the sibling admin build is three
// levels up. Override with ADMIN_DIST when hosting the SPA elsewhere.
const adminDist = path.resolve(
  process.env.ADMIN_DIST || path.join(__dirname, "../../../admin/dist")
);
const serveAdmin =
  process.env.SERVE_ADMIN !== "false" &&
  (process.env.SERVE_ADMIN === "true" || process.env.NODE_ENV === "production") &&
  fs.existsSync(path.join(adminDist, "index.html"));

if (serveAdmin) {
  app.use(
    express.static(adminDist, {
      index: false,
      maxAge: "1h",
      setHeaders: (res, filePath) => {
        // Hashed Vite assets are immutable; index.html must not be cached.
        if (filePath.includes("index.html")) res.setHeader("Cache-Control", "no-cache");
      },
    })
  );
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(path.join(adminDist, "index.html"));
  });
} else {
  app.get("/", (_req, res) => {
    res.json({ status: "ok", service: "campus-booking-api" });
  });
}

// ─── Global error handler ───
app.use((err: any, _req: any, res: any, _next: any) => {
  // Zod validation errors
  if (err.name === "ZodError") {
    return res.status(400).json({ error: "Validation error", details: err.issues });
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

const PORT = parseInt(process.env.PORT || "5001", 10);

// Only listen if not in test mode (supertest handles its own listener)
if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    console.log(`🚀 Backend listening on http://localhost:${PORT}`);
  });
}

export default app;
