import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { ThumbsDown, ThumbsUp, Trash2, User, Send } from "lucide-react";
import { useUserAuth } from "@/hooks/use-user-auth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api-url";

export type MaterialType = "post" | "article" | "video" | "afisha" | "gallery";
type ReactionType = "like" | "dislike";

interface MaterialComment {
  id: number;
  userId: number;
  content: string;
  createdAt: string;
  parentId: number | null;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  role: string | null;
}

interface FeedbackData {
  reactions: { likes: number; dislikes: number; userReaction: ReactionType | null };
  comments: MaterialComment[];
}

const EMPTY_FEEDBACK: FeedbackData = {
  reactions: { likes: 0, dislikes: 0, userReaction: null },
  comments: [],
};

function roleLabel(role: string | null) {
  if (role === "owner") return "Владелец";
  if (role === "administrator") return "Администратор";
  if (role === "moderator") return "Модератор";
  return null;
}

export default function MaterialFeedback({ materialType, materialId }: { materialType: MaterialType; materialId: number | string }) {
  const { session, isLoggedIn } = useUserAuth();
  const [feedback, setFeedback] = useState<FeedbackData>(EMPTY_FEEDBACK);
  const [commentText, setCommentText] = useState("");
  const [replyText, setReplyText] = useState("");
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const id = String(materialId);
  const baseUrl = `/api/materials/${materialType}/${encodeURIComponent(id)}`;

  const loadFeedback = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (session?.token) headers.Authorization = `Bearer ${session.token}`;
      const response = await apiFetch(`${baseUrl}/feedback`, { headers });
      if (!response.ok) throw new Error("Не удалось загрузить реакции и комментарии");
      const data = await response.json();
      setFeedback({
        reactions: {
          likes: Number(data.reactions?.likes) || 0,
          dislikes: Number(data.reactions?.dislikes) || 0,
          userReaction: data.reactions?.userReaction === "like" || data.reactions?.userReaction === "dislike"
            ? data.reactions.userReaction
            : null,
        },
        comments: Array.isArray(data.comments) ? data.comments : [],
      });
      setError("");
    } catch {
      setError("Не удалось загрузить обсуждение. Попробуйте обновить страницу.");
    }
  }, [baseUrl, session?.token]);

  useEffect(() => { void loadFeedback(); }, [loadFeedback]);

  const commentsByParent = useMemo(() => {
    const grouped = new Map<number, MaterialComment[]>();
    for (const comment of feedback.comments) {
      const key = comment.parentId ?? 0;
      const siblings = grouped.get(key) ?? [];
      siblings.push(comment);
      grouped.set(key, siblings);
    }
    for (const siblings of grouped.values()) {
      siblings.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    }
    return grouped;
  }, [feedback.comments]);

  const toggleReaction = async (type: ReactionType) => {
    if (!isLoggedIn || !session?.token) return;
    try {
      const response = await apiFetch(`${baseUrl}/reactions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Не удалось сохранить реакцию");
      setFeedback((current) => ({ ...current, reactions: data }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить реакцию");
    }
  };

  const submitComment = async (event: FormEvent<HTMLFormElement>, content: string, parentId: number | null) => {
    event.preventDefault();
    if (!isLoggedIn || !session?.token || !content.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      const response = await apiFetch(`${baseUrl}/comments`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ content: content.trim(), ...(parentId === null ? {} : { parentId }) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Не удалось отправить комментарий");
      setFeedback((current) => ({ ...current, comments: [...current.comments, data] }));
      if (parentId === null) setCommentText("");
      else { setReplyText(""); setReplyTo(null); }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось отправить комментарий");
    } finally {
      setSubmitting(false);
    }
  };

  const deleteComment = async (commentId: number) => {
    if (!session?.token) return;
    try {
      const response = await apiFetch(`${baseUrl}/comments/${commentId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (!response.ok) throw new Error("Не удалось удалить комментарий");
      const descendants = new Set<number>([commentId]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const comment of feedback.comments) {
          if (comment.parentId !== null && descendants.has(comment.parentId) && !descendants.has(comment.id)) {
            descendants.add(comment.id);
            changed = true;
          }
        }
      }
      setFeedback((current) => ({ ...current, comments: current.comments.filter((comment) => !descendants.has(comment.id)) }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось удалить комментарий");
    }
  };

  const renderThread = (parentId: number | null, depth = 0): ReactNode => {
    const siblings = commentsByParent.get(parentId ?? 0) ?? [];
    return siblings.map((comment) => {
      const author = comment.displayName || comment.username || "Пользователь";
      const ownComment = session?.username === comment.username;
      const label = roleLabel(comment.role);
      return (
        <div key={comment.id} className="space-y-3" style={depth > 0 ? { marginLeft: `${Math.min(depth, 4) * 12}px` } : undefined}>
          <article className="rounded-xl border border-border/60 bg-secondary/20 p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted">
                {comment.avatarUrl ? <img src={comment.avatarUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : <User className="h-4 w-4 text-muted-foreground" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-bold">{author}</span>
                  {label && <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">{label}</span>}
                  <time className="text-xs text-muted-foreground" dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleDateString("ru-RU")}</time>
                  {ownComment && <button type="button" onClick={() => void deleteComment(comment.id)} className="ml-auto text-muted-foreground transition-colors hover:text-destructive" aria-label="Удалить комментарий"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground/85">{comment.content}</p>
                {isLoggedIn && (
                  <button type="button" onClick={() => { setReplyTo(replyTo === comment.id ? null : comment.id); setReplyText(""); }} className="mt-2 text-xs font-semibold text-muted-foreground transition-colors hover:text-primary">
                    {replyTo === comment.id ? "Отмена" : "Ответить"}
                  </button>
                )}
              </div>
            </div>
          </article>
          {replyTo === comment.id && isLoggedIn && (
            <form onSubmit={(event) => void submitComment(event, replyText, comment.id)} className="ml-3 flex gap-2 sm:ml-8">
              <Textarea value={replyText} onChange={(event) => setReplyText(event.target.value)} placeholder={`Ответ для ${author}...`} maxLength={1000} rows={2} className="min-h-10 resize-y text-sm" />
              <Button type="submit" size="icon" aria-label="Отправить ответ" disabled={submitting || !replyText.trim()}><Send className="h-4 w-4" /></Button>
            </form>
          )}
          {renderThread(comment.id, depth + 1)}
        </div>
      );
    });
  };

  return (
    <section className="mt-12 border-t border-border pt-8" aria-label="Реакции и комментарии">
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void toggleReaction("like")} disabled={!isLoggedIn} aria-pressed={feedback.reactions.userReaction === "like"} title={isLoggedIn ? "Нравится" : "Войдите, чтобы поставить реакцию"} className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${feedback.reactions.userReaction === "like" ? "border-green-500/40 bg-green-500/10 text-green-600 dark:text-green-400" : "border-border text-muted-foreground hover:text-green-600"} disabled:cursor-not-allowed disabled:opacity-50`}>
          <ThumbsUp className="h-4 w-4" /> Нравится <span>{feedback.reactions.likes}</span>
        </button>
        <button type="button" onClick={() => void toggleReaction("dislike")} disabled={!isLoggedIn} aria-pressed={feedback.reactions.userReaction === "dislike"} title={isLoggedIn ? "Не нравится" : "Войдите, чтобы поставить реакцию"} className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${feedback.reactions.userReaction === "dislike" ? "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400" : "border-border text-muted-foreground hover:text-red-600"} disabled:cursor-not-allowed disabled:opacity-50`}>
          <ThumbsDown className="h-4 w-4" /> Не нравится <span>{feedback.reactions.dislikes}</span>
        </button>
        {!isLoggedIn && <span className="text-xs text-muted-foreground"><Link href="/login" className="font-semibold text-primary hover:underline">Войдите</Link>, чтобы реагировать и комментировать.</span>}
      </div>

      <h2 className="mb-5 text-xl font-black uppercase tracking-tight">Комментарии ({feedback.comments.length})</h2>
      {isLoggedIn ? (
        <form onSubmit={(event) => void submitComment(event, commentText, null)} className="mb-8 flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted">
            {session?.avatarUrl ? <img src={session.avatarUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : <User className="h-4 w-4 text-muted-foreground" />}
          </div>
          <div className="flex min-w-0 flex-1 gap-2">
            <Textarea value={commentText} onChange={(event) => setCommentText(event.target.value)} placeholder="Напишите комментарий..." maxLength={1000} rows={2} className="min-h-10 resize-y" />
            <Button type="submit" size="icon" aria-label="Отправить комментарий" disabled={submitting || !commentText.trim()}><Send className="h-4 w-4" /></Button>
          </div>
        </form>
      ) : (
        <p className="mb-6 text-sm text-muted-foreground"><Link href="/login" className="font-semibold text-primary hover:underline">Войдите</Link>, чтобы оставить комментарий.</p>
      )}

      {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
      {feedback.comments.length === 0 ? <p className="text-sm text-muted-foreground">Пока нет комментариев. Будьте первым!</p> : <div className="space-y-4">{renderThread(null)}</div>}
    </section>
  );
}
