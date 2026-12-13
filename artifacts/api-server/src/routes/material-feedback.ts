import { Router, type Request } from "express";
import { db } from "@workspace/db";
import {
  afishaEventsTable,
  articlesTable,
  commentsTable,
  galleryFoldersTable,
  materialCommentsTable,
  materialReactionsTable,
  postsTable,
  reactionsTable,
  usersTable,
  videosTable,
} from "@workspace/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { getAuthenticatedUser } from "../lib/user-auth";
import { isAdminSession, requireModerator } from "../lib/role-auth";

const router = Router();
const MATERIAL_TYPES = ["post", "article", "video", "afisha", "gallery"] as const;
type MaterialType = typeof MATERIAL_TYPES[number];
type ReactionType = "like" | "dislike";

type Target = { type: MaterialType; id: string; numericId: number };

function parseTarget(type: string, id: string): Target | null {
  if (!(MATERIAL_TYPES as readonly string[]).includes(type) || !/^\d+$/.test(id)) return null;
  const numericId = Number(id);
  if (!Number.isSafeInteger(numericId) || numericId < 1) return null;
  return { type: type as MaterialType, id: String(numericId), numericId };
}

async function targetExists(target: Target): Promise<boolean> {
  switch (target.type) {
    case "post": {
      const [row] = await db.select({ id: postsTable.id }).from(postsTable)
        .where(and(eq(postsTable.id, target.numericId), eq(postsTable.published, true))).limit(1);
      return !!row;
    }
    case "article": {
      const [row] = await db.select({ id: articlesTable.id }).from(articlesTable)
        .where(and(eq(articlesTable.id, target.numericId), eq(articlesTable.published, true))).limit(1);
      return !!row;
    }
    case "video": {
      const [row] = await db.select({ id: videosTable.id }).from(videosTable).where(eq(videosTable.id, target.numericId)).limit(1);
      return !!row;
    }
    case "afisha": {
      const [row] = await db.select({ id: afishaEventsTable.id }).from(afishaEventsTable)
        .where(and(eq(afishaEventsTable.id, target.numericId), eq(afishaEventsTable.isPublished, true))).limit(1);
      return !!row;
    }
    case "gallery": {
      const [row] = await db.select({ id: galleryFoldersTable.id }).from(galleryFoldersTable)
        .where(eq(galleryFoldersTable.id, target.numericId)).limit(1);
      return !!row;
    }
  }
}

async function findUser(req: Request) {
  const tokenUser = getAuthenticatedUser(req);
  if (!tokenUser) return null;
  const [user] = await db.select({
    id: usersTable.id,
    username: usersTable.username,
    displayName: usersTable.displayName,
    avatarUrl: usersTable.avatarUrl,
    role: usersTable.role,
  }).from(usersTable).where(eq(usersTable.username, tokenUser.username)).limit(1);
  return user ?? null;
}

async function getReactionSummary(target: Target, userId?: number) {
  if (target.type === "post") {
    const rows = await db.select({ type: reactionsTable.type, userId: reactionsTable.userId })
      .from(reactionsTable).where(eq(reactionsTable.postId, target.numericId));
    return {
      likes: rows.filter((row) => row.type === "like").length,
      dislikes: rows.filter((row) => row.type === "dislike").length,
      userReaction: rows.find((row) => row.userId === userId)?.type ?? null,
    };
  }

  const rows = await db.select({ type: materialReactionsTable.type, userId: materialReactionsTable.userId })
    .from(materialReactionsTable)
    .where(and(eq(materialReactionsTable.materialType, target.type), eq(materialReactionsTable.materialId, target.id)));
  return {
    likes: rows.filter((row) => row.type === "like").length,
    dislikes: rows.filter((row) => row.type === "dislike").length,
    userReaction: rows.find((row) => row.userId === userId)?.type ?? null,
  };
}

async function getComments(target: Target) {
  if (target.type === "post") {
    return db.select({
      id: commentsTable.id,
      userId: commentsTable.userId,
      content: commentsTable.content,
      createdAt: commentsTable.createdAt,
      parentId: commentsTable.parentId,
      username: usersTable.username,
      displayName: usersTable.displayName,
      avatarUrl: usersTable.avatarUrl,
      role: usersTable.role,
    }).from(commentsTable)
      .leftJoin(usersTable, eq(commentsTable.userId, usersTable.id))
      .where(eq(commentsTable.postId, target.numericId))
      .orderBy(desc(commentsTable.createdAt));
  }

  return db.select({
    id: materialCommentsTable.id,
    userId: materialCommentsTable.userId,
    content: materialCommentsTable.content,
    createdAt: materialCommentsTable.createdAt,
    parentId: materialCommentsTable.parentId,
    username: usersTable.username,
    displayName: usersTable.displayName,
    avatarUrl: usersTable.avatarUrl,
    role: usersTable.role,
  }).from(materialCommentsTable)
    .leftJoin(usersTable, eq(materialCommentsTable.userId, usersTable.id))
    .where(and(eq(materialCommentsTable.materialType, target.type), eq(materialCommentsTable.materialId, target.id)))
    .orderBy(desc(materialCommentsTable.createdAt));
}

router.get("/materials/:materialType/:materialId/feedback", async (req, res) => {
  const target = parseTarget(req.params.materialType, req.params.materialId);
  if (!target) { res.status(400).json({ message: "Invalid material" }); return; }
  if (!(await targetExists(target))) { res.status(404).json({ message: "Material not found" }); return; }

  const user = await findUser(req);
  const [reactions, comments] = await Promise.all([
    getReactionSummary(target, user?.id),
    getComments(target),
  ]);
  res.json({ reactions, comments });
});

router.post("/materials/:materialType/:materialId/reactions", async (req, res) => {
  const target = parseTarget(req.params.materialType, req.params.materialId);
  if (!target) { res.status(400).json({ message: "Invalid material" }); return; }
  if (!(await targetExists(target))) { res.status(404).json({ message: "Material not found" }); return; }
  const type = req.body?.type;
  if (type !== "like" && type !== "dislike") {
    res.status(400).json({ message: "Reaction must be like or dislike" });
    return;
  }

  const user = await findUser(req);
  if (!user) { res.status(401).json({ message: "Войдите, чтобы поставить реакцию." }); return; }

  if (target.type === "post") {
    const [existing] = await db.select({ id: reactionsTable.id, type: reactionsTable.type })
      .from(reactionsTable)
      .where(and(eq(reactionsTable.postId, target.numericId), eq(reactionsTable.userId, user.id))).limit(1);
    if (existing?.type === type) {
      await db.delete(reactionsTable).where(eq(reactionsTable.id, existing.id));
    } else if (existing) {
      await db.update(reactionsTable).set({ type }).where(eq(reactionsTable.id, existing.id));
    } else {
      await db.insert(reactionsTable).values({ postId: target.numericId, userId: user.id, type });
    }
  } else {
    const [existing] = await db.select({ id: materialReactionsTable.id, type: materialReactionsTable.type })
      .from(materialReactionsTable)
      .where(and(
        eq(materialReactionsTable.materialType, target.type),
        eq(materialReactionsTable.materialId, target.id),
        eq(materialReactionsTable.userId, user.id),
      )).limit(1);
    if (existing?.type === type) {
      await db.delete(materialReactionsTable).where(eq(materialReactionsTable.id, existing.id));
    } else if (existing) {
      await db.update(materialReactionsTable).set({ type }).where(eq(materialReactionsTable.id, existing.id));
    } else {
      await db.insert(materialReactionsTable).values({ materialType: target.type, materialId: target.id, userId: user.id, type });
    }
  }

  res.json(await getReactionSummary(target, user.id));
});

router.post("/materials/:materialType/:materialId/comments", async (req, res) => {
  const target = parseTarget(req.params.materialType, req.params.materialId);
  if (!target) { res.status(400).json({ message: "Invalid material" }); return; }
  if (!(await targetExists(target))) { res.status(404).json({ message: "Material not found" }); return; }
  const user = await findUser(req);
  if (!user) { res.status(401).json({ message: "Войдите, чтобы оставить комментарий." }); return; }

  const rawContent = req.body?.content;
  if (typeof rawContent !== "string" || !rawContent.trim() || rawContent.trim().length > 1000) {
    res.status(400).json({ message: "Комментарий должен содержать от 1 до 1000 символов." });
    return;
  }
  const content = rawContent.trim();
  let parentId: number | null = null;
  if (req.body?.parentId != null) {
    parentId = Number(req.body.parentId);
    if (!Number.isSafeInteger(parentId) || parentId < 1) {
      res.status(400).json({ message: "Некорректный родительский комментарий." });
      return;
    }
    const parentQuery = target.type === "post"
      ? db.select({ id: commentsTable.id }).from(commentsTable)
        .where(and(eq(commentsTable.id, parentId), eq(commentsTable.postId, target.numericId))).limit(1)
      : db.select({ id: materialCommentsTable.id }).from(materialCommentsTable)
        .where(and(
          eq(materialCommentsTable.id, parentId),
          eq(materialCommentsTable.materialType, target.type),
          eq(materialCommentsTable.materialId, target.id),
        )).limit(1);
    const [parent] = await parentQuery;
    if (!parent) { res.status(404).json({ message: "Родительский комментарий не найден." }); return; }
  }

  let commentId: number;
  if (target.type === "post") {
    const values: { postId: number; userId: number; content: string; parentId?: number } = {
      postId: target.numericId, userId: user.id, content,
    };
    if (parentId !== null) values.parentId = parentId;
    const [{ id }] = await db.insert(commentsTable).values(values).$returningId();
    commentId = id;
  } else {
    const values: { materialType: string; materialId: string; userId: number; content: string; parentId?: number } = {
      materialType: target.type, materialId: target.id, userId: user.id, content,
    };
    if (parentId !== null) values.parentId = parentId;
    const [{ id }] = await db.insert(materialCommentsTable).values(values).$returningId();
    commentId = id;
  }

  res.status(201).json({
    id: commentId,
    userId: user.id,
    content,
    parentId,
    createdAt: new Date().toISOString(),
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    role: user.role,
  });
});

router.delete("/materials/:materialType/:materialId/comments/:commentId", async (req, res) => {
  const target = parseTarget(req.params.materialType, req.params.materialId);
  const commentId = Number(req.params.commentId);
  if (!target || !Number.isSafeInteger(commentId) || commentId < 1) {
    res.status(400).json({ message: "Invalid material or comment" });
    return;
  }
  const user = await findUser(req);
  if (!user && !isAdminSession(req)) { res.status(401).json({ message: "Unauthorized" }); return; }

  if (target.type === "post") {
    const [comment] = await db.select({ id: commentsTable.id, userId: commentsTable.userId })
      .from(commentsTable).where(and(eq(commentsTable.id, commentId), eq(commentsTable.postId, target.numericId))).limit(1);
    if (!comment) { res.status(404).json({ message: "Комментарий не найден." }); return; }
    if (comment.userId !== user?.id && !isAdminSession(req)) { res.status(403).json({ message: "Forbidden" }); return; }
    await db.delete(commentsTable).where(eq(commentsTable.id, commentId));
  } else {
    const [comment] = await db.select({ id: materialCommentsTable.id, userId: materialCommentsTable.userId })
      .from(materialCommentsTable).where(and(
        eq(materialCommentsTable.id, commentId),
        eq(materialCommentsTable.materialType, target.type),
        eq(materialCommentsTable.materialId, target.id),
      )).limit(1);
    if (!comment) { res.status(404).json({ message: "Комментарий не найден." }); return; }
    if (comment.userId !== user?.id && !isAdminSession(req)) { res.status(403).json({ message: "Forbidden" }); return; }
    await db.delete(materialCommentsTable).where(eq(materialCommentsTable.id, commentId));
  }
  res.json({ success: true });
});

router.get("/admin/material-comments", requireModerator, async (req, res) => {
  const requestedLimit = Number(req.query.limit) || 50;
  const limit = Math.max(1, Math.min(requestedLimit, 100));
  const comments = await db.select({
    id: materialCommentsTable.id,
    materialType: materialCommentsTable.materialType,
    materialId: materialCommentsTable.materialId,
    userId: materialCommentsTable.userId,
    username: usersTable.username,
    displayName: usersTable.displayName,
    content: materialCommentsTable.content,
    createdAt: materialCommentsTable.createdAt,
  }).from(materialCommentsTable)
    .leftJoin(usersTable, eq(materialCommentsTable.userId, usersTable.id))
    .orderBy(desc(materialCommentsTable.createdAt))
    .limit(limit);
  res.json(comments);
});

router.delete("/admin/material-comments/:id", requireModerator, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ message: "Некорректный номер комментария." });
    return;
  }
  const [comment] = await db.select({ id: materialCommentsTable.id })
    .from(materialCommentsTable).where(eq(materialCommentsTable.id, id)).limit(1);
  if (!comment) { res.status(404).json({ message: "Комментарий не найден." }); return; }
  await db.delete(materialCommentsTable).where(eq(materialCommentsTable.id, id));
  res.json({ success: true });
});

export default router;
