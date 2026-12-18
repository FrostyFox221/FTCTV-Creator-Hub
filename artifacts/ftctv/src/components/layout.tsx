import { Link, useLocation } from "wouter";
import { useTheme } from "@/hooks/use-theme";
import { Moon, Sun, Lock, Menu, X, PlayCircle, User, LogOut, Calendar, Image, Video, FileText, Ticket, Snowflake } from "lucide-react";
import { SiTelegram, SiYoutube, SiVk } from "react-icons/si";
import logoPath from "/logo.png";
import { useGetMaintenanceStatus, useGetLivestream } from "@workspace/api-client-react";
import Maintenance from "./maintenance";
import ComingSoon, { shouldShowComingSoon } from "./coming-soon";
import { useState, useEffect, useRef, useCallback } from "react";
import { useUserAuth } from "@/hooks/use-user-auth";
import { SavePageButton } from "@/components/save-page-button";
import { motion, useReducedMotion } from "framer-motion";

export function Layout({ children }: { children: React.ReactNode }) {
  const { theme, toggleTheme } = useTheme();
  const [location] = useLocation();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const { session, logout } = useUserAuth();
  const [cookieConsent, setCookieConsent] = useState(() => localStorage.getItem("ftctv_cookie_consent_v2") === "accepted");
  const acceptCookieConsent = () => {
    localStorage.setItem("ftctv_cookie_consent_v2", "accepted");
    setCookieConsent(true);
  };
  const logoWrapperRef = useRef<HTMLDivElement>(null);
  const [showBirthdayText, setShowBirthdayText] = useState(false);
  const [isStaffBypass, setIsStaffBypass] = useState(false);
  const getBirthdayYears = useCallback(() => {
    const y = new Date().getFullYear() - 2025;
    const mod10 = y % 10; const mod100 = y % 100;
    const word = (mod100 >= 11 && mod100 <= 14) ? "ЛЕТ" : mod10 === 1 ? "ГОД" : (mod10 >= 2 && mod10 <= 4) ? "ГОДА" : "ЛЕТ";
    return `${y} ${word}`;
  }, []);

  const { data: maintenance } = useGetMaintenanceStatus({ query: { queryKey: ["maintenance"] } });
  const { data: livestream } = useGetLivestream({ query: { queryKey: ["livestream"] } });

  useEffect(() => {
    if (!cookieConsent || session || location.startsWith("/admin")) return;
    let visitorId = localStorage.getItem("ftctv_guest_visitor_id");
    if (!visitorId) {
      visitorId = crypto.randomUUID();
      localStorage.setItem("ftctv_guest_visitor_id", visitorId);
    }
    void fetch("/api/admin/guest/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visitorId, path: window.location.pathname }),
      keepalive: true,
    }).catch(() => undefined);
  }, [cookieConsent, location, session]);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 10);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;

    const revealSelector = 'main section, main article, main [class*="grid"] > *';
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const element = entry.target as HTMLElement;
        element.dataset.siteReveal = "visible";
        observer.unobserve(element);
      }
    }, { threshold: 0.08, rootMargin: "0px 0px -16px 0px" });

    const scan = (root: Element) => {
      const elements: HTMLElement[] = [];
      if (root instanceof HTMLElement && root.matches(revealSelector)) elements.push(root);
      root.querySelectorAll<HTMLElement>(revealSelector).forEach(element => elements.push(element));
      for (const element of elements) {
        if (element.dataset.siteReveal) continue;
        element.dataset.siteReveal = "hidden";
        const siblings = element.parentElement ? Array.from(element.parentElement.children) : [];
        const position = Math.max(0, siblings.indexOf(element));
        element.style.setProperty("--site-reveal-delay", `${Math.min(position, 6) * 55}ms`);
        requestAnimationFrame(() => observer.observe(element));
      }
    };

    scan(document.body);
    const mutations = new MutationObserver(records => {
      for (const record of records) {
        record.addedNodes.forEach(node => {
          if (node instanceof Element) scan(node);
        });
      }
    });
    mutations.observe(document.body, { childList: true, subtree: true });

    return () => {
      mutations.disconnect();
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const checkAdminSession = () => {
      const token = localStorage.getItem("ftctv_admin_session");
      if (!token) {
        setIsStaffBypass(false);
        return;
      }
      fetch("/api/admin/me", { headers: { Authorization: `Bearer ${token}` } })
        .then(response => {
          if (active && !response.ok) localStorage.removeItem("ftctv_admin_session");
          if (active) setIsStaffBypass(response.ok);
        })
        .catch(() => { if (active) setIsStaffBypass(false); });
    };
    checkAdminSession();
    window.addEventListener("ftctv-admin-auth-changed", checkAdminSession);
    window.addEventListener("storage", checkAdminSession);
    return () => {
      active = false;
      window.removeEventListener("ftctv-admin-auth-changed", checkAdminSession);
      window.removeEventListener("storage", checkAdminSession);
    };
  }, []);

  // March 19 confetti on header logo — birthday celebration
  const launchConfetti = useCallback(() => {
    const wrapper = logoWrapperRef.current;
    if (!wrapper) return;
    const rect = wrapper.getBoundingClientRect();
    const canvas = document.createElement("canvas");
    canvas.style.position = "fixed";
    canvas.style.left = "0";
    canvas.style.top = "0";
    canvas.style.width = "100vw";
    canvas.style.height = "100vh";
    canvas.style.pointerEvents = "none";
    canvas.style.zIndex = "9999";
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d")!;
    const colors = ["#ff0", "#f0f", "#0ff", "#f00", "#0f0", "#00f", "#ff6600", "#ff69b4", "#7b68ee"];
    const originX = rect.left + rect.width / 2;
    const originY = rect.top + rect.height / 2;
    interface Particle { x: number; y: number; vx: number; vy: number; color: string; size: number; life: number; rotation: number; rotSpeed: number; shape: number; }
    const particles: Particle[] = [];
    for (let i = 0; i < 80; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 5;
      particles.push({
        x: originX, y: originY,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 3,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 4 + Math.random() * 4,
        life: 1,
        rotation: Math.random() * 360,
        rotSpeed: (Math.random() - 0.5) * 10,
        shape: Math.floor(Math.random() * 3),
      });
    }
    let frame: number;
    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of particles) {
        if (p.life <= 0) continue;
        alive = true;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.12;
        p.life -= 0.012;
        p.rotation += p.rotSpeed;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        if (p.shape === 0) {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        } else if (p.shape === 1) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -p.size / 2);
          ctx.lineTo(p.size / 2, p.size / 2);
          ctx.lineTo(-p.size / 2, p.size / 2);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      if (alive) { frame = requestAnimationFrame(animate); }
      else { canvas.remove(); }
    };
    frame = requestAnimationFrame(animate);
    return () => { cancelAnimationFrame(frame); canvas.remove(); };
  }, []);

  useEffect(() => {
    const now = new Date();
    if (now.getMonth() !== 2 || now.getDate() !== 19) return;
    const fire = () => {
      launchConfetti();
      setShowBirthdayText(true);
      setTimeout(() => setShowBirthdayText(false), 4000);
    };
    fire();
    const interval = setInterval(fire, 30000);
    return () => { clearInterval(interval); };
  }, [launchConfetti]);


  const isAdminLoggedIn = isStaffBypass;
  const isAdminPage = location === "/admin" || location.startsWith("/admin");

  // Show maintenance page if active (admin can bypass)
  if (maintenance?.isActive && !isAdminLoggedIn && !isAdminPage) {
    return (
      <>
        <Maintenance endsAt={maintenance.endsAt} message={maintenance.message} />
        {!cookieConsent && (
          <div className="fixed bottom-0 left-0 right-0 z-[100] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] animate-in slide-in-from-bottom duration-500">
            <div className="container mx-auto max-w-2xl">
              <div className="bg-card border border-border rounded-2xl shadow-2xl p-5 flex flex-col sm:flex-row items-center gap-4">
                <div className="text-2xl shrink-0">🍪</div>
                <div className="flex-1 text-center sm:text-left">
                  <p className="text-sm font-semibold">Использование cookies</p>
                  <p className="text-xs text-muted-foreground mt-1">Мы используем cookies. Подробности — в <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">политике конфиденциальности</Link>.</p>
                </div>
                <button
                  onClick={acceptCookieConsent}
                  className="shrink-0 px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity"
                >
                  Принять и продолжить
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // Show "coming soon" page Aug 18–Sep 1 2026 (admin can bypass)
  if (shouldShowComingSoon() && !isAdminLoggedIn && !isAdminPage) {
    return (
      <>
        <ComingSoon />
        {!cookieConsent && (
          <div className="fixed bottom-0 left-0 right-0 z-[100] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] animate-in slide-in-from-bottom duration-500">
            <div className="container mx-auto max-w-2xl">
              <div className="bg-card border border-border rounded-2xl shadow-2xl p-5 flex flex-col sm:flex-row items-center gap-4">
                <div className="text-2xl shrink-0">🍪</div>
                <div className="flex-1 text-center sm:text-left">
                  <p className="text-sm font-semibold">Использование cookies</p>
                  <p className="text-xs text-muted-foreground mt-1">Мы используем cookies. Подробности — в <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">политике конфиденциальности</Link>.</p>
                </div>
                <button
                  onClick={acceptCookieConsent}
                  className="shrink-0 px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity"
                >
                  Принять и продолжить
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col w-full overflow-x-hidden bg-background text-foreground font-sans transition-colors duration-300">
      <header className={`sticky top-0 z-50 w-full transition-all duration-300 ${isScrolled ? "bg-background/95 backdrop-blur-md shadow-sm" : "bg-background"} border-b`}>
        <div className="header-snow-layer absolute inset-0 z-10 overflow-hidden pointer-events-none" aria-hidden="true">
          {Array.from({ length: 14 }, (_, index) => (
            <span
              key={index}
              className="header-snowflake"
              style={{
                left: `${(index * 29 + 9) % 97}%`,
                width: `${7 + (index % 3) * 2}px`,
                height: `${7 + (index % 3) * 2}px`,
                animationDelay: `-${((index * 1.73) % 12).toFixed(2)}s`,
                animationDuration: `${9 + (index % 6)}s`,
                ["--snow-drift" as string]: `${(index % 2 ? 1 : -1) * (4 + (index % 5))}px`,
                ["--snow-sway-a" as string]: `${(index % 2 ? 1 : -1) * (3 + (index % 4))}px`,
                ["--snow-sway-b" as string]: `${(index % 2 ? -1 : 1) * (4 + (index % 3))}px`,
                ["--snow-sway-c" as string]: `${(index % 2 ? 1 : -1) * (2 + (index % 5))}px`,
                ["--snow-sway-d" as string]: `${(index % 2 ? -1 : 1) * (2 + (index % 4))}px`,
                ["--snow-rotation" as string]: `${index % 2 ? 620 + (index % 4) * 70 : -(620 + (index % 4) * 70)}deg`,
              } as React.CSSProperties}
            >
              <Snowflake aria-hidden="true" className="header-snowflake-icon" strokeWidth={1.8} />
            </span>
          ))}
        </div>
        {/* Main header row */}
        <div className="container relative z-20 mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <div ref={logoWrapperRef} className="relative overflow-hidden">
              <img src={logoPath} alt="FTCTV" className={`h-7 w-auto invert dark:invert-0 dark:brightness-150 transition-opacity duration-700 ${showBirthdayText ? "opacity-0" : "opacity-100"}`} />
              <span className={`absolute inset-0 flex items-center whitespace-nowrap font-black text-sm md:text-base tracking-tight bg-gradient-to-r from-yellow-400 via-pink-500 to-purple-500 bg-clip-text text-transparent transition-opacity duration-700 ${showBirthdayText ? "opacity-100" : "opacity-0"}`}>
                <span className="md:hidden">{getBirthdayYears()} ВМЕСТЕ</span>
                <span className="hidden md:inline">{getBirthdayYears()} ВМЕСТЕ С ТОБОЙ</span>
              </span>
            </div>
          </Link>

          <nav aria-label="Основные разделы" className="hidden min-w-0 flex-1 items-center justify-center gap-1 xl:flex">
            {[
              { href: "/", label: "Главная" },
              { href: "/live", label: "Прямой эфир" },
              { href: "/media/schedule", label: "Программа" },
              { href: "/media/articles", label: "Статьи" },
              { href: "/gallery", label: "Галерея" },
              { href: "/videos", label: "Видео" },
              { href: "/afisha", label: "Афиша" },
            ].map(({ href, label }) => {
              const active = href === "/" ? location === "/" : location === href || location.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-10 items-center whitespace-nowrap rounded-lg px-2.5 text-[11px] font-semibold uppercase tracking-wide transition-colors ${active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"}`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>

          {/* Live indicator - always visible */}
          {livestream?.isLive && (
            <Link href="/live" className="hidden shrink-0 items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider text-red-500 hover:bg-red-500/10 transition-colors md:flex">
              <div className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
              </div>
              В эфире
            </Link>
          )}

          {/* Right side controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={toggleTheme} className="p-2 rounded-full text-foreground/70 hover:bg-secondary hover:text-foreground transition-colors" aria-label="Toggle theme">
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button className="p-2.5 rounded-full text-foreground/70 hover:bg-secondary hover:text-foreground transition-colors" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label={mobileMenuOpen ? "Закрыть меню" : "Открыть меню"} aria-expanded={mobileMenuOpen} aria-controls="ftctv-mobile-nav">
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <nav id="ftctv-mobile-nav" aria-label="Мобильная навигация" className="fixed inset-x-0 top-14 bottom-0 w-full overflow-y-auto overscroll-contain bg-background border-b shadow-lg py-4 px-4 flex flex-col gap-3 z-[60]">
            <Link href="/" onClick={() => setMobileMenuOpen(false)} className={`text-sm font-semibold uppercase tracking-wider p-3 rounded-lg ${location === '/' ? 'bg-primary/10 text-primary' : 'text-foreground/80 hover:bg-secondary'}`}>Главная</Link>
            <Link href="/live" onClick={() => setMobileMenuOpen(false)} className={`flex items-center justify-between text-sm font-semibold uppercase tracking-wider p-3 rounded-lg ${location === '/live' ? 'bg-primary/10 text-primary' : 'text-foreground/80 hover:bg-secondary'}`}>
              <span className="flex items-center gap-2">
                <div className="relative flex h-2 w-2">
                  {livestream?.isLive ? (
                    <>
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                    </>
                  ) : <span className="relative inline-flex rounded-full h-2 w-2 bg-foreground/30"></span>}
                </div>
                Прямой эфир
              </span>
              {livestream?.isLive && (
                <span className="text-[10px] font-bold text-red-500 bg-red-500/10 px-2 py-0.5 rounded">В ЭФИРЕ</span>
              )}
            </Link>
            <Link href="/media/schedule" onClick={() => setMobileMenuOpen(false)} className={`flex items-center gap-2 text-sm font-semibold uppercase tracking-wider p-3 rounded-lg ${location === '/media/schedule' ? 'bg-primary/10 text-primary' : 'text-foreground/80 hover:bg-secondary'}`}>
              <Calendar className="w-4 h-4" /> Программа передач
            </Link>
            <Link href="/media/articles" onClick={() => setMobileMenuOpen(false)} className={`flex items-center gap-2 text-sm font-semibold uppercase tracking-wider p-3 rounded-lg ${location === '/media/articles' ? 'bg-primary/10 text-primary' : 'text-foreground/80 hover:bg-secondary'}`}>
              <FileText className="w-4 h-4" /> Статьи
            </Link>
            <Link href="/gallery" onClick={() => setMobileMenuOpen(false)} className={`flex items-center gap-2 text-sm font-semibold uppercase tracking-wider p-3 rounded-lg ${location === '/gallery' || location.startsWith('/gallery/') ? 'bg-primary/10 text-primary' : 'text-foreground/80 hover:bg-secondary'}`}>
              <Image className="w-4 h-4" /> Галерея
            </Link>
            <Link href="/videos" onClick={() => setMobileMenuOpen(false)} className={`flex items-center gap-2 text-sm font-semibold uppercase tracking-wider p-3 rounded-lg ${location === '/videos' || location.startsWith('/videos/') ? 'bg-primary/10 text-primary' : 'text-foreground/80 hover:bg-secondary'}`}>
              <Video className="w-4 h-4" /> Видео
            </Link>
            <Link href="/afisha" onClick={() => setMobileMenuOpen(false)} className={`flex items-center gap-2 text-sm font-semibold uppercase tracking-wider p-3 rounded-lg ${location === '/afisha' ? 'bg-primary/10 text-primary' : 'text-foreground/80 hover:bg-secondary'}`}>
              <Ticket className="w-4 h-4" /> Афиша
            </Link>
            <div className="border-t pt-3 flex flex-col gap-2">
              {session ? (
                <>
                  <Link href="/profile" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider p-3 text-foreground/80 hover:text-foreground"><User className="w-4 h-4" /> {session.displayName}</Link>
                  <div className="flex items-center justify-between p-3">
                    <button onClick={() => { logout(); setMobileMenuOpen(false); }} className="text-xs text-destructive font-bold uppercase tracking-wider">Выйти</button>
                  </div>
                </>
              ) : (
                <>
                  <Link href="/login" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider p-3 text-foreground/80 hover:text-foreground"><User className="w-4 h-4" /> Войти</Link>
                  <Link href="/register" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider p-3 text-foreground/80 hover:text-foreground">Регистрация</Link>
                </>
              )}
              <Link href="/admin" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider p-3 text-muted-foreground hover:text-foreground"><Lock className="w-4 h-4" /> Панель администратора</Link>
              <div className="border-t pt-3 mt-1 flex flex-col gap-2">
                <Link href="/about" onClick={() => setMobileMenuOpen(false)} className={`text-sm font-semibold uppercase tracking-wider p-3 rounded-lg ${location === '/about' ? 'bg-primary/10 text-primary' : 'text-foreground/80 hover:bg-secondary'}`}>О нас</Link>
              </div>
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1 w-full relative pb-12">
        <motion.div
          key={location}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.42, ease: "easeOut" }}
          className="min-h-full"
        >
          {children}
        </motion.div>
      </main>

      <footer className="relative mt-auto w-full overflow-hidden border-t border-zinc-700 bg-[#202020] text-zinc-400">
        <div className="h-px w-full bg-gradient-to-r from-zinc-400/70 via-zinc-500/25 to-transparent" />
        <div className="container mx-auto px-4 pb-[max(2rem,env(safe-area-inset-bottom,2rem))] pt-10 md:pt-14">
          <div className="grid grid-cols-1 gap-9 sm:grid-cols-2 lg:grid-cols-[1.1fr_1fr_1.2fr_1.2fr] lg:gap-12">
            <div className="flex flex-col items-start gap-5">
              <Link href="/" aria-label="FTCTV — главная" className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300">
                <img src={logoPath} alt="FTCTV" className="h-9 brightness-200 contrast-200 grayscale" />
              </Link>
              <div className="mt-1">
                <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-500">Социальные сети</p>
                <div className="flex flex-wrap items-center gap-3">
                  <a href="https://max.ru/channel_ftctv" target="_blank" rel="noopener noreferrer" aria-label="FTCTV в MAX" title="MAX" className="flex h-8 w-8 items-center justify-center text-white transition-opacity hover:opacity-65 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"><img src="/max-messenger-logo-mono.png" alt="" className="h-5 w-5 object-contain" /></a>
                  <a href="https://t.me/ftctv_official" target="_blank" rel="noopener noreferrer" aria-label="FTCTV в Telegram" title="Telegram" className="flex h-8 w-8 items-center justify-center text-white transition-opacity hover:opacity-65 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"><SiTelegram className="h-5 w-5" /></a>
                  <a href="https://youtube.com/@ftctv_live?si=vP00VG7u9JAO4lw_" target="_blank" rel="noopener noreferrer" aria-label="FTCTV на YouTube" title="YouTube" className="flex h-8 w-8 items-center justify-center text-white transition-opacity hover:opacity-65 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"><SiYoutube className="h-5 w-5" /></a>
                  <a href="https://copellalive.net/@ftctv" target="_blank" rel="noopener noreferrer" aria-label="FTCTV на Copella Live" title="Copella Live" className="flex h-8 w-8 items-center justify-center text-white transition-opacity hover:opacity-65 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
                    <svg viewBox="0 0 1000 1000" className="h-6 w-6" fill="currentColor" aria-hidden="true"><path d="M358.891 419.7C370.429 396.003 404.002 395.281 416.552 418.46L498.911 570.575C521.443 612.19 579.827 615.978 607.57 577.625L659.753 505.485C676.929 481.74 712.164 481.163 730.11 504.334L749.456 529.313C749.581 529.475 749.644 529.556 749.696 529.638C750.009 530.135 750.086 530.774 749.9 531.331C749.87 531.423 749.833 531.506 749.759 531.671C739.461 554.784 708.775 572.488 647.405 607.894L437.014 729.275C375.643 764.682 344.957 782.386 319.778 779.742C297.815 777.435 277.863 765.923 264.882 748.07C250 727.602 250 692.195 250 621.381V587.61C250 586.634 250 586.146 250.168 585.763C250.322 585.413 250.546 585.141 250.861 584.923C251.206 584.684 251.711 584.584 252.722 584.385C269.786 581.015 285.578 570.282 294.467 552.024L358.891 419.7Z"/><path d="M319.778 220.258C344.957 217.614 375.643 235.318 437.014 270.725L647.405 392.106C708.776 427.512 739.461 445.216 749.759 468.329C750.395 469.756 748.575 470.952 747.383 469.937C712.662 440.384 658.25 445.385 630.182 484.188L578.001 556.328C566 572.919 540.744 571.28 530.996 553.278L448.637 401.164C421.964 351.899 350.61 353.434 326.089 403.799L261.665 536.123C259.834 539.885 257.248 542.823 254.235 544.951C253.153 545.714 252.612 546.096 251.929 546.069C251.394 546.048 250.744 545.713 250.417 545.291C250 544.751 250 543.989 250 542.466V378.619C250 307.806 250.001 272.398 264.882 251.93C277.863 234.077 297.815 222.565 319.778 220.258Z"/></svg>
                  </a>
                  <a href="https://vk.ru/ftctv" target="_blank" rel="noopener noreferrer" aria-label="FTCTV во ВКонтакте" title="ВКонтакте" className="flex h-8 w-8 items-center justify-center text-white transition-opacity hover:opacity-65 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"><SiVk className="h-5 w-5" /></a>
                </div>
              </div>
            </div>

            <nav aria-label="Основная навигация" className="flex flex-col items-start gap-3">
              <h4 className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-white">Навигация</h4>
              <Link href="/" className="text-sm transition-colors hover:text-white">Главная</Link>
              <Link href="/live" className="text-sm transition-colors hover:text-white">Прямой эфир</Link>
              <Link href="/media/schedule" className="text-sm transition-colors hover:text-white">Программа передач</Link>
              <Link href="/about" className="text-sm transition-colors hover:text-white">О нас</Link>
            </nav>

            <nav aria-label="Материалы и аккаунт" className="flex flex-col items-start gap-3">
              <h4 className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-white">Разделы</h4>
              <Link href="/media/articles" className="text-sm transition-colors hover:text-white">Статьи</Link>
              <Link href="/gallery" className="text-sm transition-colors hover:text-white">Галерея</Link>
              <Link href="/videos" className="text-sm transition-colors hover:text-white">Видео</Link>
              <Link href="/afisha" className="text-sm transition-colors hover:text-white">Афиша</Link>
              <Link href="/login" className="text-sm transition-colors hover:text-white">Войти / Регистрация</Link>
            </nav>

            <div className="flex flex-col items-start gap-3">
              <h4 className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-white">Контакты</h4>
              <p className="max-w-xs text-sm leading-relaxed">По вопросам рекламы и сотрудничества</p>
              <a href="mailto:ftcmedia@mail.com" className="break-all text-sm font-semibold text-white underline decoration-white/20 underline-offset-4 transition-colors hover:text-zinc-100 hover:decoration-zinc-300">ftcmedia@mail.com</a>
            </div>
          </div>

          <p className="mt-10 border-t border-white/10 pt-5 text-xs leading-relaxed text-zinc-500">
            В материалах сайта могут упоминаться лица и организации, включённые в реестр иностранных агентов Минюста России, а также организации, деятельность которых признана нежелательной на территории Российской Федерации. Также могут упоминаться продукты Meta Platforms Inc. — компании, признанной экстремистской организацией, деятельность которой запрещена на территории Российской Федерации.
          </p>
          <div className="mt-5 flex flex-col gap-3 border-t border-white/10 pt-5 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
            <p>© FTC MEDIA 2025–{new Date().getFullYear()}. Все права защищены.</p>
            <Link href="/privacy" className="w-fit transition-colors hover:text-zinc-300">Правовая информация</Link>
          </div>
        </div>
      </footer>

      {/* Cookie Consent Banner */}
      {!cookieConsent && (
        <div className="fixed bottom-0 left-0 right-0 z-[100] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] animate-in slide-in-from-bottom duration-500">
          <div className="container mx-auto max-w-2xl">
            <div className="bg-card border border-border rounded-2xl shadow-2xl p-5 flex flex-col sm:flex-row items-center gap-4">
              <div className="text-2xl shrink-0">🍪</div>
              <div className="flex-1 text-center sm:text-left">
                <p className="text-sm font-semibold">Использование cookies</p>
                <p className="text-xs text-muted-foreground mt-1">Мы используем cookies. Подробности — в <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">политике конфиденциальности</Link>.</p>
              </div>
              <button
                onClick={acceptCookieConsent}
                className="shrink-0 px-5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity"
              >
                Принять и продолжить
              </button>
            </div>
          </div>
        </div>
      )}
      <SavePageButton cookieBannerVisible={!cookieConsent} />
    </div>
  );
}
