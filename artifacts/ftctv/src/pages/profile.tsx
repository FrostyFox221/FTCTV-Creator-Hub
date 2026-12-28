import { useState, useEffect } from "react";
import { useUserAuth } from "@/hooks/use-user-auth";
import { useLocation } from "wouter";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Camera, User, CalendarDays, MessageSquare, FileText, LogOut, Pen, Shield, Mail, Bookmark, BookmarkX, ExternalLink, Plus, StickyNote, Trash2, X, Check } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { MAX_UPLOAD_BYTES } from "@workspace/object-storage-web/limits";
import { apiFetch } from "@/lib/api-url";

interface UserStats {
  commentsCount: number;
  articlesCount: number;
}

interface PersonalNote {
  id: number;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

interface SavedMaterial {
  id: number;
  title: string;
  url: string;
  savedAt: string;
}

export default function ProfilePage() {
  const { session, login, logout, isLoggedIn } = useUserAuth();
  const [, navigate] = useLocation();
  const { toast } = useToast();

  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [createdAt, setCreatedAt] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState<PersonalNote[]>([]);
  const [savedMaterials, setSavedMaterials] = useState<SavedMaterial[]>([]);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editNoteTitle, setEditNoteTitle] = useState("");
  const [editNoteContent, setEditNoteContent] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    if (!isLoggedIn) { navigate("/login"); return; }

    // Load profile
    apiFetch("/api/profile/me", {
      headers: { Authorization: `Bearer ${session!.token}` },
    })
      .then(r => r.json())
      .then(data => {
        setDisplayName(data.displayName || "");
        setAvatarUrl(data.avatarUrl || "");
        setCreatedAt(data.createdAt || "");
        setEmail(data.email || "");
      })
      .catch(() => {});

    // Load stats
    apiFetch("/api/profile/me/stats", {
      headers: { Authorization: `Bearer ${session!.token}` },
    })
      .then(r => r.json())
      .then(data => setStats(data))
      .catch(() => {});
  }, [isLoggedIn]);

  useEffect(() => {
    if (!session?.token) return;
    let active = true;
    const headers = { Authorization: `Bearer ${session.token}` };
    Promise.all([
      apiFetch("/api/account/notes", { headers }).then(async (response) => {
        if (!response.ok) throw new Error("notes");
        return response.json();
      }),
      apiFetch("/api/account/saved", { headers }).then(async (response) => {
        if (!response.ok) throw new Error("saved");
        return response.json();
      }),
    ]).then(([loadedNotes, loadedSaved]) => {
      if (!active) return;
      setNotes(Array.isArray(loadedNotes) ? loadedNotes : []);
      setSavedMaterials(Array.isArray(loadedSaved) ? loadedSaved : []);
    }).catch(() => {});
    return () => { active = false; };
  }, [session?.token]);

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !noteContent.trim()) return;
    setSavingNote(true);
    try {
      const res = await apiFetch("/api/account/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` },
        body: JSON.stringify({ title: noteTitle, content: noteContent }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Не удалось сохранить заметку.");
      setNotes(current => [data, ...current]);
      setNoteTitle("");
      setNoteContent("");
      toast({ title: "Заметка сохранена" });
    } catch (err) {
      toast({ title: "Ошибка", description: err instanceof Error ? err.message : "Попробуйте ещё раз.", variant: "destructive" });
    } finally {
      setSavingNote(false);
    }
  };

  const handleUpdateNote = async (id: number) => {
    if (!session || !editNoteContent.trim()) return;
    setSavingNote(true);
    try {
      const res = await apiFetch(`/api/account/notes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` },
        body: JSON.stringify({ title: editNoteTitle, content: editNoteContent }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Не удалось обновить заметку.");
      setNotes(current => current.map(note => note.id === id ? data : note));
      setEditingNoteId(null);
      toast({ title: "Изменения сохранены" });
    } catch (err) {
      toast({ title: "Ошибка", description: err instanceof Error ? err.message : "Попробуйте ещё раз.", variant: "destructive" });
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (id: number) => {
    if (!session) return;
    try {
      const res = await apiFetch(`/api/account/notes/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Не удалось удалить заметку.");
      setNotes(current => current.filter(note => note.id !== id));
      toast({ title: "Заметка удалена" });
    } catch (err) {
      toast({ title: "Ошибка", description: err instanceof Error ? err.message : "Попробуйте ещё раз.", variant: "destructive" });
    }
  };

  const handleRemoveSaved = async (id: number) => {
    if (!session) return;
    try {
      const res = await apiFetch(`/api/account/saved/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Не удалось удалить материал.");
      setSavedMaterials(current => current.filter(item => item.id !== id));
      toast({ title: "Материал удалён из сохранённого" });
    } catch (err) {
      toast({ title: "Ошибка", description: err instanceof Error ? err.message : "Попробуйте ещё раз.", variant: "destructive" });
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      toast({ title: "Ошибка", description: "Максимальный размер файла — 5 ГБ", variant: "destructive" });
      return;
    }
    setUploading(true);
    try {
      const res = await apiFetch(`/api/upload?name=${encodeURIComponent(file.name)}`, {
        method: "POST",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
        },
        body: file,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Ошибка загрузки");
      setAvatarUrl(data.url);
      // Immediately persist avatar to server
      const patchRes = await apiFetch("/api/profile/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.token}` },
        body: JSON.stringify({ avatarUrl: data.url }),
      });
      if (patchRes.ok) {
        const updated = await patchRes.json();
        if (session) login({ ...session, avatarUrl: updated.avatarUrl });
        toast({ title: "Фото загружено и сохранено" });
      } else {
        toast({ title: "Фото загружено", description: "Но не удалось сохранить на сервер. Сохраните профиль вручную.", variant: "destructive" });
      }
    } catch (err: any) {
      toast({ title: "Ошибка", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setLoading(true);
    try {
      const res = await apiFetch("/api/profile/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ displayName, avatarUrl: avatarUrl || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Ошибка сохранения");
      login({ ...session, displayName: data.displayName, avatarUrl: data.avatarUrl });
      toast({ title: "Профиль обновлён" });
      setEditing(false);
    } catch (err: any) {
      toast({ title: "Ошибка", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    toast({ title: "Вы вышли из аккаунта" });
    navigate("/");
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "—";
    try {
      return new Date(dateStr).toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    } catch {
      return "—";
    }
  };

  if (!isLoggedIn) return null;

  return (
    <div className="min-h-[70vh] px-4 py-10 max-w-3xl mx-auto">
      <h1 className="text-2xl font-black uppercase tracking-tight mb-8">Личный кабинет</h1>

      {/* Account Info Card */}
      <div className="bg-card border rounded-2xl p-6 sm:p-8 shadow-sm mb-6">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          {/* Avatar */}
          <div className="flex flex-col items-center gap-2 shrink-0">
            <div
              className="relative w-24 h-24 rounded-full bg-muted border-2 border-border overflow-hidden cursor-pointer group"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="avatar" className="w-full h-full object-cover" loading="lazy" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <User className="w-10 h-10 text-muted-foreground" />
                </div>
              )}
              <label className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                <Camera className="w-6 h-6 text-white" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleAvatarUpload}
                  disabled={uploading}
                />
              </label>
            </div>
            <span className="text-xs text-muted-foreground">
              {uploading ? "Загрузка..." : "Изменить фото"}
            </span>
          </div>

          {/* User Info */}
          <div className="flex-1 w-full text-center sm:text-left">
            <h2 className="text-xl font-bold">{displayName || session?.username}</h2>
            <p className="text-sm text-muted-foreground mt-1">@{session?.username}</p>

            <div className="flex flex-col sm:flex-row gap-3 mt-4 text-sm text-muted-foreground">
              <div className="flex items-center gap-1.5 justify-center sm:justify-start">
                <CalendarDays className="w-4 h-4" />
                <span>Регистрация: {formatDate(createdAt)}</span>
              </div>
              <div className="flex items-center gap-1.5 justify-center sm:justify-start">
                <Shield className="w-4 h-4" />
                <span>Пользователь</span>
              </div>
              {email && (
                <div className="flex items-center gap-1.5 justify-center sm:justify-start">
                  <Mail className="w-4 h-4" />
                  <span>{email}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Activity Stats */}
      <div className="grid grid-cols-2 gap-3 mb-6">
        <div className="bg-card border rounded-xl p-4 text-center shadow-sm">
          <MessageSquare className="w-5 h-5 mx-auto mb-2 text-blue-500" />
          <div className="text-2xl font-bold">{stats?.commentsCount ?? "—"}</div>
          <div className="text-xs text-muted-foreground mt-1">Комментариев</div>
        </div>
        <div className="bg-card border rounded-xl p-4 text-center shadow-sm">
          <FileText className="w-5 h-5 mx-auto mb-2 text-orange-500" />
          <div className="text-2xl font-bold">{stats?.articlesCount ?? "—"}</div>
          <div className="text-xs text-muted-foreground mt-1">Статей</div>
        </div>
      </div>

      {/* Personal notes */}
      <section className="bg-card border rounded-2xl p-6 sm:p-8 shadow-sm mb-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2"><StickyNote className="w-5 h-5 text-primary" /> Мои заметки</h3>
            <p className="text-sm text-muted-foreground mt-1">Личное пространство — заметки видны только вам.</p>
          </div>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{notes.length} {notes.length === 1 ? "заметка" : "заметок"}</span>
        </div>

        <form onSubmit={handleCreateNote} className="rounded-2xl border border-border/70 bg-muted/30 p-4 sm:p-5 space-y-3">
          <Input
            value={noteTitle}
            onChange={e => setNoteTitle(e.target.value)}
            placeholder="Название заметки (необязательно)"
            maxLength={160}
            aria-label="Название заметки"
          />
          <Textarea
            value={noteContent}
            onChange={e => setNoteContent(e.target.value)}
            placeholder="Запишите мысль, идею или напоминание…"
            rows={4}
            maxLength={20000}
            required
            aria-label="Текст заметки"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">{noteContent.length.toLocaleString("ru-RU")} / 20 000</span>
            <Button type="submit" disabled={savingNote || !noteContent.trim()} className="gap-2">
              <Plus className="h-4 w-4" /> {savingNote ? "Сохраняю…" : "Добавить заметку"}
            </Button>
          </div>
        </form>

        <div className="mt-4 space-y-3">
          {notes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Пока заметок нет. Добавьте первую — она будет привязана к вашему аккаунту.
            </div>
          ) : notes.map(note => (
            <article key={note.id} className="rounded-xl border border-border/70 p-4 sm:p-5">
              {editingNoteId === note.id ? (
                <div className="space-y-3">
                  <Input value={editNoteTitle} onChange={e => setEditNoteTitle(e.target.value)} maxLength={160} aria-label="Название заметки" />
                  <Textarea value={editNoteContent} onChange={e => setEditNoteContent(e.target.value)} rows={4} maxLength={20000} aria-label="Текст заметки" />
                  <div className="flex gap-2 justify-end">
                    <Button type="button" variant="outline" size="sm" onClick={() => setEditingNoteId(null)}><X className="w-4 h-4 mr-1" /> Отмена</Button>
                    <Button type="button" size="sm" disabled={savingNote || !editNoteContent.trim()} onClick={() => handleUpdateNote(note.id)}><Check className="w-4 h-4 mr-1" /> Сохранить</Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="font-bold break-words">{note.title}</h4>
                      <p className="mt-1 text-xs text-muted-foreground">Обновлено {formatDate(note.updatedAt)}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button type="button" variant="ghost" size="icon" aria-label="Редактировать заметку" onClick={() => { setEditingNoteId(note.id); setEditNoteTitle(note.title); setEditNoteContent(note.content); }}><Pen className="h-4 w-4" /></Button>
                      <Button type="button" variant="ghost" size="icon" aria-label="Удалить заметку" onClick={() => handleDeleteNote(note.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-foreground/85">{note.content}</p>
                </>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* Saved materials */}
      <section className="bg-card border rounded-2xl p-6 sm:p-8 shadow-sm mb-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
          <div>
            <h3 className="text-lg font-bold flex items-center gap-2"><Bookmark className="w-5 h-5 text-primary" /> Сохранённое</h3>
            <p className="text-sm text-muted-foreground mt-1">Сохраняйте интересные страницы сайта кнопкой «Сохранить».</p>
          </div>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{savedMaterials.length} материалов</span>
        </div>
        {savedMaterials.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-6 text-center">
            <BookmarkX className="mx-auto h-6 w-6 text-muted-foreground" />
            <p className="mt-2 text-sm text-muted-foreground">Сохранённых материалов пока нет.</p>
            <p className="mt-1 text-xs text-muted-foreground">Откройте любую страницу FTCTV и нажмите плавающую кнопку «Сохранить».</p>
          </div>
        ) : (
          <div className="space-y-2">
            {savedMaterials.map(item => (
              <div key={item.id} className="flex items-center gap-3 rounded-xl border border-border/70 p-3 sm:p-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Bookmark className="h-5 w-5" /></div>
                <a href={item.url} className="min-w-0 flex-1 group" title={item.title}>
                  <span className="block truncate font-semibold group-hover:text-primary">{item.title}</span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">{item.url} · {formatDate(item.savedAt)}</span>
                </a>
                <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <Button type="button" variant="ghost" size="icon" aria-label="Убрать из сохранённого" onClick={() => handleRemoveSaved(item.id)}>
                  <Trash2 className="h-4 w-4 text-muted-foreground" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Settings Card */}
      <div className="bg-card border rounded-2xl p-6 sm:p-8 shadow-sm mb-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Pen className="w-4 h-4" /> Настройки профиля
          </h3>
          {!editing && (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              Редактировать
            </Button>
          )}
        </div>

        {editing ? (
          <form onSubmit={handleSave} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Логин</label>
              <Input value={session?.username || ""} disabled className="opacity-60" />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Отображаемое имя</label>
              <Input
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                placeholder="Ваше имя"
                minLength={2}
                maxLength={50}
                required
              />
            </div>
            <div className="flex gap-3">
              <Button type="submit" disabled={loading || uploading} className="uppercase font-bold tracking-wider">
                {loading ? "Сохранение..." : "Сохранить"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setEditing(false)}>
                Отмена
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-border/50">
              <span className="text-muted-foreground">Логин</span>
              <span className="font-medium">@{session?.username}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-border/50">
              <span className="text-muted-foreground">Отображаемое имя</span>
              <span className="font-medium">{displayName || "—"}</span>
            </div>
            {email && (
              <div className="flex justify-between py-2 border-b border-border/50">
                <span className="text-muted-foreground">Email</span>
                <span className="font-medium">{email}</span>
              </div>
            )}
            <div className="flex justify-between py-2">
              <span className="text-muted-foreground">Дата регистрации</span>
              <span className="font-medium">{formatDate(createdAt)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Logout */}
      <div className="flex justify-center">
        <Button variant="outline" className="gap-2 text-destructive hover:text-destructive" onClick={handleLogout}>
          <LogOut className="w-4 h-4" />
          Выйти из аккаунта
        </Button>
      </div>
    </div>
  );
}
