import { Router } from "express";
import { db } from "@workspace/db";
import { livestreamTable, livestreamSourceTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { UpdateLivestreamBody } from "@workspace/api-zod";
import { requireBroadcastManager } from "../lib/role-auth";

const router = Router();

async function ensureLivestream() {
  const existing = await db.select().from(livestreamTable).limit(1);
  if (existing.length === 0) {
    const [{ id: newId }] = await db.insert(livestreamTable).values({ isLive: false }).$returningId();
    const [row] = await db.select().from(livestreamTable).where(eq(livestreamTable.id, newId));
    return row;
  }
  return existing[0];
}

const REGION_LABELS = { farEast: "Региональный поток: Дальний Восток", moscow: "Региональный поток: Московский регион" } as const;
type RegionKey = keyof typeof REGION_LABELS;

async function getRegionalStreams() {
  const rows = await db.select().from(livestreamSourceTable);
  return Object.fromEntries((Object.keys(REGION_LABELS) as RegionKey[]).map((region) => {
    const source = rows.find((row) => row.label === REGION_LABELS[region]);
    return [region, source ? { streamUrl: source.streamUrl, streamType: source.streamType } : null];
  }));
}

router.get("/livestream", async (req, res) => {
  try {
    const ls = await ensureLivestream();
    const regionalStreams = await getRegionalStreams();
    return res.json({
      regionalStreams,
      id: ls.id,
      isLive: ls.isLive,
      streamUrl: ls.streamUrl ?? null,
      streamType: ls.streamType ?? null,
      title: ls.title ?? null,
      description: ls.description ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "Livestream get error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/livestream", requireBroadcastManager, async (req, res) => {
  try {
    const body = UpdateLivestreamBody.parse(req.body);
    const ls = await ensureLivestream();
    await db.update(livestreamTable)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(livestreamTable.id, ls.id));
    const [updated] = await db.select().from(livestreamTable).where(eq(livestreamTable.id, ls.id));
    return res.json({
      id: updated.id,
      isLive: updated.isLive,
      streamUrl: updated.streamUrl ?? null,
      streamType: updated.streamType ?? null,
      title: updated.title ?? null,
      description: updated.description ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "Livestream update error");
    return res.status(500).json({ error: "Internal server error" });
  }
});


// Regional streams are saved as dedicated source records, but are never globally activated.
router.put("/livestream/regions/:region", requireBroadcastManager, async (req, res) => {
  try {
    const region = req.params.region as RegionKey;
    const { streamUrl, streamType } = req.body ?? {};
    if (!Object.prototype.hasOwnProperty.call(REGION_LABELS, region)) return res.status(400).json({ error: "Unsupported region" });
    if (typeof streamUrl !== "string" || !streamUrl.trim() || !["youtube", "vk", "telegram"].includes(streamType)) {
      return res.status(400).json({ error: "streamUrl and a supported streamType are required" });
    }
    const label = REGION_LABELS[region];
    const [existing] = await db.select().from(livestreamSourceTable).where(eq(livestreamSourceTable.label, label)).limit(1);
    if (existing) {
      await db.update(livestreamSourceTable).set({ streamUrl: streamUrl.trim(), streamType, isActive: false }).where(eq(livestreamSourceTable.id, existing.id));
    } else {
      await db.insert(livestreamSourceTable).values({ label, streamUrl: streamUrl.trim(), streamType, isActive: false });
    }
    return res.json(await getRegionalStreams());
  } catch (err) {
    req.log.error({ err }, "Regional livestream update error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// --- Livestream Sources ---

router.get("/livestream/sources", async (req, res) => {
  try {
    const sources = await db.select().from(livestreamSourceTable);
    return res.json(sources);
  } catch (err) {
    req.log.error({ err }, "Livestream sources get error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/livestream/sources", requireBroadcastManager, async (req, res) => {
  try {
    const { label, streamUrl, streamType } = req.body;
    if (!label || !streamUrl || !streamType) return res.status(400).json({ error: "label, streamUrl, streamType required" });
    const [{ id }] = await db.insert(livestreamSourceTable).values({ label, streamUrl, streamType, isActive: false }).$returningId();
    const [row] = await db.select().from(livestreamSourceTable).where(eq(livestreamSourceTable.id, id));
    return res.json(row);
  } catch (err) {
    req.log.error({ err }, "Livestream source create error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/livestream/sources/:id", requireBroadcastManager, async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(livestreamSourceTable).where(eq(livestreamSourceTable.id, id));
    return res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Livestream source delete error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/livestream/sources/:id/activate", requireBroadcastManager, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Invalid source id" });
    const [source] = await db.select().from(livestreamSourceTable).where(eq(livestreamSourceTable.id, id));
    if (!source) return res.status(404).json({ error: "Stream source not found" });
    if (Object.values(REGION_LABELS).includes(source.label as typeof REGION_LABELS[RegionKey])) {
      return res.status(400).json({ error: "Regional streams are selected by viewers and cannot be globally activated" });
    }
    // Only ordinary source activation updates the legacy global stream.
    await db.update(livestreamSourceTable).set({ isActive: false });
    await db.update(livestreamSourceTable).set({ isActive: true }).where(eq(livestreamSourceTable.id, id));
    const ls = await ensureLivestream();
    await db.update(livestreamTable)
      .set({ streamUrl: source.streamUrl, streamType: source.streamType, updatedAt: new Date() })
      .where(eq(livestreamTable.id, ls.id));
    const sources = await db.select().from(livestreamSourceTable);
    return res.json(sources);
  } catch (err) {
    req.log.error({ err }, "Livestream source activate error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
