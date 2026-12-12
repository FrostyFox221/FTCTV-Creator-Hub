import { Router } from "express";
import { db } from "@workspace/db";
import { settingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { UpdateSettingsBody } from "@workspace/api-zod";
import { requireSiteManager } from "../lib/role-auth";

const router = Router();

async function ensureSettings() {
  const existing = await db.select().from(settingsTable).limit(1);
  if (existing.length === 0) {
    const [{ id: newId }] = await db.insert(settingsTable).values({
      siteName: "FTCTV.Online",
      telegramChannel: "@ftctv.itv",
      telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || null,
      footerText: `FTC MEDIA 2025–${new Date().getFullYear()}. Все права защищены.`,
      contactEmail: "ftcmedia@mail.com",
      autoSyncEnabled: true,
      syncIntervalMinutes: 5,
    }).$returningId();
    const [row] = await db.select().from(settingsTable).where(eq(settingsTable.id, newId));
    return row;
  }
  return existing[0];
}

router.get("/settings", requireSiteManager, async (req, res) => {
  try {
    const cfg = await ensureSettings();
    res.json({
      id: cfg.id,
      siteName: cfg.siteName,
      logoUrl: cfg.logoUrl ?? null,
      telegramChannel: cfg.telegramChannel,
      telegramBotToken: res.locals.staff?.role === "owner" ? cfg.telegramBotToken ?? null : null,
      footerText: cfg.footerText,
      contactEmail: cfg.contactEmail,
      autoSyncEnabled: cfg.autoSyncEnabled,
      syncIntervalMinutes: cfg.syncIntervalMinutes,
      bannerEnabled: cfg.bannerEnabled,
      bannerTitle: cfg.bannerTitle ?? null,
      bannerText: cfg.bannerText ?? null,
      bannerImageUrl: cfg.bannerImageUrl ?? null,
      bannerLink: cfg.bannerLink ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "Settings get error");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/settings", requireSiteManager, async (req, res) => {
  try {
    const body = UpdateSettingsBody.parse(req.body);
    if (res.locals.staff?.role !== "owner" && Object.prototype.hasOwnProperty.call(req.body ?? {}, "telegramBotToken")) {
      res.status(403).json({ error: "Только владелец может менять секретные настройки." });
      return;
    }
    const cfg = await ensureSettings();
    await db.update(settingsTable)
      .set(body)
      .where(eq(settingsTable.id, cfg.id));
    const [updated] = await db.select().from(settingsTable).where(eq(settingsTable.id, cfg.id));
    res.json({
      id: updated.id,
      siteName: updated.siteName,
      logoUrl: updated.logoUrl ?? null,
      telegramChannel: updated.telegramChannel,
      telegramBotToken: res.locals.staff?.role === "owner" ? updated.telegramBotToken ?? null : null,
      footerText: updated.footerText,
      contactEmail: updated.contactEmail,
      autoSyncEnabled: updated.autoSyncEnabled,
      syncIntervalMinutes: updated.syncIntervalMinutes,
      bannerEnabled: updated.bannerEnabled,
      bannerTitle: updated.bannerTitle ?? null,
      bannerText: updated.bannerText ?? null,
      bannerImageUrl: updated.bannerImageUrl ?? null,
      bannerLink: updated.bannerLink ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "Settings update error");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
