import { createHmac, timingSafeEqual } from "node:crypto";
import type { Request } from "express";

export interface AuthenticatedUser {
  userId: number;
  username: string;
  displayName: string;
}

interface UserTokenPayload extends AuthenticatedUser {
  issuedAt: number;
  expiresAt: number;
}

interface AdminTokenPayload {
  scope: "admin-panel";
  issuedAt: number;
  expiresAt: number;
}

const USER_SESSION_LIFETIME_MS = 180 * 24 * 60 * 60 * 1000;
const ADMIN_SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

function getTokenSecret(): string {
  const secret = process.env.AUTH_TOKEN_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_TOKEN_SECRET must be set to a random string of at least 32 characters");
  }
  return secret;
}

export function assertAuthTokenSecretConfigured(): void {
  getTokenSecret();
}

function sign(encodedPayload: string): Buffer {
  return createHmac("sha256", getTokenSecret()).update(encodedPayload).digest();
}

function encodeSignedPayload(payload: object): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = sign(encodedPayload).toString("base64url");
  return `${encodedPayload}.${signature}`;
}

function decodeSignedPayload(token: string): Record<string, unknown> | null {
  const separator = token.lastIndexOf(".");
  if (separator <= 0) return null;
  const encodedPayload = token.slice(0, separator);
  const encodedSignature = token.slice(separator + 1);

  try {
    const expectedSignature = sign(encodedPayload);
    const receivedSignature = Buffer.from(encodedSignature, "base64url");
    if (
      receivedSignature.length !== expectedSignature.length ||
      !timingSafeEqual(receivedSignature, expectedSignature)
    ) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
    return payload && typeof payload === "object" ? payload as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export function createUserToken(user: AuthenticatedUser): string {
  const now = Date.now();
  const payload: UserTokenPayload = {
    ...user,
    issuedAt: now,
    expiresAt: now + USER_SESSION_LIFETIME_MS,
  };
  return encodeSignedPayload(payload);
}

export function getAuthenticatedUser(req: Pick<Request, "headers">): AuthenticatedUser | null {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) return null;
  const payload = decodeSignedPayload(authorization.slice(7));
  if (
    !payload ||
    !Number.isInteger(payload.userId) ||
    typeof payload.username !== "string" ||
    typeof payload.displayName !== "string" ||
    typeof payload.expiresAt !== "number" ||
    payload.expiresAt <= Date.now()
  ) {
    return null;
  }
  return {
    userId: payload.userId as number,
    username: payload.username,
    displayName: payload.displayName,
  };
}

export function createAdminSessionToken(): string {
  const now = Date.now();
  const payload: AdminTokenPayload = {
    scope: "admin-panel",
    issuedAt: now,
    expiresAt: now + ADMIN_SESSION_LIFETIME_MS,
  };
  return encodeSignedPayload(payload);
}

export function verifyAdminSessionToken(token: string): boolean {
  const payload = decodeSignedPayload(token);
  return !!payload &&
    payload.scope === "admin-panel" &&
    typeof payload.expiresAt === "number" &&
    payload.expiresAt > Date.now();
}

export function getAdminSessionToken(req: Pick<Request, "headers">): string | null {
  const authorization = req.headers.authorization;
  return authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;
}
