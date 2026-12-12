import { useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { useLocation } from "wouter";
import { useUserAuth } from "@/hooks/use-user-auth";
import { useToast } from "@/hooks/use-toast";

const ACCOUNT_ONLY_PATHS = ["/profile", "/login", "/register", "/admin"];

export function SavePageButton({ cookieBannerVisible = false }: { cookieBannerVisible?: boolean }) {
  const [location, navigate] = useLocation();
  const { session } = useUserAuth();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  if (cookieBannerVisible || !session || ACCOUNT_ONLY_PATHS.some((path) => location === path || location.startsWith(`${path}/`))) {
    return null;
  }

  const handleSave = async () => {
    if (saving || saved) return;
    setSaving(true);
    try {
      const heading = document.querySelector("main h1")?.textContent?.trim();
      const title = heading || document.title || "Материал FTCTV";
      const url = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const response = await fetch("/api/account/saved", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ title, url }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        toast({ title: "Сессия завершилась", description: "Войдите в аккаунт снова, чтобы сохранять материалы." });
        navigate("/login");
        return;
      }
      if (!response.ok) throw new Error(data.message || "Не удалось сохранить страницу.");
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
      className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 inline-flex min-h-11 items-center gap-2 rounded-full border border-primary/20 bg-card/95 px-4 py-3 text-sm font-bold text-foreground shadow-xl backdrop-blur transition hover:-translate-y-0.5 hover:border-primary/50 hover:text-primary disabled:cursor-default disabled:opacity-80 sm:right-6 sm:bottom-24"
      aria-label={saved ? "Страница сохранена" : "Сохранить эту страницу"}
      title={saved ? "Сохранено в личном кабинете" : "Сохранить эту страницу в личном кабинете"}
    >
      {saved ? <BookmarkCheck className="h-4 w-4 text-primary" /> : <Bookmark className="h-4 w-4" />}
      <span>{saving ? "Сохраняю…" : saved ? "Сохранено" : "Сохранить"}</span>
    </button>
  );
}
