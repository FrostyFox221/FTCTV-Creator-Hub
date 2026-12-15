import { Router } from "express";
import { desc, eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { insertProgramSchema, programsTable, scheduleTable } from "@workspace/db/schema";
import { isAdminSession, requireContentEditor } from "../lib/role-auth";

const router = Router();
const programBodySchema = insertProgramSchema;
const programUpdateSchema = insertProgramSchema.partial();

function vladivostokDateTime(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Vladivostok", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "00";
  return { date: `${part("year")}-${part("month")}-${part("day")}`, time: `${part("hour")}:${part("minute")}` };
}

type Airing = { programId: number | null; scheduleDate: string | null; timeSlot: string };
async function lastAiringsByProgram() {
  const now = vladivostokDateTime();
  const airings = await db.select({ programId: scheduleTable.programId, scheduleDate: scheduleTable.scheduleDate, timeSlot: scheduleTable.timeSlot }).from(scheduleTable);
  const latest = new Map<number, string>();
  for (const airing of airings as Airing[]) {
    if (!airing.programId || !airing.scheduleDate) continue;
    const date = airing.scheduleDate.slice(0, 10);
    if (date > now.date || (date === now.date && airing.timeSlot > now.time)) continue;
    const current = latest.get(airing.programId);
    if (!current || `${date} ${airing.timeSlot}` > current) latest.set(airing.programId, `${date} ${airing.timeSlot}`);
  }
  return latest;
}

async function withLastAired<T extends { id: number }>(program: T, latest: Map<number, string>) {
  return { ...program, lastAiredAt: latest.get(program.id)?.slice(0, 10) ?? null };
}

router.get("/programs/admin", requireContentEditor, async (_req, res) => {
  const items = await db.select().from(programsTable).orderBy(desc(programsTable.updatedAt), desc(programsTable.createdAt));
  const latest = await lastAiringsByProgram();
  res.json(await Promise.all(items.map((item) => withLastAired(item, latest))));
});

router.get("/programs/:id", async (req, res) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isInteger(id) || id < 1) { res.status(400).json({ message: "Invalid program id" }); return; }
  const [item] = await db.select().from(programsTable).where(eq(programsTable.id, id));
  const isAdmin = await isAdminSession(req);
  if (!item || (!item.published && !isAdmin)) { res.status(404).json({ message: "Program not found" }); return; }
  const latest = await lastAiringsByProgram();
  res.json(await withLastAired(item, latest));
});

router.post("/programs", requireContentEditor, async (req, res) => {
  const parsed = programBodySchema.safeParse(req.body);
  if (!parsed.success || !parsed.data.title?.trim()) { res.status(400).json({ message: "Invalid program data" }); return; }
  const [{ id }] = await db.insert(programsTable).values({ ...parsed.data, published: parsed.data.published ?? true }).$returningId();
  const [item] = await db.select().from(programsTable).where(eq(programsTable.id, id));
  const latest = await lastAiringsByProgram();
  res.status(201).json(await withLastAired(item, latest));
});

router.put("/programs/:id", requireContentEditor, async (req, res) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isInteger(id) || id < 1) { res.status(400).json({ message: "Invalid program id" }); return; }
  const parsed = programUpdateSchema.safeParse(req.body);
  if (!parsed.success || (parsed.data.title !== undefined && !parsed.data.title.trim())) { res.status(400).json({ message: "Invalid program data" }); return; }
  await db.update(programsTable).set({ ...parsed.data, updatedAt: new Date() }).where(eq(programsTable.id, id));
  const [item] = await db.select().from(programsTable).where(eq(programsTable.id, id));
  if (!item) { res.status(404).json({ message: "Program not found" }); return; }
  const latest = await lastAiringsByProgram();
  res.json(await withLastAired(item, latest));
});

router.delete("/programs/:id", requireContentEditor, async (req, res) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isInteger(id) || id < 1) { res.status(400).json({ message: "Invalid program id" }); return; }
  await db.update(scheduleTable).set({ programId: null }).where(eq(scheduleTable.programId, id));
  await db.delete(programsTable).where(eq(programsTable.id, id));
  res.json({ message: "Deleted" });
});

export default router;
