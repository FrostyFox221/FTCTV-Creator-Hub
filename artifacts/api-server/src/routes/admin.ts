import { Router } from "express";
import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { guestVisitorsTable, usersTable } from "@workspace/db/schema";
import { requireAdmin } from "../lib/role-auth";
import { createAdminSessionToken } from "../lib/user-auth";

const router = Router();
const failedLogins = new Map<string, { count: number; firstAttemptAt: number }>();
const LOCK_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 8;

// Records a pseudonymous browser ID only after explicit cookie/analytics consent.
router.post("/admin/guest/visit", async (req, res) => {
  const visitorId = typeof req.body?.visitorId === "string" ? req.body.visitorId : "";
  const path = typeof req.body?.path === "string" && req.body.path.startsWith("/")
    ? req.body.path.split(/[?#]/)[0].slice(0, 255)
    : "/";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)) {
    res.status(400).json({ error: "Invalid visitor ID" });
    return;
  }
  try {
    await db.insert(guestVisitorsTable).values({ visitorId, lastPath: path })
      .onDuplicateKeyUpdate({ set: { lastSeenAt: sql`CURRENT_TIMESTAMP`, lastPath: path } });
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "Failed to record consented guest visit");
    res.status(500).json({ error: "Failed to record guest visit" });
  }
});

function safePasswordMatches(candidate: string, expected: string): boolean {
  const left = Buffer.from(candidate);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

router.post("/admin/login", (req, res) => {
  const address = req.ip || "unknown";
  const now = Date.now();
  const attempts = failedLogins.get(address);
  if (attempts && now - attempts.firstAttemptAt < LOCK_WINDOW_MS && attempts.count >= MAX_FAILED_ATTEMPTS) {
    res.status(429).json({ success: false, message: "Слишком много попыток. Попробуйте позже." });
    return;
  }
  if (attempts && now - attempts.firstAttemptAt >= LOCK_WINDOW_MS) failedLogins.delete(address);

  const expectedPassword = process.env.ADMIN_PANEL_PASSWORD;
  const candidate = typeof req.body?.password === "string" ? req.body.password : "";
  if (!expectedPassword || expectedPassword.length < 12) {
    res.status(503).json({ success: false, message: "Пароль панели не настроен на сервере." });
    return;
  }
  if (!candidate || !safePasswordMatches(candidate, expectedPassword)) {
    const current = failedLogins.get(address);
    failedLogins.set(address, current
      ? { ...current, count: current.count + 1 }
      : { count: 1, firstAttemptAt: now });
    res.status(401).json({ success: false, message: "Неверный пароль." });
    return;
  }

  failedLogins.delete(address);
  try {
    res.json({ success: true, token: createAdminSessionToken() });
  } catch (error) {
    req.log.error({ err: error }, "Admin session creation error");
    res.status(503).json({ success: false, message: "Секрет сессий не настроен на сервере." });
  }
});

router.get("/admin/me", requireAdmin, (_req, res) => {
  res.json({ authenticated: true, role: "shared-admin" });
});

// User roles remain visible account metadata, but do not change access to the shared-password panel.
router.get("/admin/users", requireAdmin, async (req, res) => {
  try {
    const users = await db
      .select({
        id: usersTable.id,
        username: usersTable.username,
        displayName: usersTable.displayName,
        email: usersTable.email,
        role: usersTable.role,
        avatarUrl: usersTable.avatarUrl,
        createdAt: usersTable.createdAt,
      })
      .from(usersTable)
      .orderBy(usersTable.id);
    const guests = await db
      .select({
        id: guestVisitorsTable.id,
        visitorId: guestVisitorsTable.visitorId,
        firstSeenAt: guestVisitorsTable.firstSeenAt,
        lastSeenAt: guestVisitorsTable.lastSeenAt,
        lastPath: guestVisitorsTable.lastPath,
      })
      .from(guestVisitorsTable)
      .orderBy(guestVisitorsTable.id);
    res.json({ users, guests: guests.map((guest) => ({ ...guest, displayName: `Гость_${String(guest.id).padStart(4, "0")}` })) });
  } catch (err) {
    req.log.error({ err }, "Failed to fetch users");
    res.status(500).json({ error: "Failed to fetch users" });
  }
});


export default router;
