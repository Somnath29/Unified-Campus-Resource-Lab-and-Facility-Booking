// src/middleware/requestId.ts
import { Request, Response, NextFunction } from "express";
import { v4 as uuidv4 } from "uuid";

export function requestId(req: Request, _res: Response, next: NextFunction) {
  // Generate a short request id and attach to request object
  const id = uuidv4();
  (req as any).requestId = id;
  // Also set a response header for tracing
  req.res?.setHeader("X-Request-Id", id);
  next();
}
