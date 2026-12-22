import { Router } from "express";
import { db } from "@workspace/db";
import { postsTable } from "@workspace/db";
import { eq, desc, like, or, and, count } from "drizzle-orm";
import { CreatePostBody, UpdatePostBody, GetPostsQueryParams, GetPostParams, UpdatePostParams, DeletePostParams } from "@workspace/api-zod";
import { isAdminSession, requireContentEditor } from "../lib/role-auth";

const router = Router();

async function canEditPosts(req: import("express").Request): Promise<boolean> {
  return isAdminSession(req);
}

router.get("/posts", async (req, res) => {
  try {
    const rawSearch = req.query.search as string | undefined;
    const query = GetPostsQueryParams.parse({
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
      search: rawSearch && rawSearch !== "null" ? rawSearch : null,
      source: req.query.source as string | undefined,
    });

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    const conditions: any[] = [];
    const isEditor = await canEditPosts(req);
    if (!isEditor) conditions.push(eq(postsTable.published, true));
    if (query.search) {
      conditions.push(
        or(
          like(postsTable.title, `%${query.search}%`),
          like(postsTable.content, `%${query.search}%`)
        )
      );
    }
    if (query.source) {
      conditions.push(eq(postsTable.source, query.source));
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [posts, totalResult] = await Promise.all([
      db.select().from(postsTable)
        .where(whereClause)
        .orderBy(desc(postsTable.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ count: count() }).from(postsTable).where(whereClause),
    ]);

    const total = totalResult[0]?.count ?? 0;

    return res.json({
      posts: posts.map(p => ({
        ...p,
        images: Array.isArray(p.images) ? p.images : (typeof p.images === "string" ? JSON.parse(p.images) : []),
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt?.toISOString() ?? null,
      })),
      total: Number(total),
      page,
      limit,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get posts");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/posts/:id", async (req, res) => {
  try {
    const { id } = GetPostParams.parse({ id: Number(req.params.id) });
    const isEditor = await canEditPosts(req);
    const post = await db.select().from(postsTable).where(eq(postsTable.id, id)).limit(1);
    if (!post[0] || (!post[0].published && !isEditor)) return res.status(404).json({ error: "Post not found" });
    const p = post[0];
    return res.json({
      ...p,
      images: p.images ?? [],
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt?.toISOString() ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get post");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/posts", requireContentEditor, async (req, res) => {
  try {
    const body = CreatePostBody.parse(req.body);
    const [{ id: newId }] = await db.insert(postsTable).values({
      title: body.title,
      content: body.content,
      images: body.images ?? [],
      videoUrl: body.videoUrl ?? null,
      source: "admin",
      published: body.published ?? true,
    }).$returningId();
    const [post] = await db.select().from(postsTable).where(eq(postsTable.id, newId));
    return res.status(201).json({
      ...post,
      images: post.images ?? [],
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt?.toISOString() ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to create post");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/posts/:id", requireContentEditor, async (req, res) => {
  try {
    const { id } = UpdatePostParams.parse({ id: Number(req.params.id) });
    const body = UpdatePostBody.parse(req.body);
    await db.update(postsTable)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(postsTable.id, id));
    const [post] = await db.select().from(postsTable).where(eq(postsTable.id, id));
    if (!post) return res.status(404).json({ error: "Post not found" });
    return res.json({
      ...post,
      images: post.images ?? [],
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt?.toISOString() ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to update post");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/posts/:id/moderation", requireContentEditor, async (req, res) => {
  try {
    const { id } = UpdatePostParams.parse({ id: Number(req.params.id) });
    const disposition = req.body?.disposition;
    if (disposition !== "news" && disposition !== "junk") {
      return res.status(400).json({ error: "disposition must be news or junk" });
    }
    const [post] = await db.select().from(postsTable).where(eq(postsTable.id, id));
    if (!post) return res.status(404).json({ error: "Post not found" });
    if (post.source !== "telegram") return res.status(400).json({ error: "Only Telegram posts can be moved by AI moderation" });
    await db.update(postsTable).set({
      aiDisposition: disposition,
      aiReason: "Решение редактора",
      published: disposition === "news",
      updatedAt: new Date(),
    }).where(eq(postsTable.id, id));
    return res.json({ ok: true, id, disposition, published: disposition === "news" });
  } catch (err) {
    req.log.error({ err }, "Failed to update Telegram moderation status");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/posts/:id", requireContentEditor, async (req, res) => {
  try {
    const { id } = DeletePostParams.parse({ id: Number(req.params.id) });
    await db.delete(postsTable).where(eq(postsTable.id, id));
    return res.json({ message: "Post deleted" });
  } catch (err) {
    req.log.error({ err }, "Failed to delete post");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
