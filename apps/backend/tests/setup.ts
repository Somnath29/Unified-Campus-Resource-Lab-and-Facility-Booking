// tests/setup.ts
// Set environment variables before anything else loads
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-must-be-at-least-32-chars-long!!";
process.env.DATABASE_URL = "postgresql://localhost:5432/test_db";
process.env.DIRECT_URL = "postgresql://localhost:5432/test_db";
process.env.FRONTEND_WEB_URL = "http://localhost:3000";
process.env.FRONTEND_ADMIN_URL = "http://localhost:5173";
