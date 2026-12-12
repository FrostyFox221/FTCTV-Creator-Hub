import type { NextFunction, Request, Response } from "express";
import { getAdminSessionToken, verifyAdminSessionToken } from "./user-auth";

export type StaffRole = "user" | "moderator" | "editor" | "administrator" | "owner";
export type StaffPermission =
  | "admin_access"
  | "manage_content"
  | "manage_broadcast"
  | "manage_site"
  | "manage_users"
  | "manage_roles"
  | "manage_secrets"
  | "moderate_community";

export interface StaffContext {
  role: "shared-admin";
}

export function isAdminSession(req: Pick<Request, "headers">): boolean {
  const token = getAdminSessionToken(req);
  return !!token && verifyAdminSessionToken(token);
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!isAdminSession(req)) {
    res.status(401).json({ message: "Введите пароль панели управления." });
    return;
  }
  res.locals.staff = { role: "shared-admin" } satisfies StaffContext;
  next();
}

// The current panel uses one shared password, so all authenticated staff sessions
// intentionally receive the same access level. These aliases preserve route wiring.
export function requirePermission(_permission: StaffPermission) {
  return requireAdmin;
}

export const requireStaff = requireAdmin;
export const requireContentEditor = requireAdmin;
export const requireBroadcastManager = requireAdmin;
export const requireSiteManager = requireAdmin;
export const requireUserManager = requireAdmin;
export const requireRoleManager = requireAdmin;
export const requireOwner = requireAdmin;
export const requireModerator = requireAdmin;

// Kept for public read paths that may still use account roles; it does not
// grant access to protected admin actions.
export function hasPermission(_role: StaffRole, _permission: StaffPermission): boolean {
  return false;
}

export function permissionsForRole(_role: StaffRole): readonly StaffPermission[] {
  return [];
}
