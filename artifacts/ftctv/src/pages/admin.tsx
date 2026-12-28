import { useState, useEffect, useRef, useCallback, type FormEvent } from "react";
import { useGetPosts, useGetLivestream, useGetTelegramStatus, useGetSchedule, useGetBanners, useGetMaintenanceStatus, useGetStories } from "@workspace/api-client-react";
import { useAdminFetch } from "@/hooks/use-admin-fetch";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Trash2, Settings, Radio, MessageCircle, FileText, Lock, Calendar, Upload, Edit2, Star, Image, WrenchIcon, CircleDot, FolderOpen, Users, Film, ListVideo, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, X, Ticket } from "lucide-react";
import { useUpload } from "@workspace/object-storage-web/use-upload";
import { MAX_UPLOAD_BYTES } from "@workspace/object-storage-web/limits";
import { getUploadAuthorization } from "@workspace/object-storage-web/auth";
import RichTextEditor from "@/components/rich-text-editor";
import { apiFetch } from "@/lib/api-url";

const ADMIN_TOKEN_KEY = "ftctv_admin_session";

export default function Admin() {
  const [adminToken, setAdminToken] = useState<string | null>(() => localStorage.getItem(ADMIN_TOKEN_KEY));
  const [password, setPassword] = useState("");
  const [, navigate] = useLocation();
  const [role, setRole] = useState<"shared-admin" | null>(null);
  const [checkingRole, setCheckingRole] = useState(true);
  const [accessError, setAccessError] = useState("");
  const [activeTab, setActiveTab] = useState("posts");

  useEffect(() => {
    if (!adminToken) {
      setRole(null);
      setCheckingRole(false);
      return;
    }
    let active = true;
    setCheckingRole(true);
    apiFetch("/api/admin/me", { headers: { Authorization: `Bearer ${adminToken}` } })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Нет доступа к панели управления.");
        return data;
      })
      .then(() => {
        if (!active) return;
        setRole("shared-admin");
        setAccessError("");
        setActiveTab("posts");
        setCheckingRole(false);
      })
      .catch((error) => {
        if (!active) return;
        localStorage.removeItem(ADMIN_TOKEN_KEY);
        window.dispatchEvent(new Event("ftctv-admin-auth-changed"));
        setAdminToken(null);
        setRole(null);
        setAccessError(error instanceof Error ? error.message : "Не удалось проверить доступ.");
        setCheckingRole(false);
      });
    return () => { active = false; };
  }, [adminToken]);

  const loginWithPassword = async (event: FormEvent) => {
    event.preventDefault();
    setAccessError("");
    try {
      const res = await apiFetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) throw new Error(data.message || "Не удалось войти.");
      localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
      window.dispatchEvent(new Event("ftctv-admin-auth-changed"));
      setAdminToken(data.token);
      setPassword("");
    } catch (error) {
      setAccessError(error instanceof Error ? error.message : "Не удалось войти.");
    }
  };

  const logoutFromAdmin = () => {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    window.dispatchEvent(new Event("ftctv-admin-auth-changed"));
    setAdminToken(null);
    setRole(null);
  };

  const isStaff = !!role;
  const isAdmin = isStaff;
  const canEdit = isStaff;
  const canModerate = isStaff;

  const { data: postsData } = useGetPosts({ page: 1, limit: 1 }, { query: { queryKey: ["admin_dashboard_posts"], enabled: isStaff } });
  const { data: liveData } = useGetLivestream({ query: { queryKey: ["admin_dashboard_live"], enabled: isStaff } });
  const { data: tgStatus } = useGetTelegramStatus({ query: { queryKey: ["admin_dashboard_tg"], enabled: isStaff } });

  const tabs = [
    { id: "posts", label: "Новости", icon: FileText, visible: canEdit },
    { id: "banners", label: "Реклама", icon: Image, visible: isAdmin },
    { id: "stories", label: "Истории", icon: CircleDot, visible: canEdit },
    { id: "schedule", label: "Программа передач", icon: Calendar, visible: canEdit },
    { id: "programs", label: "Архив программ", icon: Film, visible: canEdit },
    { id: "live", label: "Прямой эфир", icon: Radio, visible: isAdmin },
    { id: "telegram", label: "Telegram", icon: MessageCircle, visible: isAdmin },
    { id: "maintenance", label: "Профилактика", icon: WrenchIcon, visible: isAdmin },
    { id: "settings", label: "Настройки", icon: Settings, visible: isAdmin },
    { id: "gallery", label: "Галерея", icon: FolderOpen, visible: canEdit },
    { id: "articles", label: "Статьи", icon: FileText, visible: canEdit },
    { id: "videos", label: "Видео", icon: Film, visible: canEdit },
    { id: "afisha", label: "Афиша", icon: Ticket, visible: canEdit },
    { id: "moderation", label: "Сообщество", icon: Users, visible: canModerate },
    { id: "users", label: "Пользователи", icon: Users, visible: isAdmin },
  ].filter((tab) => tab.visible);

  if (!adminToken) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <form onSubmit={loginWithPassword} className="w-full max-w-md rounded-3xl border bg-card p-8 shadow-xl">
          <Lock className="mx-auto mb-4 h-8 w-8 text-primary" />
          <h1 className="text-center text-2xl font-black uppercase">Панель управления</h1>
          <p className="mt-3 text-center text-sm text-muted-foreground">Введите пароль панели для продолжения.</p>
          <Input className="mt-6" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Пароль панели" required />
          {accessError && <p className="mt-3 text-sm text-destructive">{accessError}</p>}
          <Button className="mt-5 w-full" type="submit">Войти</Button>
        </form>
      </div>
    );
  }

  if (checkingRole) {
    return <div className="min-h-[50vh] flex items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" /></div>;
  }


  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-black uppercase tracking-tighter">Панель управления</h1>
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold uppercase text-primary">Общий доступ</span>
          </div>
          <p className="text-muted-foreground font-light text-sm mt-1">Все разделы доступны после входа по общему паролю панели.</p>
        </div>
        <div className="flex gap-2"><Button variant="outline" onClick={logoutFromAdmin} className="text-xs uppercase font-bold tracking-wider rounded-full">Выйти</Button><Button variant="outline" onClick={() => navigate("/")} className="text-xs uppercase font-bold tracking-wider rounded-full">Закрыть панель</Button></div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
        <div className="bg-card border rounded-2xl p-5 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center shrink-0"><FileText className="w-5 h-5 text-primary" /></div>
          <div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Всего новостей</p><p className="text-2xl font-black">{postsData?.total || 0}</p></div>
        </div>
        <div className="bg-card border rounded-2xl p-5 shadow-sm flex items-center gap-4">
          <div className={`w-12 h-12 rounded-full ${liveData?.isLive ? 'bg-red-500/10' : 'bg-secondary'} flex items-center justify-center shrink-0`}><Radio className={`w-5 h-5 ${liveData?.isLive ? 'text-red-500 animate-pulse' : 'text-muted-foreground'}`} /></div>
          <div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Статус эфира</p><p className="text-lg font-black">{liveData?.isLive ? 'В ЭФИРЕ' : 'Офлайн'}</p></div>
        </div>
        <div className="bg-card border rounded-2xl p-5 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[#0088cc]/10 flex items-center justify-center shrink-0"><MessageCircle className="w-5 h-5 text-[#0088cc]" /></div>
          <div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Синхронизация TG</p><p className="text-sm font-semibold mt-1 truncate">{tgStatus?.lastSync ? formatDate(tgStatus.lastSync) : 'Нет данных'}</p></div>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="mb-8 w-full justify-start flex-wrap bg-transparent h-auto p-0 gap-1 border-b rounded-none pb-px">
          {tabs.map(tab => (
            <TabsTrigger key={tab.id} value={tab.id} className="rounded-t-xl rounded-b-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-card px-3 py-2.5 uppercase tracking-wider text-[11px] font-bold flex items-center gap-1.5 text-muted-foreground data-[state=active]:text-foreground transition-colors whitespace-nowrap">
              <tab.icon className="w-4 h-4" />{tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="bg-card border rounded-b-2xl rounded-tr-2xl shadow-sm min-h-[400px]">
          {canEdit && <TabsContent value="posts" className="m-0 p-0"><PostsTab /></TabsContent>}
          {isAdmin && <TabsContent value="banners" className="m-0 p-0"><BannersTab /></TabsContent>}
          {canEdit && <TabsContent value="stories" className="m-0 p-0"><StoriesTab /></TabsContent>}
          {canEdit && <TabsContent value="schedule" className="m-0 p-0"><ScheduleTab /></TabsContent>}
          {canEdit && <TabsContent value="programs" className="m-0 p-0"><ProgramsTab /></TabsContent>}
          {isAdmin && <TabsContent value="live" className="m-0 p-0"><LiveTab /></TabsContent>}
          {isAdmin && <TabsContent value="telegram" className="m-0 p-0"><TelegramTab /></TabsContent>}
          {isAdmin && <TabsContent value="maintenance" className="m-0 p-0"><MaintenanceTab /></TabsContent>}
          {isAdmin && <TabsContent value="settings" className="m-0 p-0"><SettingsTab /></TabsContent>}
          {canEdit && <TabsContent value="gallery" className="m-0 p-0"><GalleryTab /></TabsContent>}
          {canEdit && <TabsContent value="articles" className="m-0 p-0"><ArticlesTab /></TabsContent>}
          {canEdit && <TabsContent value="videos" className="m-0 p-0"><VideosTab /></TabsContent>}
          {canEdit && <TabsContent value="afisha" className="m-0 p-0"><AfishaTab /></TabsContent>}
          {canModerate && <TabsContent value="moderation" className="m-0 p-0"><ModerationTab /></TabsContent>}
          {isAdmin && <TabsContent value="users" className="m-0 p-0"><UsersTab /></TabsContent>}
        </div>
      </Tabs>
    </div>
  );
}

function ModerationTab() {
  const { fetchWithToken, isLoading } = useAdminFetch();
  const { toast } = useToast();
  const [comments, setComments] = useState<any[]>([]);
  const [topics, setTopics] = useState<any[]>([]);

  const loadQueue = useCallback(async () => {
    try {
      const [commentList, materialCommentList, topicData] = await Promise.all([
        fetchWithToken<any[]>("/api/admin/comments?limit=50"),
        fetchWithToken<any[]>("/api/admin/material-comments?limit=50"),
        fetchWithToken<{ topics?: any[] }>("/api/forum/topics"),
      ]);
      const materialNames: Record<string, string> = { article: "Статья", video: "Видео", afisha: "Афиша", gallery: "Альбом" };
      setComments([
        ...(Array.isArray(commentList) ? commentList : []),
        ...(Array.isArray(materialCommentList) ? materialCommentList.map((comment) => ({
          ...comment,
          isMaterialFeedback: true,
          postTitle: `${materialNames[comment.materialType] || "Материал"} #${comment.materialId}`,
        })) : []),
      ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 50));
      setTopics(Array.isArray(topicData.topics) ? topicData.topics : []);
    } catch (error) {
      toast({ title: "Не удалось загрузить очередь модерации", description: error instanceof Error ? error.message : "Попробуйте позже.", variant: "destructive" });
    }
  }, [fetchWithToken, toast]);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  const removeComment = async (comment: any) => {
    try {
      const endpoint = comment.isMaterialFeedback
        ? `/api/admin/material-comments/${comment.id}`
        : `/api/admin/comments/${comment.id}`;
      await fetchWithToken(endpoint, { method: "DELETE" });
      setComments(current => current.filter(item => item.id !== comment.id || item.isMaterialFeedback !== comment.isMaterialFeedback));
      toast({ title: "Комментарий удалён" });
    } catch (error) {
      toast({ title: "Не удалось удалить комментарий", description: error instanceof Error ? error.message : "Попробуйте позже.", variant: "destructive" });
    }
  };

  const removeTopic = async (id: number) => {
    try {
      await fetchWithToken(`/api/forum/topics/${id}`, { method: "DELETE" });
      setTopics(current => current.filter(item => item.id !== id));
      toast({ title: "Тема форума удалена" });
    } catch (error) {
      toast({ title: "Не удалось удалить тему", description: error instanceof Error ? error.message : "Попробуйте позже.", variant: "destructive" });
    }
  };

  return (
    <div className="grid gap-8 p-6 md:p-8 lg:grid-cols-2">
      <section>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div><h2 className="text-xl font-black">Комментарии</h2><p className="mt-1 text-sm text-muted-foreground">Последние 50 комментариев</p></div>
          <Button variant="outline" size="sm" onClick={loadQueue} disabled={isLoading}>Обновить</Button>
        </div>
        {comments.length === 0 ? <p className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">Очередь комментариев пуста.</p> : (
          <div className="space-y-3">
            {comments.map(comment => (
              <article key={`${comment.isMaterialFeedback ? "material" : "post"}-${comment.id}`} className="rounded-xl border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="font-bold">{comment.displayName || comment.username || "Пользователь"}</p><p className="text-xs text-muted-foreground">{comment.postTitle || `Публикация #${comment.postId}`} · {formatDate(comment.createdAt)}</p></div>
                  <Button variant="ghost" size="icon" aria-label="Удалить комментарий" onClick={() => removeComment(comment)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
                <p className="mt-3 whitespace-pre-wrap break-words text-sm">{comment.content}</p>
              </article>
            ))}
          </div>
        )}
      </section>
      <section>
        <div className="mb-4"><h2 className="text-xl font-black">Темы форума</h2><p className="mt-1 text-sm text-muted-foreground">Удаление темы также удаляет ответы.</p></div>
        {topics.length === 0 ? <p className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">Тем форума пока нет.</p> : (
          <div className="space-y-2">
            {topics.map(topic => (
              <div key={topic.id} className="flex items-center gap-3 rounded-xl border p-4">
                <div className="min-w-0 flex-1"><p className="truncate font-bold">{topic.title}</p><p className="text-xs text-muted-foreground">{topic.category} · {topic.authorName} · {topic.replyCount || 0} ответов</p></div>
                <Button variant="ghost" size="icon" aria-label="Удалить тему" onClick={() => removeTopic(topic.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function ImageUrlsInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const { uploadFile, isUploading, progress } = useUpload({
    onError: (e) => toast({ title: "Ошибка загрузки", description: e.message, variant: "destructive" }),
  });

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      const res = await uploadFile(file);
      if (res) {
        const serveUrl = `/api/storage${res.objectPath}`;
        onChange([...value, serveUrl]);
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={e => handleFiles(e.target.files)}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => fileRef.current?.click()}
          disabled={isUploading}
          className="gap-2 text-xs uppercase font-bold tracking-wider"
        >
          <Upload className="w-4 h-4" />
          {isUploading ? `Загрузка ${progress}%` : "Загрузить фото"}
        </Button>
        {isUploading && (
          <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-primary transition-all duration-300" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((url, i) => (
            <div key={i} className="relative group">
              <img
                src={url}
                alt=""
                className="h-16 w-24 object-cover rounded-lg border border-border"
                onError={e => { (e.target as HTMLImageElement).style.opacity = "0.3"; }}
              />
              <button
                type="button"
                onClick={() => onChange(value.filter((_, j) => j !== i))}
                className="absolute -top-1.5 -right-1.5 bg-destructive text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px] font-bold opacity-0 group-hover:opacity-100 transition-opacity"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PostsTab() {
  const { data: posts, refetch } = useGetPosts({ page: 1, limit: 50 }, { query: { queryKey: ["admin_posts"] } });
  const { fetchWithToken } = useAdminFetch();
  const { toast } = useToast();
  const [showNewForm, setShowNewForm] = useState(false);
  const [newPost, setNewPost] = useState({ title: "", content: "", images: [] as string[] });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingPost, setEditingPost] = useState<{ id: number; title: string; content: string; images: string[] } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [newsView, setNewsView] = useState<"news" | "sludge" | "pending">("news");
  const allPosts = (posts?.posts ?? []) as any[];
  const newsPosts = allPosts.filter(p => p.source !== "telegram" || !["junk", "pending"].includes(p.aiDisposition));
  const sludgePosts = allPosts.filter(p => p.source === "telegram" && p.aiDisposition === "junk");
  const pendingPosts = allPosts.filter(p => p.source === "telegram" && p.aiDisposition === "pending");
  const visiblePosts = newsView === "sludge" ? sludgePosts : newsView === "pending" ? pendingPosts : newsPosts;

  const handleDelete = async (id: number) => {
    if (!confirm("Удалить новость? Действие необратимо.")) return;
    try {
      await fetchWithToken(`/api/posts/${id}`, { method: "DELETE" });
      toast({ title: "Новость удалена" });
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPost.title || !newPost.content) return;
    setIsSubmitting(true);
    try {
      await fetchWithToken('/api/posts', {
        method: "POST",
        body: JSON.stringify({ title: newPost.title, content: newPost.content, images: newPost.images, published: true })
      });
      toast({ title: "Новость опубликована" });
      setNewPost({ title: "", content: "", images: [] });
      setShowNewForm(false);
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost) return;
    setSavingEdit(true);
    try {
      await fetchWithToken(`/api/posts/${editingPost.id}`, {
        method: "PUT",
        body: JSON.stringify({ title: editingPost.title, content: editingPost.content, images: editingPost.images })
      });
      toast({ title: "Новость обновлена" });
      setEditingPost(null);
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleTelegramDisposition = async (id: number, disposition: "news" | "junk") => {
    try {
      await fetchWithToken(`/api/posts/${id}/moderation`, { method: "PUT", body: JSON.stringify({ disposition }) });
      toast({ title: disposition === "news" ? "Пост возвращён в новости" : "Пост перемещён в Шлаконакопитель" });
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="flex flex-col">
      <div className="p-4 sm:p-6 border-b bg-secondary/30 flex flex-col gap-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <div className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">FrostGuard - v1.1</div>
            <h2 className="text-xl font-bold uppercase tracking-tight">{newsView === "news" ? "Новости" : newsView === "sludge" ? "Шлаконакопитель" : "На проверку"}</h2>
          </div>
          {newsView === "news" && <Button onClick={() => setShowNewForm(!showNewForm)} className="uppercase font-bold tracking-wider text-xs rounded-full gap-1">
            {showNewForm ? "Отмена" : <><Plus className="w-4 h-4" /> Добавить новость</>}
          </Button>}
        </div>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Фильтр новостей">
          <Button type="button" size="sm" variant={newsView === "news" ? "default" : "outline"} onClick={() => setNewsView("news")}>Новости ({newsPosts.length})</Button>
          <Button type="button" size="sm" variant={newsView === "sludge" ? "default" : "outline"} onClick={() => setNewsView("sludge")}>Шлаконакопитель ({sludgePosts.length})</Button>
          <Button type="button" size="sm" variant={newsView === "pending" ? "default" : "outline"} onClick={() => setNewsView("pending")}>На проверку ({pendingPosts.length})</Button>
        </div>
      </div>

      {showNewForm && (
        <form onSubmit={handleCreatePost} className="p-6 border-b bg-card flex flex-col gap-4 animate-in slide-in-from-top-4">
          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Заголовок</label>
            <Input
              value={newPost.title}
              onChange={e => setNewPost({...newPost, title: e.target.value})}
              placeholder="Введите заголовок"
              className="text-lg font-medium"
              required
            />
          </div>
          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Текст новости</label>
            <Textarea
              value={newPost.content}
              onChange={e => setNewPost({...newPost, content: e.target.value})}
              placeholder="Содержание новости"
              rows={6}
              required
              className="resize-y"
            />
          </div>
          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Фотографии (URL, Enter или +)</label>
            <ImageUrlsInput value={newPost.images} onChange={imgs => setNewPost({...newPost, images: imgs})} />
          </div>
          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={isSubmitting} className="uppercase font-bold tracking-wider">
              {isSubmitting ? "Публикация..." : "Опубликовать"}
            </Button>
          </div>
        </form>
      )}

      {editingPost && (
        <form onSubmit={handleSaveEdit} className="p-6 border-b bg-primary/5 border-primary/20 flex flex-col gap-4 animate-in slide-in-from-top-4">
          <div className="flex items-center justify-between">
            <label className="font-bold uppercase text-xs text-primary tracking-wider">Редактирование поста #{editingPost.id}</label>
            <button type="button" onClick={() => setEditingPost(null)} className="text-muted-foreground hover:text-foreground text-sm">Закрыть</button>
          </div>
          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Заголовок</label>
            <Input value={editingPost.title} onChange={e => setEditingPost({ ...editingPost, title: e.target.value })} required />
          </div>
          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Текст</label>
            <Textarea value={editingPost.content} onChange={e => setEditingPost({ ...editingPost, content: e.target.value })} rows={8} className="resize-y font-mono text-sm" required />
          </div>
          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Фотографии</label>
            <ImageUrlsInput value={editingPost.images} onChange={imgs => setEditingPost({ ...editingPost, images: imgs })} />
          </div>
          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={savingEdit} className="uppercase font-bold tracking-wider">
              {savingEdit ? "Сохранение..." : "Сохранить изменения"}
            </Button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/50 text-muted-foreground uppercase text-[10px] font-bold tracking-widest border-b">
            <tr>
              <th className="p-4 pl-6 w-16">ID</th>
              <th className="p-4 w-16">Фото</th>
              <th className="p-4">Заголовок</th>
              <th className="p-4 w-28">Источник</th>
              <th className="p-4 w-36">Дата</th>
              <th className="p-4 pr-6 min-w-48 text-right">Действия</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {visiblePosts.map(p => (
              <tr key={p.id} className="hover:bg-muted/30 transition-colors group">
                <td className="p-4 pl-6 font-mono text-xs text-muted-foreground">{p.id}</td>
                <td className="p-4">
                  {p.images && p.images.length > 0 ? (
                    <img src={p.images[0]} alt="" className="h-9 w-14 object-cover rounded border border-border" onError={e => { (e.target as HTMLImageElement).style.opacity = "0.3"; }} />
                  ) : (
                    <div className="h-9 w-14 rounded border border-dashed border-border flex items-center justify-center">
                      <span className="text-[9px] text-muted-foreground uppercase tracking-wide">нет</span>
                    </div>
                  )}
                </td>
                <td className="p-4 max-w-lg pr-4">
                  <div className="font-semibold">{p.title}</div>
                  {p.source === "telegram" && p.aiReason && <div className="mt-1 text-[11px] text-muted-foreground">Локальный фильтр: {p.aiDisposition === "news" ? "новость" : p.aiDisposition === "junk" ? "шум" : "не классифицировано, пост опубликован автоматически"} · {p.aiReason}</div>}
                </td>
                <td className="p-4">
                  <span className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider ${p.source === 'telegram' ? 'bg-[#0088cc]/10 text-[#0088cc]' : 'bg-primary/10 text-primary'}`}>
                    {p.source}
                  </span>
                </td>
                <td className="p-4 text-xs text-muted-foreground">{formatDate(p.createdAt)}</td>
                <td className="p-4 pr-6 text-right">
                  <div className="flex flex-wrap items-center justify-end gap-1">
                    {p.source === "telegram" && newsView === "pending" && <>
                      <Button type="button" size="sm" variant="outline" onClick={() => handleTelegramDisposition(p.id, "news")}>В новости</Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => handleTelegramDisposition(p.id, "junk")}>В Шлаконакопитель</Button>
                    </>}
                    {p.source === "telegram" && newsView === "sludge" && <Button type="button" size="sm" variant="outline" onClick={() => handleTelegramDisposition(p.id, "news")}>Вернуть в новости</Button>}
                    {p.source === "telegram" && newsView === "news" && <Button type="button" size="sm" variant="ghost" onClick={() => handleTelegramDisposition(p.id, "junk")} title="Переместить в Шлаконакопитель">В Шлаконакопитель</Button>}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setEditingPost(editingPost?.id === p.id ? null : { id: p.id, title: p.title, content: p.content, images: p.images ?? [] })}
                      className="h-8 w-8 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-full"
                      title="Редактировать"
                    >
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(p.id)}
                      className="h-8 w-8 text-destructive/70 hover:text-destructive hover:bg-destructive/10 rounded-full"
                      title="Удалить"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {visiblePosts.length === 0 && (
              <tr>
                <td colSpan={6} className="p-10 text-center text-muted-foreground">{newsView === "sludge" ? "Шлаконакопитель пока пуст" : newsView === "pending" ? "Нет постов, ожидающих проверки" : "Нет постов"}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BannersTab() {
  const { data: banners, refetch } = useGetBanners({ query: { queryKey: ["admin_banners"] } });
  const { fetchWithToken } = useAdminFetch();
  const { toast } = useToast();

  const emptyForm = { mode: "advertisement" as "advertisement" | "image", title: "", text: "", imageUrl: "", link: "", isEnabled: true, sortOrder: 0 };
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [editingBanner, setEditingBanner] = useState<null | { id: number } & typeof emptyForm>(null);
  const [saving, setSaving] = useState(false);

  const { uploadFile, isUploading, progress } = useUpload({
    onError: (e) => toast({ title: "Ошибка загрузки", description: e.message, variant: "destructive" }),
  });

  const handleUploadCreate = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const res = await uploadFile(files[0]);
    if (res) setForm(prev => ({ ...prev, imageUrl: `/api/storage${res.objectPath}` }));
  };

  const handleUploadEdit = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const res = await uploadFile(files[0]);
    if (res) setEditingBanner(prev => prev ? { ...prev, imageUrl: `/api/storage${res.objectPath}` } : prev);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.mode === "advertisement" && !form.title.trim()) return;
    if (form.mode === "image" && !form.imageUrl) {
      toast({ title: "Загрузите изображение", description: "Для баннера без текста нужно добавить изображение." });
      return;
    }
    setSubmitting(true);
    try {
      await fetchWithToken("/api/banners", { method: "POST", body: JSON.stringify({ title: form.mode === "advertisement" ? form.title.trim() : "", text: form.mode === "advertisement" ? form.text || undefined : undefined, imageUrl: form.imageUrl || undefined, link: form.link || undefined, isEnabled: form.isEnabled, sortOrder: form.sortOrder }) });
      toast({ title: "Баннер добавлен" });
      setForm(emptyForm);
      setShowForm(false);
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    } finally { setSubmitting(false); }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBanner) return;
    if (editingBanner.mode === "advertisement" && !editingBanner.title.trim()) return;
    if (editingBanner.mode === "image" && !editingBanner.imageUrl) {
      toast({ title: "Загрузите изображение", description: "Для баннера без текста нужно добавить изображение." });
      return;
    }
    setSaving(true);
    try {
      await fetchWithToken(`/api/banners/${editingBanner.id}`, { method: "PUT", body: JSON.stringify({ title: editingBanner.mode === "advertisement" ? editingBanner.title.trim() : "", text: editingBanner.mode === "advertisement" ? editingBanner.text || undefined : undefined, imageUrl: editingBanner.imageUrl || undefined, link: editingBanner.link || undefined, isEnabled: editingBanner.isEnabled, sortOrder: editingBanner.sortOrder }) });
      toast({ title: "Баннер обновлён" });
      setEditingBanner(null);
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Удалить баннер?")) return;
    try {
      await fetchWithToken(`/api/banners/${id}`, { method: "DELETE" });
      toast({ title: "Баннер удалён" });
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    }
  };

  const toggleEnabled = async (id: number, isEnabled: boolean) => {
    try {
      await fetchWithToken(`/api/banners/${id}`, { method: "PUT", body: JSON.stringify({ isEnabled }) });
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="flex flex-col">
      <div className="p-6 border-b flex justify-between items-center bg-secondary/30">
        <div>
          <h2 className="text-xl font-bold uppercase tracking-tight">Рекламные баннеры</h2>
          <p className="text-xs text-muted-foreground mt-1">Баннеры отображаются на главной странице и ротируются каждые 10 секунд</p>
        </div>
        <Button onClick={() => { setShowForm(!showForm); setEditingBanner(null); }} className="uppercase font-bold tracking-wider text-xs rounded-full gap-1">
          {showForm ? "Отмена" : <><Plus className="w-4 h-4" /> Добавить баннер</>}
        </Button>
      </div>

      {showForm && (
        <div className="p-6 border-b bg-card animate-in slide-in-from-top-4">
          <h3 className="font-bold uppercase text-xs text-primary tracking-wider mb-4">Новый баннер</h3>
          <BannerForm f={form} set={setForm} onSubmit={handleCreate} loading={submitting} btnLabel="Добавить" onUpload={handleUploadCreate} isUploading={isUploading} progress={progress} />
        </div>
      )}

      {editingBanner && (
        <div className="p-6 border-b bg-primary/5 border-primary/20 animate-in slide-in-from-top-4">
          <div className="flex items-center justify-between mb-4">
            <label className="font-bold uppercase text-xs text-primary tracking-wider">Редактирование баннера #{editingBanner.id}</label>
            <button type="button" onClick={() => setEditingBanner(null)} className="text-muted-foreground hover:text-foreground text-sm">Закрыть</button>
          </div>
          <BannerForm
            f={{ mode: editingBanner.mode, title: editingBanner.title, text: editingBanner.text, imageUrl: editingBanner.imageUrl, link: editingBanner.link, isEnabled: editingBanner.isEnabled, sortOrder: editingBanner.sortOrder }}
            set={(v) => setEditingBanner({ ...editingBanner, ...v })}
            onSubmit={handleSaveEdit}
            loading={saving}
            btnLabel="Сохранить"
            onUpload={handleUploadEdit}
            isUploading={isUploading}
            progress={progress}
          />
        </div>
      )}

      <div className="p-6">
        {!banners || banners.length === 0 ? (
          <div className="text-center py-16 border border-dashed rounded-xl text-muted-foreground">
            <Image className="w-8 h-8 mx-auto mb-3 opacity-30" />
            <p className="text-sm font-semibold uppercase tracking-wider">Нет баннеров</p>
            <p className="text-xs mt-1">Добавьте первый рекламный баннер</p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {banners.map(b => (
              <div key={b.id} className={`flex gap-4 items-center rounded-xl border p-4 transition-all ${b.isEnabled ? 'bg-card' : 'bg-muted/30 opacity-60'}`}>
                <div className="w-28 h-16 rounded-lg overflow-hidden shrink-0 bg-muted flex items-center justify-center border">
                  {b.imageUrl ? <img src={b.imageUrl} alt={b.title} className="w-full h-full object-cover" onError={e => { (e.target as HTMLImageElement).style.opacity = "0.3"; }} /> : <Image className="w-5 h-5 text-muted-foreground/40" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm truncate">{b.title?.trim() || "Баннер без надписи"}</p>
                  {b.text && <p className="text-xs text-muted-foreground truncate">{b.text}</p>}
                  {b.link && <p className="text-xs text-primary truncate">{b.link}</p>}
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${b.isEnabled ? 'bg-green-500/10 text-green-600' : 'bg-muted text-muted-foreground'}`}>{b.isEnabled ? 'Активен' : 'Отключён'}</span>
                    <span className="text-[10px] text-muted-foreground">Порядок: {b.sortOrder}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button variant="ghost" size="icon" onClick={() => toggleEnabled(b.id, !b.isEnabled)} className="h-8 w-8 text-muted-foreground hover:text-foreground rounded-full" title={b.isEnabled ? "Отключить" : "Включить"}>
                    <span className="text-base">{b.isEnabled ? "⏸" : "▶"}</span>
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => setEditingBanner({ id: b.id, mode: b.title?.trim() ? "advertisement" : "image", title: b.title ?? "", text: b.text ?? "", imageUrl: b.imageUrl ?? "", link: b.link ?? "", isEnabled: b.isEnabled ?? true, sortOrder: b.sortOrder ?? 0 })} className="h-8 w-8 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-full">
                    <Edit2 className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(b.id)} className="h-8 w-8 text-destructive/50 hover:text-destructive hover:bg-destructive/10 rounded-full">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// BannerForm — must be defined OUTSIDE BannersTab to avoid remount on every keystroke
type BannerFormData = { mode: "advertisement" | "image"; title: string; text: string; imageUrl: string; link: string; isEnabled: boolean; sortOrder: number };
function BannerForm({ f, set, onSubmit, loading, btnLabel, onUpload, isUploading, progress }: {
  f: BannerFormData;
  set: (v: BannerFormData) => void;
  onSubmit: (e: React.FormEvent) => void;
  loading: boolean;
  btnLabel: string;
  onUpload: (files: FileList | null) => void;
  isUploading: boolean;
  progress: number;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const isImageOnly = f.mode === "image";
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="font-bold uppercase text-xs text-muted-foreground tracking-wider mb-2">Тип размещения</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${!isImageOnly ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"}`}>
            <input type="radio" name="banner-display-mode" checked={!isImageOnly} onChange={() => set({ ...f, mode: "advertisement" })} className="mt-1 accent-primary" />
            <span><span className="block text-sm font-semibold">Рекламный материал</span><span className="mt-1 block text-xs text-muted-foreground">Показывает метку «Реклама» и текст объявления.</span></span>
          </label>
          <label className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${isImageOnly ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"}`}>
            <input type="radio" name="banner-display-mode" checked={isImageOnly} onChange={() => set({ ...f, mode: "image", title: "", text: "" })} className="mt-1 accent-primary" />
            <span><span className="block text-sm font-semibold">Обычный баннер</span><span className="mt-1 block text-xs text-muted-foreground">Только изображение — без метки, заголовка и описания.</span></span>
          </label>
        </div>
      </fieldset>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {!isImageOnly && <div className="flex flex-col gap-2">
          <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Заголовок объявления *</label>
          <Input placeholder="Заголовок рекламного материала" value={f.title} onChange={e => set({ ...f, title: e.target.value })} required />
        </div>}
        <div className="flex flex-col gap-2">
          <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Ссылка (необязательно)</label>
          <Input placeholder="https://..." value={f.link} onChange={e => set({ ...f, link: e.target.value })} />
        </div>
        {!isImageOnly && <div className="flex flex-col gap-2 md:col-span-2">
          <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Текст объявления (необязательно)</label>
          <Input placeholder="Краткое описание" value={f.text} onChange={e => set({ ...f, text: e.target.value })} />
        </div>}
        <div className="flex flex-col gap-2 md:col-span-2">
          <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">{isImageOnly ? "Изображение *" : "Фоновое изображение (необязательно)"}</label>
          {f.imageUrl ? (
            <div className="flex items-start gap-3">
              <img src={f.imageUrl} alt="preview" className="h-24 w-auto rounded-lg object-cover border border-border max-w-xs" onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
              <div className="flex flex-col gap-1.5">
                <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={isUploading} className="text-xs uppercase tracking-wider font-bold gap-1">
                  <Upload className="w-3.5 h-3.5" /> {isUploading ? `${progress}%` : "Заменить"}
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => set({ ...f, imageUrl: "" })} className="text-xs uppercase tracking-wider font-bold gap-1 text-destructive hover:text-destructive">
                  <Trash2 className="w-3.5 h-3.5" /> Удалить
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={isUploading} className="w-fit text-xs uppercase tracking-wider font-bold gap-1">
              <Upload className="w-3.5 h-3.5" /> {isUploading ? `${progress}%` : "Загрузить изображение"}
            </Button>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => onUpload(e.target.files)} />
          {isImageOnly && <p className="text-xs text-muted-foreground">Для обычного баннера изображение обязательно; ссылка — по желанию.</p>}
        </div>
        <div className="flex flex-col gap-2">
          <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Порядок сортировки</label>
          <Input type="number" value={f.sortOrder} onChange={e => set({ ...f, sortOrder: Number(e.target.value) })} />
        </div>
        <div className="flex items-center gap-3 pt-4">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input type="checkbox" checked={f.isEnabled} onChange={e => set({ ...f, isEnabled: e.target.checked })} className="w-4 h-4 accent-primary" />
            <span className="text-xs font-bold uppercase tracking-wider">Активен</span>
          </label>
        </div>
      </div>
      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={loading || isUploading || (isImageOnly && !f.imageUrl) || (!isImageOnly && !f.title.trim())} className="uppercase font-bold tracking-wider text-xs rounded-full">
          {loading ? "Сохранение..." : btnLabel}
        </Button>
      </div>
    </form>
  );
}

const DAYS = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const SCHEDULE_PROGRAM_TYPES = [
  "Шоу",
  "Интерактивное шоу",
  "Развлекательная программа",
  "Телеигра",
  "Кино",
  "Анимационный фильм",
  "Мультфильм",
  "Сериал",
  "Анимационный сериал",
  "Мультсериал",
  "Новости",
  "Информационная программа",
  "Научпоп",
  "Документальный фильм",
  "Документальный сериал",
  "Концерт",
  "Спорт",
  "Детская программа",
  "Другое",
];
const DAY_ABBREVIATIONS = ["ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ", "ВС"];
const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

function scheduleSiteToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Vladivostok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => Number(parts.find(part => part.type === type)?.value);
  return new Date(get("year"), get("month") - 1, get("day"), 12);
}
function scheduleISO(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function scheduleDateFromISO(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}
function scheduleWeekday(date: Date) { return (date.getDay() + 6) % 7; }
function scheduleDateText(date: Date) { return `${DAYS[scheduleWeekday(date)]}, ${date.getDate()} ${MONTHS_GEN[date.getMonth()]}`; }

interface ScheduleFormData {
  dayOfWeek: number; timeSlot: string; title: string; genre: string; programType: string;
  date: string; scheduleDate: string; programId: string; imageUrl: string; isPremiere: boolean; isLiveShow: boolean;
}
type AdminScheduleItem = {
  id: number; dayOfWeek: number; timeSlot: string; title: string; genre?: string | null; programType?: string | null;
  description?: string | null; date?: string | null; scheduleDate?: string | null; programId?: number | null;
  imageUrl?: string | null; isPremiere?: boolean; isLiveShow?: boolean;
};
type ScheduleTimeEstimate = { time: string; dayOffset: number };

function estimateScheduleEnd(time: string, durationMinutes?: number | null): ScheduleTimeEstimate | null {
  if (!durationMinutes || durationMinutes < 1 || !/^\d{2}:\d{2}$/.test(time)) return null;
  const [hours, minutes] = time.split(":").map(Number);
  if (hours > 23 || minutes > 59) return null;
  const total = hours * 60 + minutes + durationMinutes;
  const normalized = ((total % 1440) + 1440) % 1440;
  return { time: `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`, dayOffset: Math.floor(total / 1440) };
}
function formatScheduleEstimate(value: ScheduleTimeEstimate) {
  return `${value.time}${value.dayOffset ? ` (+${value.dayOffset} д.)` : ""}`;
}
function shiftScheduleISO(value: string, offset: number) {
  if (!value || !offset) return value;
  const date = scheduleDateFromISO(value);
  date.setDate(date.getDate() + offset);
  return scheduleISO(date);
}
function applyScheduleEstimate(form: ScheduleFormData, estimate: ScheduleTimeEstimate): ScheduleFormData {
  const scheduleDate = form.scheduleDate ? shiftScheduleISO(form.scheduleDate, estimate.dayOffset) : "";
  return {
    ...form,
    timeSlot: estimate.time,
    scheduleDate,
    dayOfWeek: scheduleDate ? scheduleWeekday(scheduleDateFromISO(scheduleDate)) : (form.dayOfWeek + estimate.dayOffset) % 7,
  };
}

function ScheduleFormFields({ f, set, fileRef, isUploading, progress, onUpload, estimatedEnd, durationMinutes, suggestedStart }: {
  f: ScheduleFormData; set: (v: ScheduleFormData) => void;
  fileRef: React.RefObject<HTMLInputElement | null>; isUploading: boolean; progress: number;
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  estimatedEnd: ScheduleTimeEstimate | null; durationMinutes?: number | null; suggestedStart?: ScheduleTimeEstimate | null;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="flex flex-col gap-2">
        <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Конкретная дата эфира</label>
        <Input type="date" value={f.scheduleDate} onChange={(e) => set({ ...f, scheduleDate: e.target.value, dayOfWeek: e.target.value ? scheduleWeekday(scheduleDateFromISO(e.target.value)) : f.dayOfWeek })} />
        <p className="text-[11px] text-muted-foreground">Запись появится только в выбранный день. Очистите дату, чтобы создать недельный шаблон.</p>
      </div>
      {!f.scheduleDate && <div className="flex flex-col gap-2">
        <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">День недели для шаблона</label>
        <select value={f.dayOfWeek} onChange={(e) => set({ ...f, dayOfWeek: Number(e.target.value) })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
          {DAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}
        </select>
      </div>}
      <div className="flex flex-col gap-2">
        <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Время начала · 24 часа</label>
        <Input type="text" inputMode="numeric" autoComplete="off" maxLength={5} pattern="([01][0-9]|2[0-3]):[0-5][0-9]" placeholder="ЧЧ:ММ" value={f.timeSlot} onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
          const timeSlot = digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
          set({ ...f, timeSlot });
        }} required />
        <p className="text-[11px] text-muted-foreground">Введите время от 00:00 до 23:59.</p>
        {suggestedStart && <p className="text-[11px] text-primary">Подставлено окончание предыдущей передачи: {formatScheduleEstimate(suggestedStart)}. Время можно изменить.</p>}
        {f.programId ? durationMinutes ? estimatedEnd ? <p className="text-[11px] text-muted-foreground">Расчётное окончание по хронометражу: <strong>{formatScheduleEstimate(estimatedEnd)}</strong>. Измените начало вручную, если нужно сдвинуть сетку.</p> : <p className="text-[11px] text-muted-foreground">Укажите время начала, чтобы рассчитать окончание по хронометражу.</p> : <p className="text-[11px] text-muted-foreground">В карточке не указан хронометраж — окончание не рассчитывается.</p> : <p className="text-[11px] text-muted-foreground">Без карточки из архива время окончания указывается вручную.</p>}
      </div>
      <div className="flex flex-col gap-2">
        <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Название программы</label>
        <Input placeholder="Например: Утренние новости" value={f.title} onChange={(e) => set({ ...f, title: e.target.value })} required />
      </div>
      <div className="flex flex-col gap-2">
        <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Тип передачи (необязательно)</label>
        <select value={f.programType} onChange={(e) => set({ ...f, programType: e.target.value })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
          <option value="">Не выбран</option>
          {f.programType && !SCHEDULE_PROGRAM_TYPES.includes(f.programType) && <option value={f.programType}>Сохранённое значение: {f.programType}</option>}
          {SCHEDULE_PROGRAM_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
        <p className="text-[11px] text-muted-foreground">Тип отображается в расписании и не меняет жанр в карточке программы.</p>
      </div>
      <div className="flex flex-col gap-2">
        <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Подпись выпуска (необязательно)</label>
        <Input placeholder="Например: Новый выпуск" value={f.date} onChange={(e) => set({ ...f, date: e.target.value })} />
      </div>
      <div className="flex flex-col gap-2 md:col-span-2">
        <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Картинка программы (необязательно)</label>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onUpload} />
        {f.imageUrl ? (
          <div className="flex items-center gap-3">
            <img src={f.imageUrl} alt="" className="w-20 h-14 object-cover rounded border" />
            <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>Заменить</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => { set({ ...f, imageUrl: "" }); if (fileRef.current) fileRef.current.value = ""; }}>Удалить</Button>
          </div>
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} className="self-start gap-1">
            <Upload className="w-4 h-4" /> Загрузить изображение
          </Button>
        )}
        {isUploading && <div className="w-full bg-muted rounded-full h-2 overflow-hidden"><div className="bg-primary h-2 transition-all" style={{ width: `${progress}%` }} /></div>}
      </div>
      <div className="flex items-center gap-6 pt-2 md:col-span-2">
        <label className="flex items-center gap-2 cursor-pointer select-none"><input type="checkbox" checked={f.isPremiere} onChange={e => set({ ...f, isPremiere: e.target.checked })} className="w-4 h-4 accent-amber-500" /><Star className="w-3.5 h-3.5 text-amber-500" /><span className="text-xs font-bold uppercase tracking-wider">Премьера</span></label>
        <label className="flex items-center gap-2 cursor-pointer select-none"><input type="checkbox" checked={f.isLiveShow} onChange={e => set({ ...f, isLiveShow: e.target.checked })} className="w-4 h-4 accent-red-500" /><Radio className="w-3.5 h-3.5 text-red-500" /><span className="text-xs font-bold uppercase tracking-wider">Прямой эфир</span></label>
      </div>
    </div>
  );
}

function ScheduleProgramPicker({ items, value, onChange }: { items: ProgramArchiveItem[]; value: string; onChange: (item: ProgramArchiveItem | null) => void }) {
  return <div className="flex flex-col gap-2 md:col-span-2"><label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Выбрать карточку из архива (необязательно)</label><select value={value} onChange={event => onChange(items.find(item => String(item.id) === event.target.value) ?? null)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="">Без карточки из архива</option>{items.map(item => <option key={item.id} value={item.id}>{item.title}{item.ageRating ? ` · ${item.ageRating}` : ""}{item.durationMinutes ? ` · ${item.durationMinutes} мин` : ""}</option>)}</select><p className="text-[11px] text-muted-foreground">Подставим название, жанр и постер карточки. Тип передачи для сетки задаётся отдельно; хронометраж поможет рассчитать окончание.</p></div>;
}

function ScheduleTab() {
  const { data: rawItems, refetch } = useGetSchedule({ query: { queryKey: ["admin_schedule"] } });
  const items = (rawItems ?? []) as AdminScheduleItem[];
  const { fetchWithToken } = useAdminFetch();
  const { toast } = useToast();
  const today = scheduleSiteToday();
  const [selectedDate, setSelectedDate] = useState(() => scheduleISO(today));
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ScheduleFormData>(() => ({ dayOfWeek: scheduleWeekday(today), timeSlot: "", title: "", genre: "", programType: "", date: "", scheduleDate: scheduleISO(today), programId: "", imageUrl: "", isPremiere: false, isLiveShow: false }));
  const [submitting, setSubmitting] = useState(false);
  const [editingItem, setEditingItem] = useState<null | ({ id: number } & ScheduleFormData)>(null);
  const [saving, setSaving] = useState(false);
  const [archivePrograms, setArchivePrograms] = useState<ProgramArchiveItem[]>([]);
  const createFileRef = useRef<HTMLInputElement>(null);
  const editFileRef = useRef<HTMLInputElement>(null);
  const { uploadFile: createUpload, isUploading: createUploading, progress: createProgress } = useUpload();
  const { uploadFile: editUpload, isUploading: editUploading, progress: editProgress } = useUpload();
  useEffect(() => { fetchWithToken<ProgramArchiveItem[]>("/api/programs/admin").then(setArchivePrograms).catch(() => setArchivePrograms([])); }, [fetchWithToken]);
  const dateStart = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  const dates = Array.from({ length: 14 }, (_, i) => { const d = new Date(dateStart); d.setDate(d.getDate() + i); return { date: d, iso: scheduleISO(d) }; });
  const selected = scheduleDateFromISO(selectedDate);
  const weekday = scheduleWeekday(selected);
  const exactItems = items.filter(item => item.scheduleDate === selectedDate);
  const recurringItems = items.filter(item => !item.scheduleDate && item.dayOfWeek === weekday);
  const exactTimes = new Set(exactItems.map(item => item.timeSlot));
  const dayItems = [...recurringItems.filter(item => !exactTimes.has(item.timeSlot)), ...exactItems].sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));
  const rowsForForm = (value: ScheduleFormData) => {
    const targetWeekday = value.scheduleDate ? scheduleWeekday(scheduleDateFromISO(value.scheduleDate)) : value.dayOfWeek;
    const weekly = items.filter(item => !item.scheduleDate && item.dayOfWeek === targetWeekday);
    if (!value.scheduleDate) return weekly.sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));
    const dated = items.filter(item => item.scheduleDate === value.scheduleDate);
    const datedTimes = new Set(dated.map(item => item.timeSlot));
    return [...weekly.filter(item => !datedTimes.has(item.timeSlot)), ...dated].sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));
  };
  const suggestedStartFor = (value: ScheduleFormData, excludeId?: number) => {
    const scheduledRows = rowsForForm(value).filter(item => item.id !== excludeId);
    const last = scheduledRows[scheduledRows.length - 1];
    if (!last?.programId) return null;
    const duration = archivePrograms.find(program => program.id === last.programId)?.durationMinutes;
    return estimateScheduleEnd(last.timeSlot, duration);
  };

  const onSelectedDate = (iso: string) => {
    setSelectedDate(iso);
    if (showForm && !editingItem) setForm(prev => ({ ...prev, scheduleDate: iso, dayOfWeek: scheduleWeekday(scheduleDateFromISO(iso)) }));
  };
  const uploadImage = async (e: React.ChangeEvent<HTMLInputElement>, isEdit: boolean) => {
    const file = e.target.files?.[0]; if (!file) return;
    try {
      const result = await (isEdit ? editUpload(file) : createUpload(file));
      if (!result) throw new Error("Загрузка не удалась");
      const imageUrl = `/api/storage${result.objectPath}`;
      if (isEdit) setEditingItem(prev => prev ? { ...prev, imageUrl } : prev);
      else setForm(prev => ({ ...prev, imageUrl }));
      toast({ title: "Изображение загружено" });
    } catch (error: any) { toast({ title: "Ошибка загрузки", description: error.message, variant: "destructive" }); }
  };
  const createItem = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.timeSlot || !form.title.trim()) return;
    setSubmitting(true);
    const scheduleDate = form.scheduleDate || null;
    const dayOfWeek = scheduleDate ? scheduleWeekday(scheduleDateFromISO(scheduleDate)) : form.dayOfWeek;
    try {
      await fetchWithToken("/api/schedule", { method: "POST", body: JSON.stringify({ ...form, dayOfWeek, scheduleDate, programId: form.programId ? Number(form.programId) : null, genre: form.genre || null, programType: form.programType || null, date: form.date || null, imageUrl: form.imageUrl || null }) });
      toast({ title: "Программа добавлена" });
      setForm({ dayOfWeek, timeSlot: "", title: "", genre: "", programType: "", date: "", scheduleDate: scheduleDate ?? "", programId: "", imageUrl: "", isPremiere: false, isLiveShow: false });
      refetch();
    } catch (error: any) { toast({ title: "Ошибка", description: error.message, variant: "destructive" }); }
    finally { setSubmitting(false); }
  };
  const saveItem = async (event: React.FormEvent) => {
    event.preventDefault(); if (!editingItem) return;
    setSaving(true);
    const scheduleDate = editingItem.scheduleDate || null;
    const dayOfWeek = scheduleDate ? scheduleWeekday(scheduleDateFromISO(scheduleDate)) : editingItem.dayOfWeek;
    try {
      await fetchWithToken(`/api/schedule/${editingItem.id}`, { method: "PUT", body: JSON.stringify({ ...editingItem, dayOfWeek, scheduleDate, programId: editingItem.programId ? Number(editingItem.programId) : null, genre: editingItem.genre || null, programType: editingItem.programType || null, date: editingItem.date || null, imageUrl: editingItem.imageUrl || null }) });
      toast({ title: "Программа обновлена" }); setEditingItem(null); refetch();
    } catch (error: any) { toast({ title: "Ошибка", description: error.message, variant: "destructive" }); }
    finally { setSaving(false); }
  };
  const deleteItem = async (id: number) => {
    if (!confirm("Удалить программу?")) return;
    try { await fetchWithToken(`/api/schedule/${id}`, { method: "DELETE" }); toast({ title: "Программа удалена" }); refetch(); }
    catch (error: any) { toast({ title: "Ошибка", description: error.message, variant: "destructive" }); }
  };
  const edit = (item: AdminScheduleItem) => setEditingItem({ id: item.id, dayOfWeek: item.dayOfWeek, timeSlot: item.timeSlot, title: item.title, genre: item.genre ?? "", programType: item.programType ?? "", date: item.date ?? "", scheduleDate: item.scheduleDate ?? "", programId: item.programId ? String(item.programId) : "", imageUrl: item.imageUrl ?? "", isPremiere: !!item.isPremiere, isLiveShow: !!item.isLiveShow });
  const dateForm = (value: ScheduleFormData | (ScheduleFormData & { id: number }), set: (next: ScheduleFormData) => void, fileRef: React.RefObject<HTMLInputElement | null>, isEdit: boolean) => {
    const selectedProgram = archivePrograms.find(program => String(program.id) === value.programId);
    const estimatedEnd = estimateScheduleEnd(value.timeSlot, selectedProgram?.durationMinutes);
    const suggestedStart = isEdit || !selectedProgram?.durationMinutes ? null : suggestedStartFor(value);
    return <ScheduleFormFields f={value} set={set} fileRef={fileRef} isUploading={isEdit ? editUploading : createUploading} progress={isEdit ? editProgress : createProgress} onUpload={e => void uploadImage(e, isEdit)} estimatedEnd={estimatedEnd} durationMinutes={selectedProgram?.durationMinutes} suggestedStart={suggestedStart} />;
  };

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-secondary/30 p-5 sm:p-6">
        <div><h2 className="text-xl font-bold uppercase tracking-tight">Программа передач</h2><p className="mt-1 text-xs text-muted-foreground">Планирование по датам · окно на 14 дней · недельные шаблоны сохранены</p></div>
        <Button onClick={() => { const opening = !showForm; setShowForm(opening); setEditingItem(null); if (opening) setForm({ dayOfWeek: weekday, timeSlot: "", title: "", genre: "", programType: "", date: "", scheduleDate: selectedDate, programId: "", imageUrl: "", isPremiere: false, isLiveShow: false }); }} className="gap-1 rounded-full text-xs font-bold uppercase tracking-wider">
          {showForm ? "Отмена" : <><Plus className="h-4 w-4" /> Добавить в этот день</>}
        </Button>
      </div>

      <div className="border-b bg-card px-4 py-4 sm:px-6">
        <div className="mb-3 flex items-center justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted-foreground">Выберите дату</p><p className="mt-1 text-sm font-bold">{scheduleDateText(selected)}</p></div><span className="rounded-full bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">{exactItems.length} по дате · {recurringItems.length} из шаблона</span></div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {dates.map(({ date, iso }) => <button key={iso} type="button" onClick={() => onSelectedDate(iso)} className={`flex min-w-[66px] shrink-0 flex-col items-center rounded-xl border px-2 py-2 transition ${iso === selectedDate ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border bg-background hover:border-primary/40"}`}>
            <span className={`text-[9px] font-bold uppercase ${iso === selectedDate ? "text-primary-foreground/75" : "text-muted-foreground"}`}>{DAY_ABBREVIATIONS[scheduleWeekday(date)]}</span><span className="mt-1 text-lg font-black leading-none">{date.getDate()}</span><span className={`mt-1 text-[9px] ${iso === selectedDate ? "text-primary-foreground/75" : "text-muted-foreground"}`}>{date.toLocaleDateString("ru-RU", { month: "short" }).replace(".", "")}</span>
          </button>)}
        </div>
      </div>

      {showForm && <form onSubmit={createItem} className="flex animate-in slide-in-from-top-4 flex-col gap-4 border-b bg-card p-5 sm:p-6">
        <div><h3 className="font-bold">Новая передача</h3><p className="text-xs text-muted-foreground">{form.scheduleDate ? `Будет добавлена на ${scheduleDateText(scheduleDateFromISO(form.scheduleDate))}.` : `Будет добавлена в недельный шаблон: ${DAYS[form.dayOfWeek]}.`}</p></div>
        <ScheduleProgramPicker items={archivePrograms} value={form.programId} onChange={program => setForm(prev => {
          const next = { ...prev, programId: program ? String(program.id) : "", title: program?.title ?? prev.title, genre: program?.genre ?? prev.genre, imageUrl: program?.posterUrl ?? prev.imageUrl };
          if (!prev.timeSlot && program?.durationMinutes) {
            const suggestion = suggestedStartFor(next);
            if (suggestion) return applyScheduleEstimate(next, suggestion);
          }
          return next;
        })} />
        {dateForm(form, setForm, createFileRef, false)}
        <div className="flex justify-end"><Button type="submit" disabled={submitting || createUploading || !form.title.trim()} className="font-bold">{submitting ? "Сохранение…" : "Добавить в сетку"}</Button></div>
      </form>}

      {editingItem && <form onSubmit={saveItem} className="flex animate-in slide-in-from-top-4 flex-col gap-4 border-b border-primary/20 bg-primary/5 p-5 sm:p-6">
        <div className="flex items-center justify-between"><div><h3 className="font-bold">Редактирование программы #{editingItem.id}</h3><p className="text-xs text-muted-foreground">{editingItem.scheduleDate ? "Запись на конкретную дату" : "Недельный шаблон"}</p></div><button type="button" onClick={() => setEditingItem(null)} className="text-sm text-muted-foreground hover:text-foreground">Закрыть</button></div>
        <ScheduleProgramPicker items={archivePrograms} value={editingItem.programId} onChange={program => setEditingItem(prev => prev ? { ...prev, programId: program ? String(program.id) : "", title: program?.title ?? prev.title, genre: program?.genre ?? prev.genre, imageUrl: program?.posterUrl ?? prev.imageUrl } : prev)} />
        {dateForm(editingItem, next => setEditingItem(prev => prev ? { ...prev, ...next } : prev), editFileRef, true)}
        <div className="flex justify-end"><Button type="submit" disabled={saving || editUploading} className="font-bold">{saving ? "Сохранение…" : "Сохранить"}</Button></div>
      </form>}

      <div className="p-4 sm:p-6">
        {dayItems.length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center"><Calendar className="mx-auto h-7 w-7 text-muted-foreground/60" /><p className="mt-3 font-semibold">На этот день сетка пустая</p><p className="mt-1 text-xs text-muted-foreground">Добавьте передачу или заполните недельный шаблон.</p></div> : <div className="overflow-hidden rounded-xl border border-border bg-background">
          {dayItems.map((item, index) => {
            const linkedProgram = archivePrograms.find(program => program.id === item.programId);
            const estimatedEnd = estimateScheduleEnd(item.timeSlot, linkedProgram?.durationMinutes);
            return <div key={`${item.id}-${item.scheduleDate ?? "weekly"}`} className={`group flex items-center gap-3 px-3 py-3 transition hover:bg-muted/30 sm:px-4 ${index ? "border-t" : ""}`}>
              <div className="w-[58px] shrink-0"><span className="block text-sm font-black tabular-nums text-primary">{item.timeSlot}</span>{estimatedEnd && <span className="block text-[9px] font-medium tabular-nums text-muted-foreground">до {formatScheduleEstimate(estimatedEnd)}</span>}</div>
              {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-12 w-[76px] shrink-0 rounded-lg border object-cover" /> : <div className="grid h-12 w-[76px] shrink-0 place-items-center rounded-lg bg-secondary text-[9px] font-bold tracking-widest text-muted-foreground">FTCTV</div>}
              <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-1.5"><p className="truncate text-sm font-bold">{item.title}</p>{item.scheduleDate ? <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[9px] font-bold text-primary">НА ДАТУ</span> : <span className="rounded-full bg-muted px-2 py-0.5 text-[9px] font-bold text-muted-foreground">ШАБЛОН</span>}{item.isPremiere && <Star className="h-3 w-3 fill-amber-500 text-amber-500" />}{item.isLiveShow && <Radio className="h-3 w-3 text-red-500" />}</div><p className="truncate text-xs text-muted-foreground">{item.programType || item.genre || item.date || ""}</p></div>
              <div className="flex shrink-0 items-center gap-1">
                <Button type="button" variant="ghost" size="icon" aria-label={`Редактировать: ${item.title}`} title="Редактировать передачу" onClick={() => edit(item)} className="h-9 w-9 text-primary hover:bg-primary/10"><Edit2 className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="icon" aria-label={`Удалить: ${item.title}`} title="Удалить передачу" onClick={() => deleteItem(item.id)} className="h-9 w-9 text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>;
          })}
        </div>}
      </div>
    </div>
  );
}

type ProgramArchiveItem = {
  id: number; title: string; posterUrl?: string | null; ageRating?: string | null;
  genre?: string | null; creators?: string | null; cast?: string | null; description?: string | null;
  country?: string | null; releaseYear?: number | null; durationMinutes?: number | null;
  trailerUrl?: string | null; published: boolean; lastAiredAt?: string | null;
};
type ProgramEditorForm = {
  title: string; posterUrl: string; ageRating: string; genre: string; creators: string;
  cast: string; description: string; country: string; releaseYear: string;
  durationMinutes: string; trailerUrl: string; published: boolean;
};
const emptyProgramForm: ProgramEditorForm = {
  title: "", posterUrl: "", ageRating: "", genre: "", creators: "", cast: "", description: "",
  country: "", releaseYear: "", durationMinutes: "", trailerUrl: "", published: true,
};
function ProgramsTab() {
  const { fetchWithToken } = useAdminFetch();
  const { toast } = useToast();
  const [items, setItems] = useState<ProgramArchiveItem[]>([]);
  const [form, setForm] = useState<ProgramEditorForm>(emptyProgramForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const posterRef = useRef<HTMLInputElement>(null);
  const { uploadFile, isUploading, progress } = useUpload();

  const loadPrograms = useCallback(async () => {
    try { setItems(await fetchWithToken<ProgramArchiveItem[]>("/api/programs/admin")); }
    catch (error: any) { toast({ title: "Не удалось загрузить архив", description: error.message, variant: "destructive" }); }
    finally { setLoading(false); }
  }, [fetchWithToken, toast]);
  useEffect(() => { void loadPrograms(); }, [loadPrograms]);

  const startNew = () => { setEditingId(null); setForm(emptyProgramForm); setShowForm(true); };
  const startEdit = (item: ProgramArchiveItem) => {
    setEditingId(item.id);
    setForm({ title: item.title, posterUrl: item.posterUrl ?? "", ageRating: item.ageRating ?? "", genre: item.genre ?? "", creators: item.creators ?? "", cast: item.cast ?? "", description: item.description ?? "", country: item.country ?? "", releaseYear: item.releaseYear ? String(item.releaseYear) : "", durationMinutes: item.durationMinutes ? String(item.durationMinutes) : "", trailerUrl: item.trailerUrl ?? "", published: item.published });
    setShowForm(true);
  };
  const uploadPoster = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; if (!file) return;
    try {
      const result = await uploadFile(file);
      if (!result) throw new Error("Загрузка не удалась");
      setForm(value => ({ ...value, posterUrl: `/api/storage${result.objectPath}` }));
      toast({ title: "Постер загружен" });
    } catch (error: any) { toast({ title: "Ошибка загрузки", description: error.message, variant: "destructive" }); }
  };
  const saveProgram = async (event: React.FormEvent) => {
    event.preventDefault(); if (!form.title.trim()) return;
    setSaving(true);
    const body = {
      ...form,
      title: form.title.trim(),
      posterUrl: form.posterUrl || null,
      ageRating: form.ageRating || null,
      genre: form.genre || null,
      creators: form.creators || null,
      cast: form.cast || null,
      description: form.description || null,
      country: form.country || null,
      releaseYear: form.releaseYear ? Number(form.releaseYear) : null,
      durationMinutes: form.durationMinutes ? Number(form.durationMinutes) : null,
      trailerUrl: form.trailerUrl || null,
    };
    try {
      await fetchWithToken(editingId ? `/api/programs/${editingId}` : "/api/programs", { method: editingId ? "PUT" : "POST", body: JSON.stringify(body) });
      toast({ title: editingId ? "Карточка обновлена" : "Программа добавлена в архив" });
      setShowForm(false); setEditingId(null); setForm(emptyProgramForm); await loadPrograms();
    } catch (error: any) { toast({ title: "Ошибка сохранения", description: error.message, variant: "destructive" }); }
    finally { setSaving(false); }
  };
  const deleteProgram = async (id: number) => {
    if (!confirm("Удалить карточку программы из архива? Связанные передачи в сетке останутся без карточки.")) return;
    try { await fetchWithToken(`/api/programs/${id}`, { method: "DELETE" }); toast({ title: "Карточка удалена" }); await loadPrograms(); }
    catch (error: any) { toast({ title: "Ошибка удаления", description: error.message, variant: "destructive" }); }
  };

  return (
    <section className="flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-secondary/30 p-5 sm:p-6">
        <div><h2 className="text-xl font-bold uppercase tracking-tight">Архив программ</h2><p className="mt-1 text-xs text-muted-foreground">Карточки хранятся отдельно и повторно выбираются в сетке эфира.</p></div>
        <Button onClick={() => showForm ? setShowForm(false) : startNew()} className="gap-1 rounded-full text-xs font-bold uppercase tracking-wider">{showForm ? "Закрыть" : <><Plus className="h-4 w-4" /> Новая программа</>}</Button>
      </header>

      {showForm && <form onSubmit={saveProgram} className="flex flex-col gap-4 border-b bg-card p-5 sm:p-6">
        <div><h3 className="font-bold">{editingId ? "Редактировать карточку" : "Новая карточка программы"}</h3><p className="text-xs text-muted-foreground">Поля с * обязательны. Последний показ рассчитывается автоматически по датированным записям в сетке.</p></div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2"><label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Название *</label><Input required value={form.title} onChange={e => setForm(v => ({ ...v, title: e.target.value }))} placeholder="Название фильма или программы" /></div>
          <div className="flex flex-col gap-2"><label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Жанр</label><Input value={form.genre} onChange={e => setForm(v => ({ ...v, genre: e.target.value }))} placeholder="Кино, сериал, шоу, мультфильм…" /></div>
          <div className="flex flex-col gap-2"><label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Возрастное ограничение</label><select value={form.ageRating} onChange={e => setForm(v => ({ ...v, ageRating: e.target.value }))} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="">Не указано</option>{["0+", "6+", "12+", "16+", "18+"].map(age => <option key={age}>{age}</option>)}</select></div>
          <div className="flex flex-col gap-2"><label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Год выпуска</label><Input type="number" min="1888" max="2200" value={form.releaseYear} onChange={e => setForm(v => ({ ...v, releaseYear: e.target.value }))} placeholder="2026" /></div>
          <div className="flex flex-col gap-2"><label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Страна</label><Input value={form.country} onChange={e => setForm(v => ({ ...v, country: e.target.value }))} placeholder="Россия" /></div>
          <div className="flex flex-col gap-2"><label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Продолжительность, минут</label><Input type="number" min="1" max="1000" value={form.durationMinutes} onChange={e => setForm(v => ({ ...v, durationMinutes: e.target.value }))} placeholder="90" /></div>
          <div className="flex flex-col gap-2 md:col-span-2"><label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Авторы и создатели</label><Textarea rows={2} value={form.creators} onChange={e => setForm(v => ({ ...v, creators: e.target.value }))} placeholder="Режиссёр, сценаристы, авторы проекта…" /></div>
          <div className="flex flex-col gap-2 md:col-span-2"><label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">В ролях / участники</label><Textarea rows={2} value={form.cast} onChange={e => setForm(v => ({ ...v, cast: e.target.value }))} placeholder="Актёры, ведущие, участники…" /></div>
          <div className="flex flex-col gap-2 md:col-span-2"><label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Описание</label><Textarea rows={5} value={form.description} onChange={e => setForm(v => ({ ...v, description: e.target.value }))} placeholder="Краткое описание программы" /></div>
          <div className="flex flex-col gap-2 md:col-span-2"><label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Трейлер / официальный ролик</label><Input type="url" value={form.trailerUrl} onChange={e => setForm(v => ({ ...v, trailerUrl: e.target.value }))} placeholder="https://…" /></div>
          <div className="flex flex-col gap-2 md:col-span-2"><label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Постер / фото программы</label><input ref={posterRef} type="file" accept="image/*" className="hidden" onChange={uploadPoster} />{form.posterUrl ? <div className="flex items-center gap-3"><img src={form.posterUrl} alt="" className="h-24 w-36 rounded-lg object-cover" /><Button type="button" variant="outline" size="sm" onClick={() => posterRef.current?.click()}>Заменить постер</Button><Button type="button" variant="ghost" size="sm" onClick={() => setForm(v => ({ ...v, posterUrl: "" }))}>Убрать</Button></div> : <Button type="button" variant="outline" className="self-start" onClick={() => posterRef.current?.click()}><Image className="mr-2 h-4 w-4" /> Загрузить изображение</Button>}{isUploading && <div className="h-2 w-full overflow-hidden rounded bg-muted"><div className="h-full bg-primary" style={{ width: `${progress}%` }} /></div>}</div>
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={form.published} onChange={e => setForm(v => ({ ...v, published: e.target.checked }))} className="h-4 w-4 accent-[#8953F2]" /> Показывать публичную страницу в архиве</label>
        </div>
        <div className="flex justify-end"><Button type="submit" disabled={saving || isUploading || !form.title.trim()} className="font-bold">{saving ? "Сохранение…" : editingId ? "Сохранить карточку" : "Сохранить в архив"}</Button></div>
      </form>}

      <div className="p-4 sm:p-6">
        {loading ? <div className="grid gap-3 md:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />)}</div> : items.length === 0 ? <div className="rounded-xl border border-dashed p-10 text-center"><Film className="mx-auto h-8 w-8 text-primary/50" /><p className="mt-3 font-semibold">Архив пока пуст</p><p className="mt-1 text-xs text-muted-foreground">Создайте карточку один раз — и выбирайте её при каждом новом показе.</p></div> : <div className="space-y-2">
          {items.map(item => <div key={item.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background p-3 sm:flex-nowrap sm:p-4">
            {item.posterUrl ? <img src={item.posterUrl} alt="" className="h-16 w-24 shrink-0 rounded-lg object-cover" /> : <div className="grid h-16 w-24 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#282524] to-[#4b375f]"><Film className="h-6 w-6 text-[#98FF98]" /></div>}
            <div className="min-w-[150px] flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold">{item.title}</h3><span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${item.published ? "bg-[#98FF98]/30 text-foreground" : "bg-muted text-muted-foreground"}`}>{item.published ? "Опубликована" : "Черновик"}</span>{item.ageRating && <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold">{item.ageRating}</span>}</div><p className="mt-1 text-xs text-muted-foreground">{[item.genre, item.releaseYear, item.durationMinutes ? `${item.durationMinutes} мин` : null].filter(Boolean).join(" · ") || "Без жанра"}</p><p className="mt-1 text-[11px] text-muted-foreground">Последний показ: {item.lastAiredAt || "ещё не зарегистрирован"}</p></div>
            <div className="flex items-center gap-1"><a href={`/programs/${item.id}`} target="_blank" rel="noreferrer" className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-primary" title="Открыть публичную карточку"><ExternalLink className="h-4 w-4" /></a><Button variant="ghost" size="icon" onClick={() => startEdit(item)}><Edit2 className="h-4 w-4" /></Button><Button variant="ghost" size="icon" onClick={() => deleteProgram(item.id)} className="text-destructive"><Trash2 className="h-4 w-4" /></Button></div>
          </div>)}
        </div>}
      </div>
    </section>
  );
}


const LIVE_REGION_OPTIONS = [
  { key: "farEast", label: "Дальний Восток" },
  { key: "moscow", label: "Московский регион" },
] as const;

function LiveTab() {
  const { data: live, refetch } = useGetLivestream({ query: { queryKey: ["livestream"] } });
  const { fetchWithToken, isLoading } = useAdminFetch();
  const { toast } = useToast();

  const [form, setForm] = useState({
    isLive: false,
    title: "",
    description: "",
    streamUrl: "",
    streamType: "youtube"
  });

  // Sources state
  const [sources, setSources] = useState<any[]>([]);
  const [newSource, setNewSource] = useState({ label: "", streamUrl: "", streamType: "youtube" });
  const [showAddSource, setShowAddSource] = useState(false);
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [regionalForm, setRegionalForm] = useState({
    farEast: { streamUrl: "", streamType: "youtube" },
    moscow: { streamUrl: "", streamType: "youtube" },
  });

  const fetchSources = async () => {
    try {
      const res = await apiFetch("/api/livestream/sources");
      if (res.ok) setSources(await res.json());
    } catch {}
  };

  useEffect(() => {
    if (live) {
      setForm({
        isLive: live.isLive,
        title: live.title || "",
        description: live.description || "",
        streamUrl: live.streamUrl || "",
        streamType: live.streamType || "youtube"
      });
    }
  }, [live]);

  useEffect(() => { fetchSources(); }, []);

  useEffect(() => {
    const regionalStreams = (live as any)?.regionalStreams;
    if (regionalStreams) setRegionalForm(current => ({
      farEast: regionalStreams.farEast ? { ...current.farEast, ...regionalStreams.farEast } : current.farEast,
      moscow: regionalStreams.moscow ? { ...current.moscow, ...regionalStreams.moscow } : current.moscow,
    }));
  }, [live]);

  const handleSaveRegional = async (region: "farEast" | "moscow") => {
    const stream = regionalForm[region];
    if (!stream.streamUrl.trim()) {
      toast({ title: "Укажите ссылку на региональный поток", variant: "destructive" });
      return;
    }
    setSourcesLoading(true);
    try {
      await fetchWithToken(`/api/livestream/regions/${region}`, { method: "PUT", body: JSON.stringify(stream) });
      toast({ title: `Поток «${region === "farEast" ? "Дальний Восток" : "Московский регион"}» сохранён` });
      refetch();
      fetchSources();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    } finally { setSourcesLoading(false); }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await fetchWithToken('/api/livestream', {
        method: "PUT",
        body: JSON.stringify(form)
      });
      toast({ title: "Настройки эфира сохранены" });
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    }
  };

  const handleAddSource = async () => {
    if (!newSource.label || !newSource.streamUrl) {
      toast({ title: "Заполните название и ссылку", variant: "destructive" });
      return;
    }
    setSourcesLoading(true);
    try {
      await fetchWithToken('/api/livestream/sources', {
        method: "POST",
        body: JSON.stringify(newSource)
      });
      toast({ title: "Источник добавлен" });
      setNewSource({ label: "", streamUrl: "", streamType: "youtube" });
      setShowAddSource(false);
      fetchSources();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    } finally { setSourcesLoading(false); }
  };

  const handleDeleteSource = async (id: number) => {
    setSourcesLoading(true);
    try {
      await fetchWithToken(`/api/livestream/sources/${id}`, { method: "DELETE" });
      toast({ title: "Источник удалён" });
      fetchSources();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    } finally { setSourcesLoading(false); }
  };

  const handleActivateSource = async (id: number) => {
    setSourcesLoading(true);
    try {
      await fetchWithToken(`/api/livestream/sources/${id}/activate`, { method: "PUT" });
      toast({ title: "Источник активирован" });
      fetchSources();
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    } finally { setSourcesLoading(false); }
  };

  const ordinarySources = sources.filter(source => !String(source.label).startsWith("Региональный поток:"));
  const platformLabel = (t: string) => t === "youtube" ? "YouTube" : t === "vk" ? "ВКонтакте" : t === "telegram" ? "Telegram" : t;

  return (
    <div className="p-6 md:p-8 flex flex-col gap-6 max-w-3xl">
      {/* Status toggle */}
      <div className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-xl border ${form.isLive ? 'bg-red-500/5 border-red-500/20' : 'bg-secondary/50 border-border'}`}>
        <div>
          <h3 className="font-bold uppercase tracking-tight text-lg flex items-center gap-2">
            {form.isLive && <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />}
            Статус трансляции
          </h3>
          <p className="text-sm text-muted-foreground font-light mt-1">Включение этого тумблера покажет плеер на сайте</p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input 
            type="checkbox" 
            className="sr-only peer" 
            checked={form.isLive}
            onChange={e => setForm({...form, isLive: e.target.checked})}
          />
          <div className="w-14 h-7 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-red-500"></div>
          <span className="ml-3 text-sm font-bold uppercase tracking-wider">{form.isLive ? 'Включен' : 'Выключен'}</span>
        </label>
      </div>

      {/* Independent regional streams */}
      <section className="rounded-xl border p-4 sm:p-5 space-y-4">
        <div>
          <h3 className="font-bold uppercase tracking-tight text-sm">Региональные потоки</h3>
          <p className="mt-1 text-xs text-muted-foreground">Эти ссылки не меняют основной эфир. Каждый зритель выбирает регион самостоятельно.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {LIVE_REGION_OPTIONS.map(region => (
            <div key={region.key} className="space-y-3 rounded-lg bg-secondary/30 p-4">
              <h4 className="text-sm font-bold">{region.label}</h4>
              <select value={regionalForm[region.key].streamType} onChange={e => setRegionalForm(current => ({ ...current, [region.key]: { ...current[region.key], streamType: e.target.value } }))} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="youtube">YouTube</option><option value="vk">ВКонтакте</option><option value="telegram">Telegram</option>
              </select>
              <Input value={regionalForm[region.key].streamUrl} onChange={e => setRegionalForm(current => ({ ...current, [region.key]: { ...current[region.key], streamUrl: e.target.value } }))} placeholder="Ссылка или ID видео" />
              <Button type="button" size="sm" onClick={() => handleSaveRegional(region.key)} disabled={sourcesLoading} className="w-full">Сохранить поток</Button>
            </div>
          ))}
        </div>
      </section>

      {/* Sources list */}
      <div className="border rounded-xl overflow-hidden">
        <div className="p-4 bg-secondary/30 border-b flex justify-between items-center">
          <div>
            <h3 className="font-bold uppercase tracking-tight text-sm">Источники трансляции</h3>
            <p className="text-xs text-muted-foreground mt-0.5">Сохраняйте несколько ссылок и переключайтесь между ними</p>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => setShowAddSource(!showAddSource)} className="uppercase font-bold tracking-wider text-xs rounded-full gap-1">
            <Plus className="w-3.5 h-3.5" /> Добавить
          </Button>
        </div>

        {showAddSource && (
          <div className="p-4 border-b bg-blue-500/5 space-y-3">
            <Input value={newSource.label} onChange={e => setNewSource({...newSource, label: e.target.value})} placeholder="Название (например: YouTube основной)" className="text-sm" />
            <div className="flex gap-2">
              <select value={newSource.streamType} onChange={e => setNewSource({...newSource, streamType: e.target.value})} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring w-40">
                <option value="youtube">YouTube</option>
                <option value="vk">ВКонтакте</option>
                <option value="telegram">Telegram</option>
              </select>
              <Input value={newSource.streamUrl} onChange={e => setNewSource({...newSource, streamUrl: e.target.value})} placeholder="Ссылка или ID видео" className="flex-1 text-sm" />
            </div>
            <div className="flex gap-2 justify-end">
              <Button type="button" size="sm" variant="ghost" onClick={() => setShowAddSource(false)} className="text-xs">Отмена</Button>
              <Button type="button" size="sm" onClick={handleAddSource} disabled={sourcesLoading} className="uppercase font-bold tracking-wider text-xs rounded-full">Сохранить</Button>
            </div>
          </div>
        )}

        {ordinarySources.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground">Нет сохранённых источников</div>
        ) : (
          <div className="divide-y">
            {ordinarySources.map(s => (
              <div key={s.id} className={`p-3 flex items-center gap-3 ${s.isActive ? 'bg-primary/5' : ''}`}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm truncate">{s.label}</span>
                    <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-secondary font-bold text-muted-foreground">{platformLabel(s.streamType)}</span>
                    {s.isActive && <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-primary/20 text-primary font-bold">Активный</span>}
                  </div>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">{s.streamUrl}</p>
                </div>
                <div className="flex gap-1 shrink-0">
                  {!s.isActive && (
                    <Button type="button" size="sm" variant="outline" onClick={() => handleActivateSource(s.id)} disabled={sourcesLoading} className="text-xs rounded-full h-7 px-3">
                      Выбрать
                    </Button>
                  )}
                  <Button type="button" size="sm" variant="ghost" onClick={() => handleDeleteSource(s.id)} disabled={sourcesLoading} className="text-xs text-destructive hover:text-destructive h-7 w-7 p-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main form */}
      <form onSubmit={handleSave} className="flex flex-col gap-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="flex flex-col gap-2 md:col-span-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Заголовок эфира</label>
            <Input value={form.title} onChange={e => setForm({...form, title: e.target.value})} placeholder="Например: Прямая линия с губернатором" />
          </div>

          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Платформа</label>
            <select 
              value={form.streamType} 
              onChange={e => setForm({...form, streamType: e.target.value})}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="youtube">YouTube</option>
              <option value="vk">ВКонтакте</option>
              <option value="telegram">Telegram</option>
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Ссылка или ID видео</label>
            <Input value={form.streamUrl} onChange={e => setForm({...form, streamUrl: e.target.value})} placeholder="https://..." />
          </div>

          <div className="flex flex-col gap-2 md:col-span-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Описание (под плеером)</label>
            <Textarea value={form.description} onChange={e => setForm({...form, description: e.target.value})} rows={4} placeholder="Краткое описание того, что происходит в эфире" />
          </div>
        </div>

        <div className="pt-4 border-t flex justify-end">
          <Button type="submit" disabled={isLoading} className="uppercase font-bold tracking-wider rounded-full px-8">
            {isLoading ? "Сохранение..." : "Сохранить"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function TelegramTab() {
  const { data: status, refetch } = useGetTelegramStatus({ query: { queryKey: ["telegram_status"] } });
  const { fetchWithToken, isLoading } = useAdminFetch();
  const { toast } = useToast();

  const handleSync = async () => {
    try {
      const res = await fetchWithToken<{synced: number, errors: number, newsImported?: number, movedToSludge?: number, needsReview?: number}>('/api/telegram/sync', {
        method: "POST",
        body: JSON.stringify({ limit: 10 })
      });
      toast({ title: "Синхронизация завершена", description: `Новости: ${res.newsImported ?? 0} · в Шлаконакопитель: ${res.movedToSludge ?? 0} · на проверку: ${res.needsReview ?? 0}` });
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="p-6 md:p-8 flex flex-col gap-8 max-w-2xl">
      <div className="bg-[#0088cc]/5 border border-[#0088cc]/20 p-6 rounded-2xl">
        <div className="flex items-center gap-3 mb-4 text-[#0088cc]">
          <MessageCircle className="w-6 h-6" />
          <h3 className="text-lg font-bold uppercase tracking-tight">Интеграция с Telegram</h3>
        </div>
        <p className="text-muted-foreground text-sm leading-relaxed mb-6 font-light">
          Система автоматически проверяет канал и загружает новые посты каждые 5 минут. 
          Вы также можете запустить синхронизацию вручную, если новость нужна на сайте прямо сейчас.
        </p>
        
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-background border rounded-xl p-4 shadow-sm">
            <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest mb-1">Загружено постов</p>
            <p className="text-3xl font-black text-foreground">{status?.totalPosts || 0}</p>
          </div>
          <div className="bg-background border rounded-xl p-4 shadow-sm">
            <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest mb-1">Последняя проверка</p>
            <p className="text-sm font-semibold mt-2 text-foreground">{status?.lastSync ? formatDate(status.lastSync) : 'Нет данных'}</p>
          </div>
        </div>

        <Button 
          onClick={handleSync} 
          disabled={isLoading} 
          className="w-full bg-[#0088cc] hover:bg-[#0077b5] text-white uppercase font-bold tracking-wider py-6 rounded-xl shadow-md"
        >
          {isLoading ? "Загрузка..." : "Синхронизировать сейчас"}
        </Button>
      </div>
    </div>
  );
}

function SettingsTab() {
  const { fetchWithToken, isLoading } = useAdminFetch();
  const [settings, setSettings] = useState<any>(null);
  const refetch = useCallback(async () => {
    try {
      setSettings(await fetchWithToken<any>("/api/settings"));
    } catch (error) {
      console.error("Failed to load admin settings", error);
    }
  }, [fetchWithToken]);
  useEffect(() => { void refetch(); }, [refetch]);
  const { toast } = useToast();

  const [form, setForm] = useState({
    siteName: "",
    contactEmail: "",
    telegramChannel: "",
  });

  const [banner, setBanner] = useState({
    bannerEnabled: false,
    bannerTitle: "",
    bannerText: "",
    bannerImageUrl: "",
    bannerLink: "",
  });

  const [savingBanner, setSavingBanner] = useState(false);

  const settingsBannerFileRef = useRef<HTMLInputElement>(null);
  const { uploadFile: settingsBannerUpload, isUploading: settingsBannerUploading, progress: settingsBannerProgress } = useUpload();
  const handleSettingsBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    try {
      const res = await settingsBannerUpload(file);
      if (!res) throw new Error("Загрузка не удалась");
      setBanner(prev => ({ ...prev, bannerImageUrl: `/api/storage${res.objectPath}` }));
      toast({ title: "Изображение баннера загружено" });
    } catch (err: any) { toast({ title: "Ошибка загрузки", description: err.message, variant: "destructive" }); }
  };

  useEffect(() => {
    if (settings) {
      setForm({
        siteName: settings.siteName || "",
        contactEmail: settings.contactEmail || "",
        telegramChannel: settings.telegramChannel || "",
      });
      setBanner({
        bannerEnabled: settings.bannerEnabled ?? false,
        bannerTitle: settings.bannerTitle || "",
        bannerText: settings.bannerText || "",
        bannerImageUrl: settings.bannerImageUrl || "",
        bannerLink: settings.bannerLink || "",
      });
    }
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await fetchWithToken('/api/settings', {
        method: "PUT",
        body: JSON.stringify(form)
      });
      toast({ title: "Настройки сохранены" });
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBanner(true);
    try {
      await fetchWithToken('/api/settings', {
        method: "PUT",
        body: JSON.stringify({
          ...banner,
          bannerTitle: banner.bannerTitle || null,
          bannerText: banner.bannerText || null,
          bannerImageUrl: banner.bannerImageUrl || null,
          bannerLink: banner.bannerLink || null,
        })
      });
      toast({ title: "Баннер сохранён" });
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    } finally {
      setSavingBanner(false);
    }
  };

  return (
    <div className="flex flex-col divide-y">
      {/* Banner section */}
      <form onSubmit={handleSaveBanner} className="p-6 md:p-8 flex flex-col gap-6 max-w-2xl">
        <div>
          <h3 className="font-black text-base uppercase tracking-tight mb-1">Рекламный баннер</h3>
          <p className="text-xs text-muted-foreground">Показывается в самом верху главной страницы</p>
        </div>

        <div className={`flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-xl border ${banner.bannerEnabled ? 'bg-primary/5 border-primary/20' : 'bg-secondary/50 border-border'}`}>
          <div>
            <p className="font-bold uppercase tracking-tight text-sm">Показать баннер</p>
            <p className="text-xs text-muted-foreground font-light mt-0.5">Включить отображение баннера на сайте</p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={banner.bannerEnabled}
              onChange={e => setBanner({ ...banner, bannerEnabled: e.target.checked })}
            />
            <div className="w-14 h-7 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-primary"></div>
            <span className="ml-3 text-sm font-bold uppercase tracking-wider">{banner.bannerEnabled ? 'Включен' : 'Выключен'}</span>
          </label>
        </div>

        <div className="flex flex-col gap-2">
          <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Заголовок баннера</label>
          <Input placeholder="Например: Реклама" value={banner.bannerTitle} onChange={e => setBanner({ ...banner, bannerTitle: e.target.value })} className="max-w-md" />
        </div>
        <div className="flex flex-col gap-2">
          <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Текст баннера</label>
          <Textarea placeholder="Описание рекламного предложения" rows={3} value={banner.bannerText} onChange={e => setBanner({ ...banner, bannerText: e.target.value })} className="max-w-md resize-none" />
        </div>
        <div className="flex flex-col gap-2">
          <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Картинка баннера</label>
          <input ref={settingsBannerFileRef} type="file" accept="image/*" className="hidden" onChange={handleSettingsBannerUpload} />
          {banner.bannerImageUrl ? (
            <div className="flex items-center gap-3">
              <img src={banner.bannerImageUrl} alt="preview" className="h-24 w-auto rounded-lg object-cover border border-border max-w-xs" onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
              <div className="flex flex-col gap-1">
                <Button type="button" size="sm" variant="outline" onClick={() => settingsBannerFileRef.current?.click()}>Заменить</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => { setBanner({ ...banner, bannerImageUrl: "" }); if (settingsBannerFileRef.current) settingsBannerFileRef.current.value = ""; }}>Удалить</Button>
              </div>
            </div>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={() => settingsBannerFileRef.current?.click()} className="self-start gap-1 max-w-md">
              <Upload className="w-4 h-4" /> Загрузить изображение
            </Button>
          )}
          {settingsBannerUploading && (
            <div className="w-full max-w-md bg-muted rounded-full h-2 overflow-hidden">
              <div className="bg-primary h-2 transition-all" style={{ width: `${settingsBannerProgress}%` }} />
            </div>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Ссылка при клике (необязательно)</label>
          <Input placeholder="https://..." value={banner.bannerLink} onChange={e => setBanner({ ...banner, bannerLink: e.target.value })} className="max-w-md" />
        </div>
        <div className="pt-2 flex justify-start">
          <Button type="submit" disabled={savingBanner || settingsBannerUploading} className="uppercase font-bold tracking-wider rounded-full px-8">
            {savingBanner ? "Сохранение..." : "Сохранить баннер"}
          </Button>
        </div>
      </form>

      {/* Site settings section */}
      <form onSubmit={handleSave} className="p-6 md:p-8 flex flex-col gap-6 max-w-2xl">
        <h3 className="font-black text-base uppercase tracking-tight">Настройки сайта</h3>
        <div className="flex flex-col gap-2">
          <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Название сайта</label>
          <Input value={form.siteName} onChange={e => setForm({...form, siteName: e.target.value})} className="max-w-md" />
        </div>
        <div className="flex flex-col gap-2">
          <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Email редакции (для футера)</label>
          <Input type="email" value={form.contactEmail} onChange={e => setForm({...form, contactEmail: e.target.value})} className="max-w-md" />
        </div>
        <div className="flex flex-col gap-2">
          <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Telegram Канал (ID или ссылка)</label>
          <Input value={form.telegramChannel} onChange={e => setForm({...form, telegramChannel: e.target.value})} className="max-w-md" />
        </div>
        <div className="pt-4 border-t flex justify-start">
          <Button type="submit" disabled={isLoading} className="uppercase font-bold tracking-wider rounded-full px-8">
            {isLoading ? "Сохранение..." : "Сохранить настройки"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function MaintenanceTab() {
  const { data: status, refetch } = useGetMaintenanceStatus({ query: { queryKey: ["maintenance_admin"] } });
  const { fetchWithToken } = useAdminFetch();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  const [endsAtDate, setEndsAtDate] = useState("");
  const [endsAtTime, setEndsAtTime] = useState("");
  const [message, setMessage] = useState("");

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!endsAtDate || !endsAtTime) {
      toast({ title: "Укажите дату и время окончания", variant: "destructive" });
      return;
    }
    const endsAt = new Date(`${endsAtDate}T${endsAtTime}:00`).toISOString();
    try {
      setIsSubmitting(true);
      await fetchWithToken("/api/maintenance/start", {
        method: "POST",
        body: JSON.stringify({ endsAt, message: message || null }),
      });
      toast({ title: "Профилактика запущена" });
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStop = async () => {
    if (!confirm("Завершить профилактику досрочно?")) return;
    setIsSubmitting(true);
    try {
      await fetchWithToken("/api/maintenance/stop", { method: "POST", body: JSON.stringify({}) });
      toast({ title: "Профилактика завершена" });
      refetch();
    } catch (e: any) {
      toast({ title: "Ошибка", description: e.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isActive = status?.isActive;

  return (
    <div className="flex flex-col">
      <div className="p-6 border-b bg-secondary/30 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold uppercase tracking-tight">Режим профилактики</h2>
          <p className="text-xs text-muted-foreground mt-1">Ручное управление режимом технических работ. Плановое расписание: каждое 18-е число 00:00–06:00 UTC+10.</p>
        </div>
        <div className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider border ${isActive ? 'border-red-500/40 text-red-500 bg-red-500/10' : 'border-green-500/40 text-green-600 bg-green-500/10'}`}>
          <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-red-500 animate-pulse' : 'bg-green-500'}`}></span>
          {isActive ? 'Активна' : 'Сайт работает'}
        </div>
      </div>

      {isActive && (
        <div className="p-6 border-b bg-red-500/5 border-red-500/20 flex items-center justify-between gap-4">
          <div>
            <p className="font-semibold text-sm text-red-600">Профилактика активна</p>
            {status?.endsAt && (
              <p className="text-xs text-muted-foreground mt-0.5">
                Завершится: {new Date(status.endsAt).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}
              </p>
            )}
            {status?.message && <p className="text-xs text-muted-foreground mt-1 italic">"{status.message}"</p>}
          </div>
          <Button variant="outline" onClick={handleStop} disabled={isSubmitting} className="border-red-500/40 text-red-600 hover:bg-red-500/10 uppercase font-bold text-xs tracking-wider rounded-full shrink-0">
            {isSubmitting ? "..." : "Завершить сейчас"}
          </Button>
        </div>
      )}

      <form onSubmit={handleStart} className="p-6 md:p-8 flex flex-col gap-5 max-w-lg">
        <h3 className="font-black text-sm uppercase tracking-tight">Запустить профилактику вручную</h3>

        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Дата окончания</label>
            <Input type="date" value={endsAtDate} onChange={e => setEndsAtDate(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Время окончания</label>
            <Input type="time" value={endsAtTime} onChange={e => setEndsAtTime(e.target.value)} required />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Сообщение (необязательно)</label>
          <Input
            placeholder="Например: Плановое обновление системы"
            value={message}
            onChange={e => setMessage(e.target.value)}
          />
        </div>

        <div className="pt-2">
          <Button type="submit" disabled={isSubmitting || isActive} className="uppercase font-bold tracking-wider rounded-full px-8 bg-amber-500 hover:bg-amber-600 text-white border-none">
            {isSubmitting ? "Запуск..." : isActive ? "Уже активна" : "Запустить профилактику"}
          </Button>
          {isActive && <p className="text-xs text-muted-foreground mt-2">Сначала завершите текущую профилактику</p>}
        </div>
      </form>
    </div>
  );
}

function StoriesTab() {
  const { data: stories, refetch, isLoading, isError, error } = useGetStories({ query: { queryKey: ["admin_stories"], retry: false } });
  const { fetchWithToken } = useAdminFetch();
  const { toast } = useToast();
  const { uploadFile, isUploading } = useUpload({
    onError: (e) => toast({ title: "Ошибка загрузки", description: e.message, variant: "destructive" }),
  });

  const [showForm, setShowForm] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [title, setTitle] = useState("");
  const [link, setLink] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await uploadFile(file);
    if (res) {
      setImageUrl(`/api/storage${res.objectPath}`);
      toast({ title: "Изображение загружено" });
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrl) { toast({ title: "Добавьте изображение", variant: "destructive" }); return; }
    setSubmitting(true);
    try {
      await fetchWithToken("/api/stories", { method: "POST", body: JSON.stringify({ imageUrl, title: title || null, link: link || null }) });
      toast({ title: "История добавлена" });
      setImageUrl(""); setTitle(""); setLink(""); setShowForm(false);
      refetch();
    } catch (err: any) {
      toast({ title: "Ошибка", description: err.message, variant: "destructive" });
    } finally { setSubmitting(false); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Удалить историю?")) return;
    try {
      await fetchWithToken(`/api/stories/${id}`, { method: "DELETE" });
      toast({ title: "История удалена" });
      refetch();
    } catch (err: any) {
      toast({ title: "Ошибка", description: err.message, variant: "destructive" });
    }
  };

  if (isLoading) return <div className="p-8 text-center text-muted-foreground">Загрузка историй...</div>;
  if (isError) return <div className="p-8 text-center text-destructive">Ошибка загрузки историй: {error?.message ?? "Неизвестная ошибка"}</div>;

  return (
    <div className="flex flex-col">
      <div className="p-6 border-b bg-secondary/30 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold uppercase tracking-tight">Истории</h2>
          <p className="text-xs text-muted-foreground mt-1">Круглые истории над лентой новостей (как в VK / Instagram)</p>
        </div>
        <Button onClick={() => setShowForm(!showForm)} className="uppercase font-bold tracking-wider text-xs rounded-full gap-1">
          {showForm ? "Отмена" : <><Plus className="w-4 h-4" /> Добавить историю</>}
        </Button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="p-6 border-b bg-card flex flex-col gap-4 max-w-md animate-in slide-in-from-top-4">
          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Изображение *</label>
            {imageUrl ? (
              <div className="relative w-20 h-20 rounded-full overflow-hidden border-2 border-primary/40">
                <img src={imageUrl} alt="" className="w-full h-full object-cover" />
                <button type="button" onClick={() => setImageUrl("")} className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 hover:opacity-100 transition-opacity text-white text-xs">✕</button>
              </div>
            ) : (
              <label className="flex items-center gap-3 cursor-pointer bg-muted/50 hover:bg-muted border border-dashed border-border rounded-xl px-4 py-3 w-fit transition-colors">
                <Upload className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">{isUploading ? "Загрузка..." : "Загрузить фото"}</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleUpload} disabled={isUploading} />
              </label>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Заголовок (необязательно)</label>
            <Input placeholder="Например: Новости" value={title} onChange={e => setTitle(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Ссылка (необязательно)</label>
            <Input placeholder="https://..." value={link} onChange={e => setLink(e.target.value)} />
          </div>
          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={submitting || isUploading} className="uppercase font-bold tracking-wider">
              {submitting ? "Сохранение..." : "Добавить"}
            </Button>
          </div>
        </form>
      )}

      <div className="p-6">
        {!stories || stories.length === 0 ? (
          <p className="text-muted-foreground text-sm py-8 text-center">Нет историй. Добавьте первую!</p>
        ) : (
          <div className="flex flex-wrap gap-5">
            {stories.map(story => (
              <div key={story.id} className="flex flex-col items-center gap-2 group relative">
                <div className="p-[2px] rounded-full bg-gradient-to-tr from-primary via-pink-500 to-amber-400">
                  <div className="p-[2px] rounded-full bg-card">
                    <div className="w-16 h-16 rounded-full overflow-hidden">
                      <img src={story.imageUrl} alt={story.title ?? ""} className="w-full h-full object-cover" />
                    </div>
                  </div>
                </div>
                <span className="text-[10px] text-muted-foreground max-w-[64px] truncate text-center">{story.title ?? "История"}</span>
                <button
                  onClick={() => handleDelete(story.id)}
                  className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-destructive text-white text-xs flex items-center justify-center opacity-60 hover:opacity-100 transition-opacity shadow-md"
                >✕</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function GalleryTab() {
  const { fetchWithToken, isLoading: fetchLoading } = useAdminFetch();
  const [folders, setFolders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFolder, setSelectedFolder] = useState<any>(null);
  const [folderPhotos, setFolderPhotos] = useState<any[]>([]);
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [editingFolder, setEditingFolder] = useState<any>(null);
  const [folderForm, setFolderForm] = useState({ name: "", coverUrl: "" });
  const [showPhotoForm, setShowPhotoForm] = useState(false);
  const [photoForm, setPhotoForm] = useState({ imageUrl: "", caption: "", sortOrder: 0 });
  const [editingPhoto, setEditingPhoto] = useState<any>(null);

  const { toast } = useToast();

  // Folder cover upload
  const folderCoverRef = useRef<HTMLInputElement>(null);
  const { uploadFile: folderCoverUpload, isUploading: folderCoverUploading, progress: folderCoverProgress } = useUpload();
  const handleFolderCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    try {
      const res = await folderCoverUpload(file);
      if (!res) throw new Error("Не удалось загрузить файл");
      setFolderForm(prev => ({ ...prev, coverUrl: `/api/storage${res.objectPath}` }));
      toast({ title: "Обложка загружена" });
    } catch (err: any) { toast({ title: "Ошибка загрузки", description: err.message, variant: "destructive" }); }
  };

  // Photo upload
  const photoFileRef = useRef<HTMLInputElement>(null);
  const { uploadFile: photoUpload, isUploading: photoUploading, progress: photoProgress } = useUpload();
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    try {
      const res = await photoUpload(file);
      if (!res) throw new Error("Не удалось загрузить файл");
      setPhotoForm(prev => ({ ...prev, imageUrl: `/api/storage${res.objectPath}` }));
      toast({ title: "Фото загружено" });
    } catch (err: any) { toast({ title: "Ошибка загрузки", description: err.message, variant: "destructive" }); }
  };

  const loadFolders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/gallery/folders");
      const data = await res.json();
      setFolders(data);
    } catch {} finally { setLoading(false); }
  }, []);

  const loadFolder = useCallback(async (id: number) => {
    try {
      const res = await apiFetch(`/api/gallery/folders/${id}`);
      const data = await res.json();
      setSelectedFolder(data);
      setFolderPhotos(data.photos || []);
    } catch {}
  }, []);

  useEffect(() => { loadFolders(); }, [loadFolders]);

  const saveFolder = async () => {
    try {
      if (editingFolder) {
        await fetchWithToken(`/api/gallery/folders/${editingFolder.id}`, { method: "PUT", body: JSON.stringify({ name: folderForm.name, coverUrl: folderForm.coverUrl || null }) });
      } else {
        await fetchWithToken("/api/gallery/folders", { method: "POST", body: JSON.stringify({ name: folderForm.name, coverUrl: folderForm.coverUrl || null }) });
      }
      setShowFolderForm(false); setEditingFolder(null); setFolderForm({ name: "", coverUrl: "" }); if (folderCoverRef.current) folderCoverRef.current.value = "";
      loadFolders();
      if (selectedFolder) loadFolder(selectedFolder.id);
    } catch {}
  };

  const deleteFolder = async (id: number) => {
    if (!confirm("Удалить папку и все её фото?")) return;
    try {
      await fetchWithToken(`/api/gallery/folders/${id}`, { method: "DELETE" });
      if (selectedFolder?.id === id) { setSelectedFolder(null); setFolderPhotos([]); }
      loadFolders();
    } catch {}
  };

  const savePhoto = async () => {
    if (!selectedFolder) return;
    try {
      if (editingPhoto) {
        await fetchWithToken(`/api/gallery/photos/${editingPhoto.id}`, { method: "PUT", body: JSON.stringify({ imageUrl: photoForm.imageUrl, caption: photoForm.caption || null, sortOrder: photoForm.sortOrder }) });
      } else {
        await fetchWithToken("/api/gallery/photos", { method: "POST", body: JSON.stringify({ folderId: selectedFolder.id, imageUrl: photoForm.imageUrl, caption: photoForm.caption || null, sortOrder: photoForm.sortOrder }) });
      }
      setShowPhotoForm(false); setEditingPhoto(null); setPhotoForm({ imageUrl: "", caption: "", sortOrder: 0 }); if (photoFileRef.current) photoFileRef.current.value = "";
      loadFolder(selectedFolder.id);
    } catch {}
  };

  const deletePhoto = async (id: number) => {
    if (!confirm("Удалить фото?")) return;
    try {
      // Check if deleting the cover photo
      const photo = folderPhotos.find((p: any) => p.id === id);
      await fetchWithToken(`/api/gallery/photos/${id}`, { method: "DELETE" });
      // If deleted photo was the folder cover, clear coverUrl
      if (selectedFolder && photo && selectedFolder.coverUrl === photo.imageUrl) {
        await fetchWithToken(`/api/gallery/folders/${selectedFolder.id}`, { method: "PUT", body: JSON.stringify({ name: selectedFolder.name, coverUrl: null }) });
        loadFolders();
      }
      if (selectedFolder) loadFolder(selectedFolder.id);
    } catch {}
  };

  const setCoverPhoto = async (photo: any) => {
    if (!selectedFolder) return;
    try {
      await fetchWithToken(`/api/gallery/folders/${selectedFolder.id}`, { method: "PUT", body: JSON.stringify({ name: selectedFolder.name, coverUrl: photo.imageUrl }) });
      toast({ title: "Обложка обновлена" });
      loadFolders();
      loadFolder(selectedFolder.id);
    } catch { toast({ title: "Ошибка", variant: "destructive" }); }
  };

  if (loading) return <div className="p-6 text-center text-gray-400">Загрузка…</div>;

  // Folder detail view
  if (selectedFolder) return (
    <div className="p-4 space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => { setSelectedFolder(null); setFolderPhotos([]); }} className="text-sm px-3 py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-white">← Назад</button>
        <h3 className="text-lg font-bold text-white flex-1">{selectedFolder.name}</h3>
        <button onClick={() => { setPhotoForm({ imageUrl: "", caption: "", sortOrder: folderPhotos.length }); setEditingPhoto(null); setShowPhotoForm(true); if (photoFileRef.current) photoFileRef.current.value = ""; }} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded bg-[#8953F2] hover:bg-[#7a45e0] text-white"><Plus className="w-4 h-4" /> Добавить фото</button>
      </div>

      {showPhotoForm && (
        <div className="bg-gray-800 rounded-lg p-4 space-y-3 border border-gray-700">
          <h4 className="font-semibold text-white text-sm">{editingPhoto ? "Редактировать" : "Новое фото"}</h4>
          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Изображение *</label>
            <input ref={photoFileRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
            {photoForm.imageUrl ? (
              <div className="flex items-center gap-3">
                <img src={photoForm.imageUrl} alt="" className="w-20 h-20 object-cover rounded border" />
                <Button type="button" size="sm" variant="outline" onClick={() => photoFileRef.current?.click()}>Заменить</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => { setPhotoForm({...photoForm, imageUrl: ""}); if (photoFileRef.current) photoFileRef.current.value = ""; }}>Удалить</Button>
              </div>
            ) : (
              <Button type="button" size="sm" variant="outline" onClick={() => photoFileRef.current?.click()} className="self-start gap-1">
                <Upload className="w-4 h-4" /> Загрузить изображение
              </Button>
            )}
            {photoUploading && (
              <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                <div className="bg-primary h-2 transition-all" style={{ width: `${photoProgress}%` }} />
              </div>
            )}
          </div>
          <Input placeholder="Подпись (необязательно)" value={photoForm.caption} onChange={e => setPhotoForm({...photoForm, caption: e.target.value})} />
          <Input type="number" placeholder="Порядок" value={photoForm.sortOrder} onChange={e => setPhotoForm({...photoForm, sortOrder: Number(e.target.value)})} />
          <div className="flex gap-2">
            <button onClick={savePhoto} disabled={!photoForm.imageUrl || fetchLoading || photoUploading} className="px-4 py-2 rounded bg-[#98FF98] text-[#282524] text-sm font-semibold hover:bg-[#7de67d] disabled:opacity-50">{editingPhoto ? "Сохранить" : "Добавить"}</button>
            <button onClick={() => { setShowPhotoForm(false); setEditingPhoto(null); }} className="px-4 py-2 rounded bg-gray-700 text-white text-sm hover:bg-gray-600">Отмена</button>
          </div>
        </div>
      )}

      {folderPhotos.length === 0 ? (
        <p className="text-gray-400 text-center py-8">Нет фото в этой папке</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {folderPhotos.map((p: any) => (
            <div key={p.id} className="group relative bg-gray-800 rounded-lg overflow-hidden border border-gray-700">
              <img src={p.imageUrl} alt={p.caption || ""} className="w-full aspect-square object-cover" onError={(e: any) => { e.target.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Crect fill='%23333' width='200' height='200'/%3E%3Ctext x='50%25' y='50%25' fill='%23666' text-anchor='middle' dy='.3em' font-size='14'%3EОшибка%3C/text%3E%3C/svg%3E"; }} />
              {p.caption && <p className="text-xs text-gray-300 px-2 py-1 truncate">{p.caption}</p>}
              {selectedFolder.coverUrl === p.imageUrl && <div className="absolute top-1 left-1 bg-yellow-500 text-black text-[10px] font-bold px-1.5 py-0.5 rounded">Обложка</div>}
              <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => setCoverPhoto(p)} className={`p-1 rounded text-white ${selectedFolder.coverUrl === p.imageUrl ? "bg-yellow-500/80 hover:bg-yellow-500" : "bg-black/60 hover:bg-black/80"}`} title="Сделать обложкой"><Star className="w-3.5 h-3.5" /></button>
                <button onClick={() => { setPhotoForm({ imageUrl: p.imageUrl, caption: p.caption || "", sortOrder: p.sortOrder || 0 }); setEditingPhoto(p); setShowPhotoForm(true); if (photoFileRef.current) photoFileRef.current.value = ""; }} className="p-1 rounded bg-black/60 text-white hover:bg-black/80"><Edit2 className="w-3.5 h-3.5" /></button>
                <button onClick={() => deletePhoto(p.id)} className="p-1 rounded bg-red-600/80 text-white hover:bg-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  // Folders list view
  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold text-white">Папки галереи</h3>
        <button onClick={() => { setFolderForm({ name: "", coverUrl: "" }); setEditingFolder(null); setShowFolderForm(true); if (folderCoverRef.current) folderCoverRef.current.value = ""; }} className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded bg-[#8953F2] hover:bg-[#7a45e0] text-white"><Plus className="w-4 h-4" /> Новая папка</button>
      </div>

      {showFolderForm && (
        <div className="bg-gray-800 rounded-lg p-4 space-y-3 border border-gray-700">
          <h4 className="font-semibold text-white text-sm">{editingFolder ? "Редактировать папку" : "Новая папка"}</h4>
          <Input placeholder="Название папки *" value={folderForm.name} onChange={e => setFolderForm({...folderForm, name: e.target.value})} required />
          <div className="flex flex-col gap-2">
            <label className="font-bold uppercase text-xs text-muted-foreground tracking-wider">Обложка (необязательно)</label>
            <input ref={folderCoverRef} type="file" accept="image/*" className="hidden" onChange={handleFolderCoverUpload} />
            {folderForm.coverUrl ? (
              <div className="flex items-center gap-3">
                <img src={folderForm.coverUrl} alt="" className="w-20 h-14 object-cover rounded border" />
                <Button type="button" size="sm" variant="outline" onClick={() => folderCoverRef.current?.click()}>Заменить</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => { setFolderForm({...folderForm, coverUrl: ""}); if (folderCoverRef.current) folderCoverRef.current.value = ""; }}>Удалить</Button>
              </div>
            ) : (
              <Button type="button" size="sm" variant="outline" onClick={() => folderCoverRef.current?.click()} className="self-start gap-1">
                <Upload className="w-4 h-4" /> Загрузить обложку
              </Button>
            )}
            {folderCoverUploading && (
              <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                <div className="bg-primary h-2 transition-all" style={{ width: `${folderCoverProgress}%` }} />
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <button onClick={saveFolder} disabled={!folderForm.name || fetchLoading || folderCoverUploading} className="px-4 py-2 rounded bg-[#98FF98] text-[#282524] text-sm font-semibold hover:bg-[#7de67d] disabled:opacity-50">{editingFolder ? "Сохранить" : "Создать"}</button>
            <button onClick={() => { setShowFolderForm(false); setEditingFolder(null); }} className="px-4 py-2 rounded bg-gray-700 text-white text-sm hover:bg-gray-600">Отмена</button>
          </div>
        </div>
      )}

      {folders.length === 0 ? (
        <p className="text-gray-400 text-center py-8">Нет папок. Создайте первую!</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {folders.map((f: any) => (
            <div key={f.id} className="group bg-gray-800 rounded-lg overflow-hidden border border-gray-700 cursor-pointer hover:border-[#8953F2] transition-colors" onClick={() => loadFolder(f.id)}>
              <div className="aspect-video bg-gray-900 relative">
                {f.coverUrl ? (
                  <img src={f.coverUrl} alt={f.name} className="w-full h-full object-cover" onError={(e: any) => { e.target.style.display = "none"; }} />
                ) : (
                  <div className="w-full h-full flex items-center justify-center"><FolderOpen className="w-10 h-10 text-gray-600" /></div>
                )}
                <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
                  <button onClick={() => { setFolderForm({ name: f.name, coverUrl: f.coverUrl || "" }); setEditingFolder(f); setShowFolderForm(true); if (folderCoverRef.current) folderCoverRef.current.value = ""; }} className="p-1 rounded bg-black/60 text-white hover:bg-black/80"><Edit2 className="w-3.5 h-3.5" /></button>
                  <button onClick={() => deleteFolder(f.id)} className="p-1 rounded bg-red-600/80 text-white hover:bg-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <div className="p-2"><p className="text-sm font-medium text-white truncate">{f.name}</p></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ArticlesTab() {
  const { fetchWithToken, isLoading: fetchLoading } = useAdminFetch();
  const { toast } = useToast();

  const [articles, setArticles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const emptyForm = { title: "", authorName: "", content: "", published: true, mediaUrl: "" };
  const [form, setForm] = useState(emptyForm);

  const { uploadFile: articleUpload, isUploading: articleUploading, progress: articleProgress } = useUpload();
  const handleArticleUpload = async (files: FileList | null) => {
    if (!files?.[0]) return;
    const file = files[0];
    const res = await articleUpload(file);
    if (res) {
      const isVideo = file.type.startsWith("video/");
      const url = `/api/storage${res.objectPath}${isVideo ? "?type=video" : ""}`;
      setForm(prev => ({ ...prev, mediaUrl: url }));
    }
  };

  const handleArticleInlineImages = async (files: File[]) => {
    const uploaded: Array<{ url: string; alt: string }> = [];
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      const res = await articleUpload(file);
      if (res) {
        uploaded.push({ url: `/api/storage${res.objectPath}`, alt: file.name.replace(/\\.[^.]+$/, "") });
      } else {
        toast({ title: `Не удалось загрузить «${file.name}»`, variant: "destructive" });
      }
    }
    return uploaded;
  };

  const loadArticles = async () => {
    setLoading(true);
    try {
      const data = await fetchWithToken<{ articles: any[] }>("/api/articles");
      setArticles(data.articles || []);
    } catch {
      toast({ title: "Ошибка загрузки статей", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadArticles(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEdit = (article: any) => {
    setEditing(article);
    setForm({
      title: article.title || "",
      authorName: article.authorName || "",
      content: article.content || "",
      published: article.published ?? true,
      mediaUrl: article.mediaUrl || "",
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.title.trim() || !form.content.trim()) {
      toast({ title: "Заполните заголовок и содержание", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await fetchWithToken(`/api/articles/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(form),
        });
        toast({ title: "Статья обновлена" });
      } else {
        await fetchWithToken("/api/articles", {
          method: "POST",
          body: JSON.stringify(form),
        });
        toast({ title: "Статья опубликована" });
      }
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm);
      await loadArticles();
    } catch {
      toast({ title: "Ошибка сохранения", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Удалить статью? Это действие необратимо.")) return;
    try {
      await fetchWithToken(`/api/articles/${id}`, { method: "DELETE" });
      toast({ title: "Статья удалена" });
      await loadArticles();
    } catch {
      toast({ title: "Ошибка удаления", variant: "destructive" });
    }
  };

  if (showForm) {
    return (
      <div className="p-6 md:p-8 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-black uppercase tracking-tight">
            {editing ? "Редактировать статью" : "Новая статья"}
          </h2>
          <Button variant="ghost" size="sm" onClick={() => { setShowForm(false); setEditing(null); }}>
            Отмена
          </Button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5 block">Заголовок</label>
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Заголовок статьи"
              className="text-lg font-bold"
            />
          </div>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5 block">Автор</label>
            <Input
              value={form.authorName}
              onChange={(e) => setForm({ ...form, authorName: e.target.value })}
              placeholder="Имя автора"
            />
          </div>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5 block">Обложка / превью статьи</label>
            <p className="text-xs text-muted-foreground mb-2">Это главное изображение карточки. Дополнительные изображения можно вставить прямо в содержание.</p>
            {form.mediaUrl ? (
              <div className="flex items-center gap-3">
                {(/\.(mp4|webm)/i.test(form.mediaUrl) || /type=video/i.test(form.mediaUrl)) ? (
                  <video src={form.mediaUrl} className="h-24 w-auto rounded-lg border border-border max-w-xs" muted controls />
                ) : (
                  <img src={form.mediaUrl} alt="preview" className="h-24 w-auto rounded-lg object-cover border border-border max-w-xs" onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
                )}
                <div className="flex flex-col gap-1">
                  <label className="cursor-pointer">
                    <span className="text-xs text-primary hover:underline font-semibold">Заменить</span>
                    <input type="file" accept="image/*,video/mp4,video/webm" className="hidden" onChange={e => handleArticleUpload(e.target.files)} disabled={articleUploading} />
                  </label>
                  <button type="button" onClick={() => setForm(prev => ({ ...prev, mediaUrl: "" }))} className="text-xs text-destructive hover:underline font-semibold text-left">Удалить</button>
                </div>
              </div>
            ) : (
              <label className="flex items-center gap-3 cursor-pointer border border-dashed border-border rounded-lg p-4 hover:bg-accent/30 transition-colors">
                <Image className="w-5 h-5 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">{articleUploading ? `Загрузка... ${articleProgress}%` : "Нажмите, чтобы загрузить изображение или видео"}</span>
                <input type="file" accept="image/*,video/mp4,video/webm" className="hidden" onChange={e => handleArticleUpload(e.target.files)} disabled={articleUploading} />
              </label>
            )}
          </div>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5 block">Содержание</label>
            <RichTextEditor
              value={form.content}
              onChange={(html) => setForm({ ...form, content: html })}
              onUploadImages={handleArticleInlineImages}
              placeholder="Напишите статью..."
            />
          </div>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <Button onClick={handleSave} disabled={saving} className="px-8">
            {saving ? "Сохранение..." : editing ? "Сохранить изменения" : "Опубликовать статью"}
          </Button>
          <p className="text-xs text-muted-foreground">Статья будет опубликована сразу после сохранения</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-black uppercase tracking-tight">Статьи</h2>
        <Button onClick={openCreate} className="gap-2">
          <Plus className="w-4 h-4" /> Новая статья
        </Button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 rounded-lg bg-muted animate-pulse" />
          ))}
        </div>
      ) : articles.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-semibold">Статей пока нет</p>
          <p className="text-sm mt-1">Создайте первую статью</p>
        </div>
      ) : (
        <div className="space-y-2">
          {articles.map((article) => (
            <div key={article.id} className="flex items-center justify-between p-4 rounded-xl border border-border bg-background hover:bg-accent/30 transition-colors">
              <div className="flex-1 min-w-0 mr-4">
                <h3 className="font-bold text-sm truncate">{article.title}</h3>
                <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                  <span>{article.authorName}</span>
                  <span>{formatDate(article.createdAt)}</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${article.published ? "bg-green-500/20 text-green-400" : "bg-yellow-500/20 text-yellow-400"}`}>
                    {article.published ? "Опубликовано" : "Черновик"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(article)}>
                  <Edit2 className="w-3.5 h-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => handleDelete(article.id)}>
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function UsersTab() {
  const [users, setUsers] = useState<any[]>([]);
  const [guests, setGuests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  const token = localStorage.getItem(ADMIN_TOKEN_KEY) || "";

  const ROLES = [
    { value: "user", label: "Пользователь" },
    { value: "moderator", label: "Модератор" },
    { value: "editor", label: "Редактор" },
    { value: "administrator", label: "Администратор" },
    { value: "owner", label: "Владелец" },
  ];

  const ROLE_COLORS: Record<string, string> = {
    user: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
    moderator: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
    editor: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    administrator: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
    owner: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
  };

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/admin/users", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Ошибка загрузки");
      const data = await res.json();
      setUsers(Array.isArray(data) ? data : data.users ?? []);
      setGuests(Array.isArray(data) ? [] : data.guests ?? []);
    } catch {
      toast({ title: "Ошибка", description: "Не удалось загрузить пользователей", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [token, toast]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const formatUserDate = (d: string) => {
    try {
      return new Date(d).toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "numeric" });
    } catch {
      return d;
    }
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[300px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-black tracking-tight">Пользователи</h2>
          <p className="text-sm text-muted-foreground mt-1">Зарегистрированных: {users.length} · Гостей: {guests.length}. Роли аккаунтов не влияют на доступ к панели.</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="text-left p-3 font-bold uppercase text-xs tracking-wider text-muted-foreground">ID</th>
              <th className="text-left p-3 font-bold uppercase text-xs tracking-wider text-muted-foreground">Пользователь</th>
              <th className="text-left p-3 font-bold uppercase text-xs tracking-wider text-muted-foreground">Email</th>
              <th className="text-left p-3 font-bold uppercase text-xs tracking-wider text-muted-foreground">Роль</th>
              <th className="text-left p-3 font-bold uppercase text-xs tracking-wider text-muted-foreground">Дата регистрации</th>
              <th className="text-left p-3 font-bold uppercase text-xs tracking-wider text-muted-foreground">Доступ к панели</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-b last:border-b-0 hover:bg-muted/30 transition-colors">
                <td className="p-3 font-mono text-xs text-muted-foreground">{user.id}</td>
                <td className="p-3">
                  <div className="flex items-center gap-3">
                    {user.avatarUrl ? (
                      <img src={user.avatarUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                        {(user.displayName || user.username || "?").charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="font-semibold">{user.displayName}</p>
                      <p className="text-xs text-muted-foreground">@{user.username}</p>
                    </div>
                  </div>
                </td>
                <td className="p-3 text-muted-foreground">{user.email || "—"}</td>
                <td className="p-3">
                  <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${ROLE_COLORS[user.role || "user"] || ROLE_COLORS.user}`}>
                    {ROLES.find(r => r.value === (user.role || "user"))?.label || user.role}
                  </span>
                </td>
                <td className="p-3 text-muted-foreground text-xs">{user.createdAt ? formatUserDate(user.createdAt) : "—"}</td>
                <td className="p-3 text-xs text-muted-foreground">Общий пароль панели</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="mt-8">
        <div className="mb-3">
          <h3 className="text-lg font-bold">Гости сайта</h3>
          <p className="text-sm text-muted-foreground">Учитываются только после согласия на cookies. IP-адрес в гостевых записях не сохраняется.</p>
        </div>
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="text-left p-3 font-bold uppercase text-xs tracking-wider text-muted-foreground">Гость</th>
                <th className="text-left p-3 font-bold uppercase text-xs tracking-wider text-muted-foreground">Первый визит</th>
                <th className="text-left p-3 font-bold uppercase text-xs tracking-wider text-muted-foreground">Последний визит</th>
                <th className="text-left p-3 font-bold uppercase text-xs tracking-wider text-muted-foreground">Последняя страница</th>
              </tr>
            </thead>
            <tbody>
              {guests.map((guest) => (
                <tr key={guest.visitorId} className="border-b last:border-b-0 hover:bg-muted/30">
                  <td className="p-3 font-semibold">{guest.displayName}</td>
                  <td className="p-3 text-muted-foreground text-xs">{guest.firstSeenAt ? formatUserDate(guest.firstSeenAt) : "—"}</td>
                  <td className="p-3 text-muted-foreground text-xs">{guest.lastSeenAt ? formatUserDate(guest.lastSeenAt) : "—"}</td>
                  <td className="p-3 text-muted-foreground text-xs break-all">{guest.lastPath || "—"}</td>
                </tr>
              ))}
              {guests.length === 0 && <tr><td className="p-4 text-center text-muted-foreground" colSpan={4}>Гостей с согласием пока нет.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ===================== VIDEOS TAB =====================
function VideosTab() {
  const { fetchWithToken } = useAdminFetch();
  const { toast } = useToast();
  const [videos, setVideos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadingFileName, setUploadingFileName] = useState("");
  const [uploadingFileSize, setUploadingFileSize] = useState(0);

  // Form state
  const [form, setForm] = useState({ title: "", description: "", videoUrl: "", thumbnailUrl: "", duration: "" });
  const [editingVideo, setEditingVideo] = useState<any | null>(null);

  // Playlist state
  const [playlists, setPlaylists] = useState<any[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<any | null>(null);
  const [playlistForm, setPlaylistForm] = useState({ name: "", description: "" });
  const [editingPlaylist, setEditingPlaylist] = useState<any | null>(null);
  const [showPlaylistForm, setShowPlaylistForm] = useState(false);
  const [showAddVideo, setShowAddVideo] = useState(false);

  const fetchVideos = async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/videos");
      if (res.ok) setVideos(await res.json());
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { fetchVideos(); }, []);
  // === Playlist Functions ===
  const fetchPlaylists = async () => {
    try {
      const res = await apiFetch("/api/video-playlists");
      if (res.ok) setPlaylists(await res.json());
    } catch {}
  };

  const fetchPlaylistDetails = async (id: number) => {
    try {
      const res = await apiFetch(`/api/video-playlists/${id}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedPlaylist(data);
      }
    } catch (err: any) {
      toast({ title: "Ошибка загрузки плейлиста", description: err.message, variant: "destructive" });
    }
  };

  useEffect(() => { fetchPlaylists(); }, []);

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlistForm.name.trim()) { toast({ title: "Введите название плейлиста", variant: "destructive" }); return; }
    try {
      await fetchWithToken("/api/video-playlists", { method: "POST", body: JSON.stringify(playlistForm) });
      toast({ title: "Плейлист создан" });
      setPlaylistForm({ name: "", description: "" });
      setShowPlaylistForm(false);
      fetchPlaylists();
    } catch (err: any) {
      toast({ title: "Ошибка", description: err.message, variant: "destructive" });
    }
  };

  const handleUpdatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlaylist) return;
    try {
      await fetchWithToken(`/api/video-playlists/${editingPlaylist.id}`, {
        method: "PUT",
        body: JSON.stringify({ name: editingPlaylist.name, description: editingPlaylist.description })
      });
      toast({ title: "Плейлист обновлён" });
      setEditingPlaylist(null);
      fetchPlaylists();
      if (selectedPlaylist?.id === editingPlaylist.id) fetchPlaylistDetails(editingPlaylist.id);
    } catch (err: any) {
      toast({ title: "Ошибка", description: err.message, variant: "destructive" });
    }
  };

  const handleDeletePlaylist = async (id: number) => {
    if (!confirm("Удалить плейлист? Видео из него не будут удалены.")) return;
    try {
      await fetchWithToken(`/api/video-playlists/${id}`, { method: "DELETE" });
      toast({ title: "Плейлист удалён" });
      if (selectedPlaylist?.id === id) setSelectedPlaylist(null);
      fetchPlaylists();
    } catch (err: any) {
      toast({ title: "Ошибка", description: err.message, variant: "destructive" });
    }
  };

  const handleAddVideoToPlaylist = async (videoId: number) => {
    if (!selectedPlaylist) return;
    const maxSort = selectedPlaylist.videos?.length ? Math.max(...selectedPlaylist.videos.map((v: any) => v.sortOrder ?? 0)) + 1 : 0;
    try {
      await fetchWithToken("/api/video-playlist-items", {
        method: "POST",
        body: JSON.stringify({ playlistId: selectedPlaylist.id, videoId, sortOrder: maxSort })
      });
      toast({ title: "Видео добавлено в плейлист" });
      setShowAddVideo(false);
      fetchPlaylistDetails(selectedPlaylist.id);
    } catch (err: any) {
      toast({ title: "Ошибка", description: err.message, variant: "destructive" });
    }
  };

  const handleRemoveItem = async (itemId: number) => {
    if (!selectedPlaylist) return;
    try {
      await fetchWithToken(`/api/video-playlist-items/${itemId}`, { method: "DELETE" });
      toast({ title: "Видео удалено из плейлиста" });
      fetchPlaylistDetails(selectedPlaylist.id);
    } catch (err: any) {
      toast({ title: "Ошибка", description: err.message, variant: "destructive" });
    }
  };

  const handleMoveItem = async (index: number, direction: "up" | "down") => {
    if (!selectedPlaylist?.videos) return;
    const items = [...selectedPlaylist.videos];
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    [items[index], items[targetIndex]] = [items[targetIndex], items[index]];
    const newItemIds = items.map((it: any) => it.id);
    // Optimistic UI update
    setSelectedPlaylist({ ...selectedPlaylist, videos: items });
    try {
      await fetchWithToken(`/api/video-playlists/${selectedPlaylist.id}/reorder`, {
        method: "PUT",
        body: JSON.stringify({ itemIds: newItemIds })
      });
    } catch (err: any) {
      toast({ title: "Ошибка сортировки", description: err.message, variant: "destructive" });
      fetchPlaylistDetails(selectedPlaylist.id);
    }
  };


  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: "create" | "edit") => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ["video/mp4", "video/webm"];
    if (!allowed.includes(file.type)) {
      toast({ title: "Ошибка", description: "Поддерживаются только MP4 и WebM", variant: "destructive" });
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast({ title: "Ошибка", description: "Максимальный размер — 5 ГБ", variant: "destructive" });
      return;
    }
    setIsUploading(true);
    setUploadingFileName(file.name);
    setUploadingFileSize(file.size);
    setUploadProgress(10);
    try {
      const xhr = new XMLHttpRequest();
      const url = await new Promise<string>((resolve, reject) => {
        xhr.upload.onprogress = (ev) => { if (ev.lengthComputable) setUploadProgress(Math.round((ev.loaded / ev.total) * 90) + 5); };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            const data = JSON.parse(xhr.responseText);
            resolve(data.url);
          } else { reject(new Error("Ошибка загрузки")); }
        };
        xhr.onerror = () => reject(new Error("Сетевая ошибка"));
        xhr.open("POST", `/api/upload?name=${encodeURIComponent(file.name)}`);
        xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
        const authorization = getUploadAuthorization();
        if (authorization) xhr.setRequestHeader("Authorization", authorization);
        xhr.send(file);
      });
      setUploadProgress(100);
      if (target === "create") setForm(f => ({ ...f, videoUrl: url }));
      else if (editingVideo) setEditingVideo((v: any) => ({ ...v, videoUrl: url }));
      toast({ title: "Видео загружено" });
    } catch (err: any) {
      toast({ title: "Ошибка загрузки", description: err.message, variant: "destructive" });
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
      setUploadingFileName("");
      setUploadingFileSize(0);
    }
  };

  const handleThumbnailUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: "create" | "edit") => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const authorization = getUploadAuthorization();
      const res = await apiFetch(`/api/upload?name=${encodeURIComponent(file.name)}`, {
        method: "POST",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          ...(authorization ? { Authorization: authorization } : {}),
        },
        body: file,
      });
      if (!res.ok) throw new Error("Ошибка загрузки обложки");
      const data = await res.json();
      if (target === "create") setForm(f => ({ ...f, thumbnailUrl: data.url }));
      else if (editingVideo) setEditingVideo((v: any) => ({ ...v, thumbnailUrl: data.url }));
      toast({ title: "Обложка загружена" });
    } catch (err: any) {
      toast({ title: "Ошибка", description: err.message, variant: "destructive" });
    } finally { setIsUploading(false); }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title || !form.videoUrl) { toast({ title: "Заполните название и загрузите видео", variant: "destructive" }); return; }
    setSubmitting(true);
    try {
      await fetchWithToken("/api/videos", { method: "POST", body: JSON.stringify(form) });
      toast({ title: "Видео опубликовано" });
      setForm({ title: "", description: "", videoUrl: "", thumbnailUrl: "", duration: "" });
      setShowForm(false);
      fetchVideos();
    } catch (err: any) {
      toast({ title: "Ошибка", description: err.message, variant: "destructive" });
    } finally { setSubmitting(false); }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVideo) return;
    setSubmitting(true);
    try {
      await fetchWithToken(`/api/videos/${editingVideo.id}`, {
        method: "PUT",
        body: JSON.stringify({ title: editingVideo.title, description: editingVideo.description, videoUrl: editingVideo.videoUrl, thumbnailUrl: editingVideo.thumbnailUrl, duration: editingVideo.duration })
      });
      toast({ title: "Видео обновлено" });
      setEditingVideo(null);
      fetchVideos();
    } catch (err: any) {
      toast({ title: "Ошибка", description: err.message, variant: "destructive" });
    } finally { setSubmitting(false); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Удалить видео? Это действие необратимо.")) return;
    try {
      await fetchWithToken(`/api/videos/${id}`, { method: "DELETE" });
      toast({ title: "Видео удалено" });
      fetchVideos();
    } catch (err: any) {
      toast({ title: "Ошибка", description: err.message, variant: "destructive" });
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " КБ";
    return (bytes / 1024 / 1024).toFixed(1) + " МБ";
  };

  if (loading) return <div className="p-8 text-center text-muted-foreground">Загрузка видео...</div>;

  return (
    <div className="flex flex-col">

      {/* Upload overlay */}
      {isUploading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-card border rounded-2xl shadow-2xl p-8 max-w-md w-full mx-4 flex flex-col items-center gap-5">
            <div className="relative w-16 h-16">
              <svg className="w-16 h-16 animate-spin" viewBox="0 0 64 64" fill="none">
                <circle cx="32" cy="32" r="28" stroke="currentColor" strokeWidth="4" className="text-muted/30" />
                <circle cx="32" cy="32" r="28" stroke="currentColor" strokeWidth="4" strokeDasharray={`${uploadProgress * 1.76} 176`} strokeLinecap="round" className="text-primary transition-all duration-300" style={{ transformOrigin: 'center', transform: 'rotate(-90deg)' }} />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-sm font-bold">{uploadProgress}%</span>
            </div>
            <div className="text-center space-y-1">
              <p className="font-bold text-sm uppercase tracking-wider">Загрузка видео…</p>
              {uploadingFileName && <p className="text-xs text-muted-foreground truncate max-w-[280px]">{uploadingFileName}</p>}
              {uploadingFileSize > 0 && <p className="text-xs text-muted-foreground">{formatSize(uploadingFileSize)}</p>}
            </div>
            <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
              <div className="bg-primary h-full transition-all duration-300 rounded-full" style={{ width: `${uploadProgress}%` }} />
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="p-6 border-b bg-secondary/30 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold uppercase tracking-tight">Видео</h2>
          <p className="text-xs text-muted-foreground mt-1">Загрузка и управление видеоматериалами</p>
        </div>
        <Button onClick={() => { setShowForm(!showForm); setEditingVideo(null); }} className="uppercase font-bold tracking-wider text-xs rounded-full gap-1">
          <Plus className="w-3.5 h-3.5" /> Добавить видео
        </Button>
      </div>

      {/* Upload instructions */}
      <div className="mx-6 mt-4 p-4 bg-blue-500/5 border border-blue-500/20 rounded-xl text-xs text-muted-foreground space-y-1">
        <p className="font-bold text-foreground text-sm mb-1">📹 Порядок загрузки видео:</p>
        <p>1. Нажмите «Добавить видео» → откроется форма создания.</p>
        <p>2. Введите название, описание и длительность видео.</p>
        <p>3. Нажмите «Выбрать видеофайл» и выберите MP4 или WebM (до 500 МБ).</p>
        <p>4. Дождитесь завершения загрузки — индикатор покажет прогресс.</p>
        <p>5. (Опционально) Загрузите обложку — изображение для превью.</p>
        <p>6. Нажмите «Опубликовать» — видео появится на публичной странице /videos.</p>
      </div>

      {/* Create form */}
      {showForm && (
        <form onSubmit={handleCreate} className="p-6 border-b space-y-4 bg-card">
          <h3 className="text-sm font-bold uppercase tracking-wider">Новое видео</h3>
          <Input placeholder="Название видео *" value={form.title} onChange={e => setForm({...form, title: e.target.value})} required />
          <Textarea placeholder="Описание" value={form.description} onChange={e => setForm({...form, description: e.target.value})} rows={3} className="resize-y text-sm" />
          <Input placeholder="Длительность (напр. 12:34)" value={form.duration} onChange={e => setForm({...form, duration: e.target.value})} />

          {/* Video file upload */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Видеофайл (MP4/WebM, до 500 МБ) *</label>
            <input type="file" accept="video/mp4,video/webm" onChange={e => handleVideoUpload(e, "create")} disabled={isUploading} className="block w-full text-sm file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 file:cursor-pointer file:uppercase file:tracking-wider" />
            {isUploading && uploadProgress > 0 && (
              <div className="w-full bg-secondary rounded-full h-2 overflow-hidden">
                <div className="bg-primary h-full transition-all duration-300 rounded-full" style={{ width: `${uploadProgress}%` }} />
              </div>
            )}
            {form.videoUrl && <p className="text-xs text-green-500 font-semibold">✓ Видео загружено: {form.videoUrl}</p>}
          </div>

          {/* Thumbnail upload */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Обложка (необязательно)</label>
            <input type="file" accept="image/*" onChange={e => handleThumbnailUpload(e, "create")} disabled={isUploading} className="block w-full text-sm file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-secondary file:text-foreground hover:file:bg-secondary/80 file:cursor-pointer file:uppercase file:tracking-wider" />
            {form.thumbnailUrl && (
              <div className="flex items-center gap-2">
                <img src={form.thumbnailUrl} alt="Превью" className="w-20 h-14 rounded object-cover border" />
                <p className="text-xs text-green-500 font-semibold">✓ Обложка загружена</p>
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="submit" disabled={submitting || isUploading || !form.videoUrl} className="uppercase font-bold tracking-wider text-xs rounded-full">
              {submitting ? "Публикация..." : "Опубликовать"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => { setShowForm(false); setForm({ title: "", description: "", videoUrl: "", thumbnailUrl: "", duration: "" }); }} className="text-xs">
              Отмена
            </Button>
          </div>
        </form>
      )}

      {/* Edit form */}
      {editingVideo && (
        <form onSubmit={handleUpdate} className="p-6 border-b space-y-4 bg-amber-500/5">
          <h3 className="text-sm font-bold uppercase tracking-wider text-amber-600">Редактирование видео #{editingVideo.id}</h3>
          <Input placeholder="Название *" value={editingVideo.title} onChange={e => setEditingVideo({...editingVideo, title: e.target.value})} required />
          <Textarea placeholder="Описание" value={editingVideo.description || ""} onChange={e => setEditingVideo({...editingVideo, description: e.target.value})} rows={3} className="resize-y text-sm" />
          <Input placeholder="Длительность" value={editingVideo.duration || ""} onChange={e => setEditingVideo({...editingVideo, duration: e.target.value})} />

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Заменить видеофайл</label>
            <input type="file" accept="video/mp4,video/webm" onChange={e => handleVideoUpload(e, "edit")} disabled={isUploading} className="block w-full text-sm file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 file:cursor-pointer file:uppercase file:tracking-wider" />
            {isUploading && uploadProgress > 0 && (
              <div className="w-full bg-secondary rounded-full h-2 overflow-hidden">
                <div className="bg-primary h-full transition-all duration-300 rounded-full" style={{ width: `${uploadProgress}%` }} />
              </div>
            )}
            {editingVideo.videoUrl && <p className="text-xs text-green-500 font-semibold">✓ {editingVideo.videoUrl}</p>}
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Заменить обложку</label>
            <input type="file" accept="image/*" onChange={e => handleThumbnailUpload(e, "edit")} disabled={isUploading} className="block w-full text-sm file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-secondary file:text-foreground hover:file:bg-secondary/80 file:cursor-pointer file:uppercase file:tracking-wider" />
            {editingVideo.thumbnailUrl && (
              <div className="flex items-center gap-2">
                <img src={editingVideo.thumbnailUrl} alt="Превью" className="w-20 h-14 rounded object-cover border" />
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <Button type="submit" disabled={submitting || isUploading} className="uppercase font-bold tracking-wider text-xs rounded-full bg-amber-500 hover:bg-amber-600">
              {submitting ? "Сохранение..." : "Сохранить изменения"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditingVideo(null)} className="text-xs">Отмена</Button>
          </div>
        </form>
      )}

      {/* Videos list */}
      {videos.length === 0 ? (
        <div className="p-12 text-center">
          <Film className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">Видео пока нет. Нажмите «Добавить видео» для загрузки.</p>
        </div>
      ) : (
        <div className="divide-y">
          {videos.map(v => (
            <div key={v.id} className="p-4 flex gap-4 items-start hover:bg-secondary/20 transition-colors">
              {v.thumbnailUrl ? (
                <img src={v.thumbnailUrl} alt={v.title} className="w-28 h-20 rounded-lg object-cover border shrink-0" />
              ) : (
                <div className="w-28 h-20 rounded-lg bg-secondary/50 border flex items-center justify-center shrink-0">
                  <Film className="w-8 h-8 text-muted-foreground/30" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-sm truncate">{v.title}</h3>
                {v.description && <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{v.description}</p>}
                <div className="flex items-center gap-3 mt-1.5 text-[10px] text-muted-foreground">
                  {v.duration && <span>⏱ {v.duration}</span>}
                  {v.createdAt && <span>{new Date(v.createdAt).toLocaleDateString("ru-RU")}</span>}
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <Button size="sm" variant="ghost" onClick={() => { setEditingVideo(v); setShowForm(false); }} className="h-8 w-8 p-0">
                  <Edit2 className="w-3.5 h-3.5" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => handleDelete(v.id)} className="h-8 w-8 p-0 text-red-500 hover:text-red-600 hover:bg-red-500/10">
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ======== PLAYLISTS SECTION ======== */}
      <div className="border-t mt-2">
        <div className="p-6 border-b bg-secondary/30 flex justify-between items-center">
          <div>
            <h2 className="text-xl font-bold uppercase tracking-tight flex items-center gap-2">
              <ListVideo className="w-5 h-5" /> Плейлисты
            </h2>
            <p className="text-xs text-muted-foreground mt-1">Группировка и порядок воспроизведения видео</p>
          </div>
          <Button onClick={() => { setShowPlaylistForm(!showPlaylistForm); setEditingPlaylist(null); }} className="uppercase font-bold tracking-wider text-xs rounded-full gap-1">
            <Plus className="w-3.5 h-3.5" /> Новый плейлист
          </Button>
        </div>

        {/* Create playlist form */}
        {showPlaylistForm && (
          <form onSubmit={handleCreatePlaylist} className="p-6 border-b space-y-4 bg-card">
            <h3 className="text-sm font-bold uppercase tracking-wider">Новый плейлист</h3>
            <Input placeholder="Название плейлиста *" value={playlistForm.name} onChange={e => setPlaylistForm({...playlistForm, name: e.target.value})} required />
            <Textarea placeholder="Описание (необязательно)" value={playlistForm.description} onChange={e => setPlaylistForm({...playlistForm, description: e.target.value})} rows={2} className="resize-y text-sm" />
            <div className="flex gap-3">
              <Button type="submit" className="uppercase font-bold tracking-wider text-xs rounded-full">Создать</Button>
              <Button type="button" variant="ghost" onClick={() => setShowPlaylistForm(false)} className="text-xs">Отмена</Button>
            </div>
          </form>
        )}

        {/* Edit playlist form */}
        {editingPlaylist && (
          <form onSubmit={handleUpdatePlaylist} className="p-6 border-b space-y-4 bg-amber-500/5">
            <h3 className="text-sm font-bold uppercase tracking-wider text-amber-600">Редактирование плейлиста #{editingPlaylist.id}</h3>
            <Input placeholder="Название *" value={editingPlaylist.name} onChange={e => setEditingPlaylist({...editingPlaylist, name: e.target.value})} required />
            <Textarea placeholder="Описание" value={editingPlaylist.description || ""} onChange={e => setEditingPlaylist({...editingPlaylist, description: e.target.value})} rows={2} className="resize-y text-sm" />
            <div className="flex gap-3">
              <Button type="submit" className="uppercase font-bold tracking-wider text-xs rounded-full bg-amber-500 hover:bg-amber-600">Сохранить</Button>
              <Button type="button" variant="ghost" onClick={() => setEditingPlaylist(null)} className="text-xs">Отмена</Button>
            </div>
          </form>
        )}

        {/* Playlists list */}
        {playlists.length === 0 ? (
          <div className="p-8 text-center">
            <ListVideo className="w-10 h-10 text-muted-foreground/30 mx-auto mb-2" />
            <p className="text-muted-foreground text-sm">Плейлистов нет. Создайте первый.</p>
          </div>
        ) : (
          <div className="divide-y">
            {playlists.map(pl => (
              <div
                key={pl.id}
                className={`p-4 flex items-center gap-3 cursor-pointer transition-colors ${selectedPlaylist?.id === pl.id ? "bg-primary/5 border-l-2 border-l-primary" : "hover:bg-secondary/20"}`}
                onClick={() => fetchPlaylistDetails(pl.id)}
              >
                <ListVideo className="w-5 h-5 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-sm truncate">{pl.name}</h4>
                  {pl.description && <p className="text-xs text-muted-foreground truncate">{pl.description}</p>}
                </div>
                <div className="flex gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                  <Button size="sm" variant="ghost" onClick={() => { setEditingPlaylist(pl); setShowPlaylistForm(false); }} className="h-8 w-8 p-0">
                    <Edit2 className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => handleDeletePlaylist(pl.id)} className="h-8 w-8 p-0 text-red-500 hover:text-red-600 hover:bg-red-500/10">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Selected playlist detail */}
        {selectedPlaylist && (
          <div className="border-t">
            <div className="p-4 bg-secondary/10 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-sm">{selectedPlaylist.name}</h3>
                <p className="text-xs text-muted-foreground">{selectedPlaylist.videos?.length || 0} видео в плейлисте</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setShowAddVideo(true)} className="uppercase font-bold tracking-wider text-[10px] rounded-full gap-1 h-8">
                  <Plus className="w-3 h-3" /> Добавить видео
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelectedPlaylist(null)} className="h-8 w-8 p-0">
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Add video picker */}
            {showAddVideo && (
              <div className="p-4 border-b bg-blue-500/5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Выберите видео для добавления:</h4>
                {videos.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Нет доступных видео. Сначала загрузите видео.</p>
                ) : (
                  <div className="max-h-60 overflow-y-auto divide-y rounded border bg-background">
                    {videos.filter(v => !selectedPlaylist.videos?.some((pv: any) => pv.videoId === v.id)).map(v => (
                      <div key={v.id} className="p-3 flex items-center gap-3 hover:bg-secondary/20 cursor-pointer transition-colors" onClick={() => handleAddVideoToPlaylist(v.id)}>
                        {v.thumbnailUrl ? (
                          <img src={v.thumbnailUrl} alt="" className="w-16 h-11 rounded object-cover border shrink-0" />
                        ) : (
                          <div className="w-16 h-11 rounded bg-secondary/50 border flex items-center justify-center shrink-0">
                            <Film className="w-4 h-4 text-muted-foreground/40" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{v.title}</p>
                          {v.duration && <span className="text-[10px] text-muted-foreground">⏱ {v.duration}</span>}
                        </div>
                        <Plus className="w-4 h-4 text-primary shrink-0" />
                      </div>
                    ))}
                    {videos.filter(v => !selectedPlaylist.videos?.some((pv: any) => pv.videoId === v.id)).length === 0 && (
                      <p className="p-3 text-xs text-muted-foreground text-center">Все видео уже добавлены в плейлист.</p>
                    )}
                  </div>
                )}
                <Button size="sm" variant="ghost" onClick={() => setShowAddVideo(false)} className="text-xs">Закрыть</Button>
              </div>
            )}

            {/* Playlist items with reorder */}
            {selectedPlaylist.videos?.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-muted-foreground text-sm">Плейлист пуст. Добавьте видео.</p>
              </div>
            ) : (
              <div className="divide-y">
                {selectedPlaylist.videos?.map((item: any, idx: number) => (
                  <div key={item.id} className="p-3 flex items-center gap-3 hover:bg-secondary/10 transition-colors">
                    <span className="text-xs font-bold text-muted-foreground w-6 text-center shrink-0">{idx + 1}</span>
                    {item.thumbnailUrl ? (
                      <img src={item.thumbnailUrl} alt="" className="w-16 h-11 rounded object-cover border shrink-0" />
                    ) : (
                      <div className="w-16 h-11 rounded bg-secondary/50 border flex items-center justify-center shrink-0">
                        <Film className="w-4 h-4 text-muted-foreground/40" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{item.title}</p>
                      {item.duration && <span className="text-[10px] text-muted-foreground">⏱ {item.duration}</span>}
                    </div>
                    <div className="flex gap-0.5 shrink-0">
                      <Button size="sm" variant="ghost" disabled={idx === 0} onClick={() => handleMoveItem(idx, "up")} className="h-7 w-7 p-0">
                        <ChevronUp className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" disabled={idx === selectedPlaylist.videos.length - 1} onClick={() => handleMoveItem(idx, "down")} className="h-7 w-7 p-0">
                        <ChevronDown className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleRemoveItem(item.id)} className="h-7 w-7 p-0 text-red-500 hover:text-red-600 hover:bg-red-500/10">
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function AfishaTab() {
  const { fetchWithToken } = useAdminFetch();
  const { toast } = useToast();
  const { uploadFile, isUploading, progress } = useUpload();

  const [events, setEvents] = useState<any[]>([]);
  const [cities, setCities] = useState<{ slug: string; name: string }[]>([]);
  const [categories, setCategories] = useState<{ slug: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [filterCity, setFilterCity] = useState("");

  const emptyForm = {
    title: "", description: "", bodyText: "", imageUrl: "",
    dateStart: "", dateEnd: "", placeName: "", placeAddress: "",
    citySlug: "kms", category: "", price: "", url: "",
    isFree: false, ageRestriction: "", isPublished: true,
  };
  const [form, setForm] = useState(emptyForm);

  const loadEvents = async () => {
    setLoading(true);
    try {
      const qs = filterCity ? `?city=${filterCity}` : "";
      const data = await fetchWithToken<any[]>(`/api/afisha/admin/events${qs}`);
      setEvents(Array.isArray(data) ? data : []);
    } catch { toast({ title: "Ошибка загрузки событий", variant: "destructive" }); }
    finally { setLoading(false); }
  };

  const loadMeta = async () => {
    try {
      const [c, cat] = await Promise.all([
        apiFetch("/api/afisha/cities").then(r => r.json()),
        apiFetch("/api/afisha/categories").then(r => r.json()),
      ]);
      setCities(c); setCategories(cat);
    } catch {}
  };

  useEffect(() => { loadMeta(); }, []);
  useEffect(() => { loadEvents(); }, [filterCity]);

  const handleUpload = async (files: FileList | null) => {
    if (!files?.[0]) return;
    const res = await uploadFile(files[0]);
    if (res) setForm(prev => ({ ...prev, imageUrl: `/api/storage${res.objectPath}` }));
  };

  const openCreate = () => { setEditing(null); setForm(emptyForm); setShowForm(true); };

  const fmtLocal = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    const off = d.getTimezoneOffset();
    const local = new Date(d.getTime() - off * 60000);
    return local.toISOString().slice(0, 16);
  };

  const openEdit = (ev: any) => {
    setEditing(ev);
    setForm({
      title: ev.title || "",
      description: ev.description || "",
      bodyText: ev.bodyText || "",
      imageUrl: ev.imageUrl || "",
      dateStart: fmtLocal(ev.dateStart),
      dateEnd: fmtLocal(ev.dateEnd),
      placeName: ev.placeName || "",
      placeAddress: ev.placeAddress || "",
      citySlug: ev.citySlug || "kms",
      category: ev.category || "",
      price: ev.price || "",
      url: ev.url || "",
      isFree: ev.isFree || false,
      ageRestriction: ev.ageRestriction || "",
      isPublished: ev.isPublished ?? true,
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.title.trim() || !form.dateStart) {
      toast({ title: "Заполните название и дату начала", variant: "destructive" }); return;
    }
    setSaving(true);
    try {
      if (editing) {
        await fetchWithToken(`/api/afisha/admin/events/${editing.id}`, {
          method: "PUT", body: JSON.stringify(form),
        });
        toast({ title: "Событие обновлено" });
      } else {
        await fetchWithToken("/api/afisha/admin/events", {
          method: "POST", body: JSON.stringify(form),
        });
        toast({ title: "Событие создано" });
      }
      setShowForm(false); setEditing(null); setForm(emptyForm);
      await loadEvents();
    } catch { toast({ title: "Ошибка сохранения", variant: "destructive" }); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Удалить событие?")) return;
    try {
      await fetchWithToken(`/api/afisha/admin/events/${id}`, { method: "DELETE" });
      toast({ title: "Событие удалено" });
      await loadEvents();
    } catch { toast({ title: "Ошибка удаления", variant: "destructive" }); }
  };

  const togglePublish = async (ev: any) => {
    try {
      await fetchWithToken(`/api/afisha/admin/events/${ev.id}`, {
        method: "PUT", body: JSON.stringify({ isPublished: !ev.isPublished }),
      });
      toast({ title: ev.isPublished ? "Снято с публикации" : "Опубликовано" });
      await loadEvents();
    } catch { toast({ title: "Ошибка", variant: "destructive" }); }
  };

  const filtered = events.filter(e =>
    e.title?.toLowerCase().includes(search.toLowerCase())
  );

  const fmtDate = (d: string | null) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  const cityName = (slug: string) => cities.find(c => c.slug === slug)?.name || slug;
  const catName = (slug: string) => categories.find(c => c.slug === slug)?.name || slug;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h2 className="text-xl font-bold">Управление Афишей</h2>
        <Button onClick={openCreate}><Plus className="w-4 h-4 mr-2" />Новое событие</Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <Input placeholder="Поиск по названию..." value={search} onChange={e => setSearch(e.target.value)} className="max-w-xs" />
        <select value={filterCity} onChange={e => setFilterCity(e.target.value)} className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm">
          <option value="">Все города</option>
          {cities.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
      </div>

      {/* Form */}
      {showForm && (
        <div className="border rounded-xl p-6 bg-muted/30 space-y-4">
          <h3 className="font-semibold text-lg">{editing ? "Редактирование события" : "Новое событие"}</h3>

          <div>
            <label className="text-xs font-medium text-muted-foreground">Название *</label>
            <Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Название события" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Город</label>
              <select value={form.citySlug} onChange={e => setForm({ ...form, citySlug: e.target.value })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                {cities.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Категория</label>
              <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="">Без категории</option>
                {categories.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Дата начала *</label>
              <Input type="datetime-local" value={form.dateStart} onChange={e => setForm({ ...form, dateStart: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Дата окончания</label>
              <Input type="datetime-local" value={form.dateEnd} onChange={e => setForm({ ...form, dateEnd: e.target.value })} />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground">Краткое описание</label>
            <Textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={2} placeholder="Краткое описание для карточки" />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground">Подробное описание (body)</label>
            <Textarea value={form.bodyText} onChange={e => setForm({ ...form, bodyText: e.target.value })} rows={5} className="resize-y font-mono text-sm" placeholder="Полный текст для страницы события" />
          </div>

          {/* Image */}
          <div>
            <label className="text-xs font-medium text-muted-foreground">Изображение</label>
            <div className="flex items-center gap-3 mt-1">
              <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-md border text-sm hover:bg-accent transition-colors">
                <Upload className="w-4 h-4" />
                {isUploading ? `${progress}%` : "Загрузить"}
                <input type="file" accept="image/*" className="hidden" onChange={e => handleUpload(e.target.files)} disabled={isUploading} />
              </label>
              {form.imageUrl && (
                <Button variant="ghost" size="sm" onClick={() => setForm({ ...form, imageUrl: "" })}><X className="w-4 h-4 mr-1" />Удалить фото</Button>
              )}
            </div>
            {form.imageUrl && <img src={form.imageUrl} alt="" className="mt-2 rounded-lg max-h-40 object-cover" />}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Место</label>
              <Input value={form.placeName} onChange={e => setForm({ ...form, placeName: e.target.value })} placeholder="Название площадки" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Адрес</label>
              <Input value={form.placeAddress} onChange={e => setForm({ ...form, placeAddress: e.target.value })} placeholder="Адрес" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Цена</label>
              <Input value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} placeholder="от 500 ₽" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Возрастное ограничение</label>
              <Input value={form.ageRestriction} onChange={e => setForm({ ...form, ageRestriction: e.target.value })} placeholder="12+" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Ссылка (Telegram-пост / сайт)</label>
              <Input value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="https://t.me/..." />
            </div>
          </div>

          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={form.isFree} onChange={e => setForm({ ...form, isFree: e.target.checked })} className="rounded" />
              Бесплатно
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={form.isPublished} onChange={e => setForm({ ...form, isPublished: e.target.checked })} className="rounded" />
              Опубликовано
            </label>
          </div>

          <div className="flex gap-3 pt-2">
            <Button onClick={handleSave} disabled={saving}>{saving ? "Сохранение..." : editing ? "Сохранить" : "Создать"}</Button>
            <Button variant="outline" onClick={() => { setShowForm(false); setEditing(null); }}>Отмена</Button>
          </div>
        </div>
      )}

      {/* List */}
      {loading ? (
        <p className="text-muted-foreground text-sm py-8 text-center">Загрузка...</p>
      ) : filtered.length === 0 ? (
        <p className="text-muted-foreground text-sm py-8 text-center">Нет событий</p>
      ) : (
        <div className="space-y-3">
          {filtered.map(ev => (
            <div key={ev.id} className="border rounded-xl p-4 flex gap-4 items-start bg-background">
              {ev.imageUrl && (
                <img src={ev.imageUrl} alt="" className="w-20 h-20 rounded-lg object-cover flex-shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-semibold truncate">{ev.title}</h4>
                  {!ev.isPublished && (
                    <span className="text-[10px] bg-yellow-500/20 text-yellow-600 px-2 py-0.5 rounded-full font-medium">Черновик</span>
                  )}
                  {ev.category && (
                    <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full">{catName(ev.category)}</span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {cityName(ev.citySlug)} · {fmtDate(ev.dateStart)}{ev.dateEnd ? ` — ${fmtDate(ev.dateEnd)}` : ""}
                </p>
                {ev.placeName && <p className="text-xs text-muted-foreground">{ev.placeName}{ev.placeAddress ? `, ${ev.placeAddress}` : ""}</p>}
                {ev.price && <p className="text-xs mt-0.5">{ev.isFree ? "Бесплатно" : ev.price}</p>}
                {ev.url && <a href={ev.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-500 hover:underline truncate block mt-0.5">{ev.url}</a>}
              </div>
              <div className="flex flex-col gap-1 flex-shrink-0">
                <Button size="sm" variant="outline" onClick={() => openEdit(ev)}><Edit2 className="w-3 h-3 mr-1" />Ред.</Button>
                <Button size="sm" variant="ghost" onClick={() => togglePublish(ev)}>
                  {ev.isPublished ? "Скрыть" : "Опубл."}
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => handleDelete(ev.id)}>
                  <Trash2 className="w-3 h-3 mr-1" />Удалить
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
