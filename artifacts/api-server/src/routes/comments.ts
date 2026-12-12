import { Router } from "express";
import { db } from "@workspace/db";
import { commentsTable, usersTable, postsTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";
import { getAuthenticatedUser } from "../lib/user-auth";
import { requireModerator } from "../lib/role-auth";

const router = Router();

// Helper to extract user from token

// Get comments for a post
router.get("/posts/:postId/comments", async (req, res) => {
  const postId = parseInt(req.params.postId);
  if (isNaN(postId)) { res.status(400).json({ message: "Invalid postId" }); return; }

  const comments = await db
    .select({
      id: commentsTable.id,
      postId: commentsTable.postId,
      userId: commentsTable.userId,
      content: commentsTable.content,
      createdAt: commentsTable.createdAt,
      parentId: commentsTable.parentId,
      username: usersTable.username,
      displayName: usersTable.displayName,
      avatarUrl: usersTable.avatarUrl,
      role: usersTable.role,
    })
    .from(commentsTable)
    .leftJoin(usersTable, eq(commentsTable.userId, usersTable.id))
    .where(eq(commentsTable.postId, postId))
    .orderBy(desc(commentsTable.createdAt));

  res.json(comments);
});

// Staff moderation queue
router.get("/admin/comments", requireModerator, async (req, res) => {
  const requestedLimit = Number(req.query.limit) || 50;
  const limit = Math.max(1, Math.min(requestedLimit, 100));
  const comments = await db.select({
    id: commentsTable.id,
    postId: commentsTable.postId,
    postTitle: postsTable.title,
    userId: commentsTable.userId,
    username: usersTable.username,
    displayName: usersTable.displayName,
    content: commentsTable.content,
    createdAt: commentsTable.createdAt,
  })
    .from(commentsTable)
    .leftJoin(usersTable, eq(commentsTable.userId, usersTable.id))
    .leftJoin(postsTable, eq(commentsTable.postId, postsTable.id))
    .orderBy(desc(commentsTable.createdAt))
    .limit(limit);
  res.json(comments);
});

router.delete("/admin/comments/:id", requireModerator, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    res.status(400).json({ message: "Некорректный номер комментария." });
    return;
  }
  const [existing] = await db.select({ id: commentsTable.id }).from(commentsTable).where(eq(commentsTable.id, id));
  if (!existing) {
    res.status(404).json({ message: "Комментарий не найден." });
    return;
  }
  await db.delete(commentsTable).where(eq(commentsTable.id, id));
  res.json({ success: true });
});

// Add comment to a post
router.post("/posts/:postId/comments", async (req, res) => {
  const tokenUser = getAuthenticatedUser(req);
  if (!tokenUser) { res.status(401).json({ message: "Unauthorized" }); return; }

  const postId = parseInt(req.params.postId);
  if (isNaN(postId)) { res.status(400).json({ message: "Invalid postId" }); return; }

  const { content, parentId } = req.body ?? {};
  if (typeof content !== "string" || content.trim().length === 0 || content.length > 1000) {
    res.status(400).json({ message: "Комментарий: 1–1000 символов" }); return;
  }

  const [user] = await db.select({ id: usersTable.id, role: usersTable.role }).from(usersTable).where(eq(usersTable.username, tokenUser.username));
  if (!user) { res.status(401).json({ message: "User not found" }); return; }

  // Validate parentId if provided
  if (parentId != null) {
    const pid = parseInt(parentId);
    if (isNaN(pid)) { res.status(400).json({ message: "Invalid parentId" }); return; }
    const [parent] = await db.select({ id: commentsTable.id, postId: commentsTable.postId }).from(commentsTable).where(eq(commentsTable.id, pid));
    if (!parent) { res.status(404).json({ message: "Родительский комментарий не найден" }); return; }
    if (parent.postId !== postId) { res.status(400).json({ message: "Родительский комментарий принадлежит другому посту" }); return; }
  }

  const insertData: any = { postId, userId: user.id, content: content.trim() };
  if (parentId != null) insertData.parentId = parseInt(parentId);
  const [{ id: newId }] = await db.insert(commentsTable).values(insertData).$returningId();
  const [comment] = await db.select().from(commentsTable).where(eq(commentsTable.id, newId));
  res.status(201).json({ ...comment, username: tokenUser.username, displayName: tokenUser.displayName, role: user.role });
});

// Delete a comment
router.delete("/comments/:id", async (req, res) => {
  const tokenUser = getAuthenticatedUser(req);
  if (!tokenUser) { res.status(401).json({ message: "Unauthorized" }); return; }

  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ message: "Invalid id" }); return; }

  const [user] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.username, tokenUser.username));
  if (!user) { res.status(401).json({ message: "User not found" }); return; }

  const [comment] = await db.select().from(commentsTable).where(eq(commentsTable.id, id));
  if (!comment) { res.status(404).json({ message: "Not found" }); return; }
  if (comment.userId !== user.id) { res.status(403).json({ message: "Forbidden" }); return; }

  await db.delete(commentsTable).where(eq(commentsTable.id, id));
  res.json({ success: true });
});

export default router;
