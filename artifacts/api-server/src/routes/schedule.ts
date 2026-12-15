import { Router } from "express";
import { db } from "@workspace/db";
import { scheduleTable, insertScheduleSchema, programsTable } from "@workspace/db/schema";
import { eq, asc, getTableColumns } from "drizzle-orm";
import { requireContentEditor } from "../lib/role-auth";

const router = Router();

router.get("/schedule", async (_req, res) => {
  const rows = await db
    .select({
      ...getTableColumns(scheduleTable),
      archivedTitle: programsTable.title,
      archivedGenre: programsTable.genre,
      archivedPosterUrl: programsTable.posterUrl,
      archivedAgeRating: programsTable.ageRating,
      archivedPublished: programsTable.published,
    })
    .from(scheduleTable)
    .leftJoin(programsTable, eq(scheduleTable.programId, programsTable.id))
    .orderBy(asc(scheduleTable.dayOfWeek), asc(scheduleTable.timeSlot));
  const items = rows.map(({ archivedTitle, archivedGenre, archivedPosterUrl, archivedAgeRating, archivedPublished, ...item }) => ({
    ...item,
    title: archivedPublished ? archivedTitle ?? item.title : item.title,
    genre: archivedPublished ? archivedGenre ?? item.genre : item.genre,
    imageUrl: archivedPublished ? archivedPosterUrl ?? item.imageUrl : item.imageUrl,
    programPublished: archivedPublished ?? null,
    programAgeRating: archivedPublished ? archivedAgeRating : null,
  }));
  res.json(items);
});

router.post("/schedule", requireContentEditor, async (req, res) => {
  const parsed = insertScheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid input" });
    return;
  }
  const [{ id: newId }] = await db.insert(scheduleTable).values(parsed.data).$returningId();
  const [item] = await db.select().from(scheduleTable).where(eq(scheduleTable.id, newId));
  res.status(201).json(item);
});

router.put("/schedule/:id", requireContentEditor, async (req, res) => {
  const id = parseInt(req.params.id as string);
  const parsed = insertScheduleSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid input" });
    return;
  }
  await db
    .update(scheduleTable)
    .set(parsed.data)
    .where(eq(scheduleTable.id, id));
  const [item] = await db.select().from(scheduleTable).where(eq(scheduleTable.id, id));
  if (!item) { res.status(404).json({ message: "Not found" }); return; }
  res.json(item);
});

router.delete("/schedule/:id", requireContentEditor, async (req, res) => {
  const id = parseInt(req.params.id as string);
  await db.delete(scheduleTable).where(eq(scheduleTable.id, id));
  res.json({ message: "Deleted" });
});

export default router;
