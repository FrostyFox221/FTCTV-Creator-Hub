import type { NextFunction, Request, Response } from "express";
import { getAuthenticatedUser } from "./user-auth";
import { isAdminSession } from "./role-auth";

export function requireUploadAuth(req: Request, res: Response, next: NextFunction) {
  if (!isAdminSession(req) && !getAuthenticatedUser(req)) {
    res.status(401).json({ error: "Sign in before uploading a file." });
    return;
  }
  next();
}
