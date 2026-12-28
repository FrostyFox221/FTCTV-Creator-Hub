import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { useLocation } from "wouter";
import { useUserAuth } from "@/hooks/use-user-auth";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-url";

const ACCOUNT_ONLY_PATHS = ["/profile", "/login", "/register", "/admin"];

export function SavePageButton({ className = "" }: { className?: string }) {
  const [location, navigate] = useLocation();
  const { session } = useUserAuth();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSaved(false);
    setSaving(false);
  }, [location, session?.token]);

  if (!session || ACCOUNT_ONLY_PATHS.some((path) => location === path || location.startsWith(`${path}/`))) return null;

  const handleSave = async () => {
    if (saving || saved) return;
    setSaving(true);
    try {
      const title = document.querySelector("main h1")?.textContent?.trim() || document.title || "Материал FTCTV";
      const url = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const response = await apiFetch("/api/account/saved", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` },
        body: JSON.stringify({ title, url }),
      });
      const raw = await response.text();
      const contentType = response.headers.get("content-type") || "";
      let data: { message?: string; alreadySaved?: boolean } = {};
      if (contentType.includes("application/json")) {
        try { data = JSON.parse(raw); } catch { throw new Error("Сервер вернул повреждённый JSON."); }
      } else if (response.ok) {
        throw new Error("Сервер вернул не JSON. Проверьте, что CDN пропускает POST к /api/account/saved.");
      }

      if (response.status === 401) {
        toast({ title: "Сессия завершилась", description: "Войдите в аккаунт снова, чтобы сохранять материалы." });
        navigate("/login");
        return;
      }
      if (!response.ok) {
        if ((response.status === 403 || response.status === 405) && !contentType.includes("application/json")) {
          throw new Error(`Запрос сохранения отклонён (HTTP ${response.status}). Проверьте правило CDN для POST /api/account/saved.`);
        }
        throw new Error(data.message || `Не удалось сохранить страницу (HTTP ${response.status}).`);
      }

      setSaved(true);
      toast({ title: data.alreadySaved ? "Уже в сохранённом" : "Добавлено в сохранённое" });
    } catch (error) {
      toast({
        title: "Не получилось сохранить",
        description: error instanceof Error ? error.message : "Попробуйте ещё раз.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleSave}
      disabled={saving || saved}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-transparent text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted hover:text-primary disabled:cursor-default disabled:opacity-70 ${className}`}
      aria-label={saved ? "Страница сохранена" : "Сохранить эту страницу"}
      title={saving ? "Сохраняю…" : saved ? "Сохранено в личном кабинете" : "Сохранить в личный кабинет"}
    >
      {saved ? <BookmarkCheck className="h-4 w-4 text-primary" /> : <Bookmark className={`h-4 w-4 ${saving ? "animate-pulse" : ""}`} />}
      <span className="sr-only">{saved ? "Сохранено" : saving ? "Сохраняю" : "Сохранить"}</span>
    </button>
  );
}
