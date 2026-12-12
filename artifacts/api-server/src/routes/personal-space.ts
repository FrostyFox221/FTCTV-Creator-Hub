import { createHash } from "node:crypto";
import { Router } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { savedMaterialsTable, userNotesTable } from "@workspace/db/schema";
import { getAuthenticatedUser } from "../lib/user-auth";

const router = Router();
const MAX_NOTE_CONTENT = 20_000;

router.use((req, res, next) => {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ message: "Войдите в аккаунт, чтобы открыть личное пространство." });
    return;
  }
  res.locals.accountUser = user;
  next();
});

function getUserId(res: any): number {
  return res.locals.accountUser.userId;
}

router.get("/account/notes", async (_req, res) => {
  const userId = getUserId(res);
  const notes = await db.select().from(userNotesTable)
    .where(eq(userNotesTable.userId, userId))
    .orderBy(desc(userNotesTable.updatedAt));
  res.json(notes);
});

router.post("/account/notes", async (req, res) => {
  const userId = getUserId(res);
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
  if (title.length > 160 || !content || content.length > MAX_NOTE_CONTENT) {
    res.status(400).json({ message: "Заметка должна содержать текст до 20 000 символов; заголовок — до 160." });
    return;
  }

  const [{ id }] = await db.insert(userNotesTable).values({
    userId,
    title: title || "Без названия",
    content,
    updatedAt: new Date(),
  }).$returningId();
  const [note] = await db.select().from(userNotesTable)
    .where(and(eq(userNotesTable.id, id), eq(userNotesTable.userId, userId)));
  res.status(201).json(note);
});

router.patch("/account/notes/:id", async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ message: "Некорректный номер заметки." });
    return;
  }

  const updates: { title?: string; content?: string; updatedAt?: Date } = {};
  if (req.body?.title !== undefined) {
    if (typeof req.body.title !== "string" || req.body.title.trim().length > 160) {
      res.status(400).json({ message: "Заголовок — не более 160 символов." });
      return;
    }
    updates.title = req.body.title.trim() || "Без названия";
  }
  if (req.body?.content !== undefined) {
    if (typeof req.body.content !== "string" || !req.body.content.trim() || req.body.content.length > MAX_NOTE_CONTENT) {
      res.status(400).json({ message: "Текст заметки должен быть от 1 до 20 000 символов." });
      return;
    }
    updates.content = req.body.content.trim();
  }
  if (Object.keys(updates).length === 0) {
    res.status(400).json({ message: "Нет данных для обновления." });
    return;
  }
  updates.updatedAt = new Date();

  const [existing] = await db.select({ id: userNotesTable.id }).from(userNotesTable)
    .where(and(eq(userNotesTable.id, id), eq(userNotesTable.userId, userId)));
  if (!existing) {
    res.status(404).json({ message: "Заметка не найдена." });
    return;
  }

  await db.update(userNotesTable).set(updates)
    .where(and(eq(userNotesTable.id, id), eq(userNotesTable.userId, userId)));
  const [note] = await db.select().from(userNotesTable)
    .where(and(eq(userNotesTable.id, id), eq(userNotesTable.userId, userId)));
  res.json(note);
});

router.delete("/account/notes/:id", async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ message: "Некорректный номер заметки." });
    return;
  }
  const [existing] = await db.select({ id: userNotesTable.id }).from(userNotesTable)
    .where(and(eq(userNotesTable.id, id), eq(userNotesTable.userId, userId)));
  if (!existing) {
    res.status(404).json({ message: "Заметка не найдена." });
    return;
  }
  await db.delete(userNotesTable)
    .where(and(eq(userNotesTable.id, id), eq(userNotesTable.userId, userId)));
  res.json({ success: true });
});

router.get("/account/saved", async (_req, res) => {
  const userId = getUserId(res);
  const saved = await db.select().from(savedMaterialsTable)
    .where(eq(savedMaterialsTable.userId, userId))
    .orderBy(desc(savedMaterialsTable.savedAt));
  res.json(saved);
});

router.post("/account/saved", async (req, res) => {
  const userId = getUserId(res);
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const url = typeof req.body?.url === "string" ? req.body.url.trim() : "";
  if (!title || title.length > 255 || url.length > 2048 || !url.startsWith("/") || url.startsWith("//") || url.includes("\\")) {
    res.status(400).json({ message: "Можно сохранять только страницы этого сайта." });
    return;
  }

  const urlHash = createHash("sha256").update(url).digest("hex");
  const [existing] = await db.select().from(savedMaterialsTable)
    .where(and(eq(savedMaterialsTable.userId, userId), eq(savedMaterialsTable.urlHash, urlHash)));
  if (existing) {
    res.json({ ...existing, alreadySaved: true });
    return;
  }

  const [{ id }] = await db.insert(savedMaterialsTable).values({ userId, title, url, urlHash }).$returningId();
  const [saved] = await db.select().from(savedMaterialsTable)
    .where(and(eq(savedMaterialsTable.id, id), eq(savedMaterialsTable.userId, userId)));
  res.status(201).json(saved);
});

router.delete("/account/saved/:id", async (req, res) => {
  const userId = getUserId(res);
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ message: "Некорректный номер сохранённого материала." });
    return;
  }
  const [existing] = await db.select({ id: savedMaterialsTable.id }).from(savedMaterialsTable)
    .where(and(eq(savedMaterialsTable.id, id), eq(savedMaterialsTable.userId, userId)));
  if (!existing) {
    res.status(404).json({ message: "Сохранённый материал не найден." });
    return;
  }
  await db.delete(savedMaterialsTable)
    .where(and(eq(savedMaterialsTable.id, id), eq(savedMaterialsTable.userId, userId)));
  res.json({ success: true });
});

export default router;
