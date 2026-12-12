import { Router } from "express";
import { db } from "@workspace/db";
import { articlesTable, insertArticleSchema } from "@workspace/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { isAdminSession, requireContentEditor } from "../lib/role-auth";

const router = Router();

async function canEditArticles(req: import("express").Request): Promise<boolean> {
  return isAdminSession(req);
}

router.get("/articles", async (req, res) => {
  const isAdmin = await canEditArticles(req);
  const items = await db
    .select()
    .from(articlesTable)
    .where(isAdmin ? undefined : eq(articlesTable.published, true))
    .orderBy(desc(articlesTable.createdAt));
  res.json({ articles: items, total: items.length });
});

router.get("/articles/:id", async (req, res) => {
  const id = parseInt(req.params.id as string);
  const isAdmin = await canEditArticles(req);
  const [item] = await db
    .select()
    .from(articlesTable)
    .where(eq(articlesTable.id, id));
  if (!item || (!isAdmin && !item.published)) {
    res.status(404).json({ message: "Not found" });
    return;
  }
  res.json(item);
});

router.post("/articles", requireContentEditor, async (req, res) => {
  const parsed = insertArticleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid input" });
    return;
  }
  const [{ id: newId }] = await db.insert(articlesTable).values({ ...parsed.data, published: true }).$returningId();
  const [item] = await db.select().from(articlesTable).where(eq(articlesTable.id, newId));
  res.status(201).json(item);
});

router.put("/articles/:id", requireContentEditor, async (req, res) => {
  const id = parseInt(req.params.id as string);
  const parsed = insertArticleSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid input" });
    return;
  }
  await db
    .update(articlesTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(articlesTable.id, id));
  const [item] = await db.select().from(articlesTable).where(eq(articlesTable.id, id));
  if (!item) { res.status(404).json({ message: "Not found" }); return; }
  res.json(item);
});

router.delete("/articles/:id", requireContentEditor, async (req, res) => {
  const id = parseInt(req.params.id as string);
  await db.delete(articlesTable).where(eq(articlesTable.id, id));
  res.json({ message: "Deleted" });
});

export default router;
