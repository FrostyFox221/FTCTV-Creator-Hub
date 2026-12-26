import { useState, useEffect } from "react";
import { useGetLivestream, useGetPosts, useGetSchedule } from "@workspace/api-client-react";
import { Radio, Calendar, MessageCircle, ChevronRight, Play, Star, Clock, Loader2 } from "lucide-react";
import { Link } from "wouter";
import { formatDate } from "@/lib/format";

const SCHEDULE_TIME_ZONE = "Asia/Vladivostok";
const WEEKDAYS_SHORT = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

function getBroadcastNow() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SCHEDULE_TIME_ZONE,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "00";
  const date = `${part("year")}-${part("month")}-${part("day")}`;
  return { date, minute: Number(part("hour")) * 60 + Number(part("minute")),
    stamp: Math.floor(Date.parse(`${date}T00:00:00Z`) / 60000) + Number(part("hour")) * 60 + Number(part("minute")) };
}

function shiftDate(date: string, offset: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
}

export default function Live() {
  const { data: livestream, isLoading } = useGetLivestream({ query: { queryKey: ["livestream"] } });
  const { data: postsData } = useGetPosts({ limit: 3 }, { query: { queryKey: ["posts", 1, null] } });
  const { data: scheduleItems, isLoading: scheduleLoading } = useGetSchedule({ query: { queryKey: ["schedule"] } });
  const [playerLoading, setPlayerLoading] = useState(true);
  const [scheduleClock, setScheduleClock] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setScheduleClock(Date.now()), 30_000); return () => window.clearInterval(timer); }, []);
  const [selectedRegion, setSelectedRegion] = useState<"farEast" | "moscow">(() => {
    if (typeof window === "undefined") return "farEast";
    return window.localStorage.getItem("ftctv-live-region") === "moscow" ? "moscow" : "farEast";
  });

  const regionalStreams = (livestream as any)?.regionalStreams;
  const hasRegionalPair = !!regionalStreams?.farEast?.streamUrl && !!regionalStreams?.moscow?.streamUrl;
  const activeStream = hasRegionalPair ? regionalStreams[selectedRegion] : livestream;

  useEffect(() => { window.localStorage.setItem("ftctv-live-region", selectedRegion); }, [selectedRegion]);
  // Reset loading indicator when the viewer switches streams.
  useEffect(() => { setPlayerLoading(true); }, [activeStream?.streamUrl]);

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-12 max-w-5xl animate-pulse">
        <div className="h-10 bg-muted rounded w-1/3 mb-8" />
        <div className="aspect-video bg-muted rounded-2xl w-full mb-8" />
        <div className="h-8 bg-muted rounded w-2/3 mb-4" />
        <div className="h-4 bg-muted rounded w-full" />
      </div>
    );
  }

  const renderPlayer = () => {
    if (!activeStream?.streamUrl) return null;

    const loadingOverlay = playerLoading ? (
      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-zinc-900/90 transition-opacity duration-500">
        <Loader2 className="w-10 h-10 text-primary animate-spin mb-4" />
        <p className="text-sm text-white/70 font-medium uppercase tracking-wider">Загрузка трансляции…</p>
      </div>
    ) : null;

    if (activeStream.streamType === 'youtube') {
      let videoId = '';
      const match = activeStream.streamUrl.match(/[?&]v=([^&]+)/) || activeStream.streamUrl.match(/youtu\.be\/([^?]+)/);
      if (match) videoId = match[1];
      else if (/^[\w-]{11}$/.test(activeStream.streamUrl)) videoId = activeStream.streamUrl;

      return (
        <>
          {loadingOverlay}
          <iframe
            key={activeStream.streamUrl}
            className="w-full h-full absolute inset-0"
            src={`https://www.youtube.com/embed/${videoId}?autoplay=1`}
            allow="autoplay; encrypted-media"
            allowFullScreen
            onLoad={() => setPlayerLoading(false)}
          />
        </>
      );
    }

    if (activeStream.streamType === 'vk') {
      return (
        <>
          {loadingOverlay}
          <iframe
            key={activeStream.streamUrl}
            className="w-full h-full absolute inset-0"
            src={activeStream.streamUrl}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture;"
            onLoad={() => setPlayerLoading(false)}
          />
        </>
      );
    }

    if (activeStream.streamType === 'telegram') {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-900 text-white p-8 relative overflow-hidden">
          <div className="absolute inset-0 bg-[#0088cc]/10" />
          <Radio className="w-16 h-16 text-[#0088cc] mb-6 animate-pulse relative z-10" />
          <h3 className="text-2xl font-bold mb-6 relative z-10">Трансляция в Telegram</h3>
          <a
            href={activeStream.streamUrl}
            target="_blank"
            rel="noreferrer"
            className="bg-[#0088cc] hover:bg-[#0077b5] text-white px-8 py-4 rounded-full font-bold uppercase tracking-wider transition-colors shadow-lg shadow-[#0088cc]/20 relative z-10"
          >
            Перейти в канал
          </a>
        </div>
      );
    }

    return (
      <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-white">
        <p className="text-muted-foreground uppercase font-bold tracking-wider">Неподдерживаемый формат трансляции</p>
      </div>
    );
  };

  // Build schedule occurrences in the broadcast timezone; date-specific entries replace weekly templates for that date.
  const broadcastNow = getBroadcastNow();
  void scheduleClock;
  const occurrences: Array<{ item: NonNullable<typeof scheduleItems>[number]; stamp: number }> = [];
  for (let offset = -1; offset <= 8; offset++) {
    const date = shiftDate(broadcastNow.date, offset);
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    const dated = (scheduleItems ?? []).filter((item) => item.scheduleDate === date);
    const entries = dated.length ? dated : (scheduleItems ?? []).filter((item) => !item.scheduleDate && item.dayOfWeek === (weekday + 6) % 7);
    for (const item of entries) {
      const [hour, minute] = item.timeSlot.split(":").map(Number);
      if (Number.isFinite(hour) && Number.isFinite(minute)) {
        occurrences.push({ item, stamp: Math.floor(Date.parse(`${date}T00:00:00Z`) / 60000) + hour * 60 + minute });
      }
    }
  }
  occurrences.sort((a, b) => a.stamp - b.stamp);
  const activeOccurrenceIndex = occurrences.findIndex((occurrence, index) =>
    occurrence.stamp <= broadcastNow.stamp && broadcastNow.stamp < (occurrences[index + 1]?.stamp ?? occurrence.stamp + 60));
  const currentOccurrence = activeOccurrenceIndex >= 0 ? occurrences[activeOccurrenceIndex] : undefined;
  const currentEnd = currentOccurrence ? occurrences[activeOccurrenceIndex + 1]?.stamp ?? currentOccurrence.stamp + 60 : undefined;
  const carouselItems = currentOccurrence
    ? occurrences.slice(activeOccurrenceIndex, activeOccurrenceIndex + 5)
    : occurrences.filter((occurrence) => occurrence.stamp > broadcastNow.stamp).slice(0, 5);
  const progress = currentOccurrence && currentEnd
    ? Math.min(100, Math.max(0, ((broadcastNow.stamp - currentOccurrence.stamp) / (currentEnd - currentOccurrence.stamp)) * 100)) : 0;

  const renderLiveScheduleCarousel = () => {
    if (scheduleLoading) return <div className="mb-8 h-48 rounded-2xl bg-muted animate-pulse" />;
    if (!carouselItems.length) return null;
    return (
      <section className="mb-8 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5" aria-label="Программа передач">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Radio className="h-4 w-4" /></span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Прямой эфир</p>
              <h2 className="truncate text-base font-black leading-tight sm:text-lg">Сейчас и далее</h2>
            </div>
          </div>
          <Link href="/media/schedule" className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-xs font-bold text-primary transition-colors hover:bg-primary/5 sm:text-sm">Полная сетка <ChevronRight className="h-4 w-4" /></Link>
        </div>
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:-mx-5 sm:gap-4 sm:px-5" aria-label="Листайте по горизонтали, чтобы увидеть следующие передачи">
          {carouselItems.map((occurrence, index) => {
            const item = occurrence.item;
            const isCurrent = !!currentOccurrence && occurrence.stamp === currentOccurrence.stamp;
            const date = new Date(occurrence.stamp * 60000);
            const endStamp = occurrences.find((candidate) => candidate.stamp > occurrence.stamp)?.stamp ?? occurrence.stamp + 60;
            const startTime = `${String(Math.floor(occurrence.stamp % 1440 / 60)).padStart(2, "0")}:${String(occurrence.stamp % 60).padStart(2, "0")}`;
            const endTime = `${String(Math.floor(endStamp % 1440 / 60)).padStart(2, "0")}:${String(endStamp % 60).padStart(2, "0")}`;
            const label = isCurrent ? "В эфире" : index === (currentOccurrence ? 1 : 0) ? "Следующая" : WEEKDAYS_SHORT[date.getUTCDay()];
            const content = (
              <>
                <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-muted">
                  {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" /> : <div className="flex h-full items-center justify-center bg-gradient-to-br from-primary/10 via-muted to-muted-foreground/10"><Radio className="h-9 w-9 text-primary/50" /></div>}
                  <span className={`absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wide shadow-sm ${isCurrent ? "bg-primary text-primary-foreground" : "bg-background/95 text-foreground"}`}>
                    {isCurrent && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />}{label}
                  </span>
                </div>
                <div className="pt-3">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className={`text-xs font-extrabold tabular-nums ${isCurrent ? "text-primary" : "text-muted-foreground"}`}>{startTime}–{endTime}</span>
                    {!isCurrent && <span className="truncate text-[10px] font-medium text-muted-foreground">{date.toLocaleDateString("ru-RU", { timeZone: "UTC", day: "numeric", month: "short" })}</span>}
                  </div>
                  <h3 className="line-clamp-2 min-h-10 text-sm font-bold leading-5 text-foreground sm:text-[15px]">{item.title}</h3>
                  {item.genre && <p className="mt-1 truncate text-xs text-muted-foreground">{item.genre}</p>}
                  {isCurrent && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${progress}%` }} /></div>}
                </div>
              </>
            );
            const cardClass = `group block w-[min(82vw,340px)] shrink-0 snap-start rounded-xl border p-2.5 transition-all hover:shadow-md sm:w-[320px] md:w-[340px] ${isCurrent ? "border-primary/35 bg-primary/[0.025]" : "border-border bg-background"}`;
            return item.programId && item.programPublished ? <Link key={`${occurrence.stamp}-${item.id}`} href={`/programs/${item.programId}`} className={cardClass}>{content}</Link> : <article key={`${occurrence.stamp}-${item.id}`} className={cardClass}>{content}</article>;
          })}
        </div>
      </section>
    );
  };

  const DAYS_SHORT = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
  const todayIdx = (new Date().getDay() + 6) % 7;
  const nowHHMM = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;

  const todayItems = (scheduleItems ?? [])
    .filter((i) => i.dayOfWeek === todayIdx)
    .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));

  const renderSchedulePanel = () => {
    if (scheduleLoading) {
      return (
        <div className="container mx-auto px-4 pb-12 max-w-5xl">
          <div className="h-8 bg-muted rounded w-1/4 mb-4 animate-pulse" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-20 bg-muted rounded-xl animate-pulse" />
            ))}
          </div>
        </div>
      );
    }

    if (todayItems.length === 0) return null;

    const currentIdx = todayItems.reduce((acc, item, idx) => {
      return item.timeSlot <= nowHHMM ? idx : acc;
    }, -1);

    return (
      <div className="container mx-auto px-4 pb-12 max-w-5xl">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <Clock className="w-5 h-5 text-primary" />
            <h3 className="text-xl md:text-2xl font-black uppercase tracking-tight">
              Сегодня в эфире
            </h3>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary">
              {DAYS_SHORT[todayIdx]}
            </span>
          </div>
          <Link href="/media/schedule" className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1 hover:underline">
            Вся программа <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {todayItems.map((item, idx) => {
            const isCurrent = idx === currentIdx;
            return (
              <div
                key={item.id}
                className={`relative flex items-start gap-3 p-4 rounded-xl border transition-all ${
                  isCurrent
                    ? "border-primary bg-primary/5 shadow-sm ring-1 ring-primary/20"
                    : item.isPremiere
                    ? "border-amber-500/30 bg-amber-500/5"
                    : item.isLiveShow
                    ? "border-red-500/30 bg-red-500/5"
                    : "border-border bg-card"
                }`}
              >
                {isCurrent && (
                  <div className="absolute -top-2 left-3 text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-primary text-primary-foreground">
                    Сейчас
                  </div>
                )}
                <span className={`text-sm font-bold min-w-[45px] mt-0.5 ${isCurrent ? "text-primary" : "text-muted-foreground"}`}>
                  {item.timeSlot}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className={`text-sm font-semibold leading-tight ${isCurrent ? "text-foreground" : ""}`}>{item.title}</p>
                    {item.isPremiere && <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />}
                    {item.isLiveShow && <Radio className="w-3 h-3 text-red-500 shrink-0" />}
                  </div>
                  {item.genre && <p className="text-xs text-muted-foreground mt-0.5">{item.genre}</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="w-full min-h-[calc(100vh-16rem)]">
      {/* Header Area */}
      <div className="container mx-auto px-4 pt-10 pb-6 max-w-5xl">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl md:text-5xl font-black uppercase tracking-tight">Прямой эфир FTCTV</h1>
          <p className="text-muted-foreground text-lg font-light">Главные события региона в реальном времени</p>
        </div>
      </div>

      {livestream?.isLive ? (
        <div className="container mx-auto px-4 pb-16 max-w-5xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="bg-red-600 text-white px-3 py-1.5 rounded text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-sm shadow-red-600/20">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
              </span>
              В ЭФИРЕ
            </div>
            <span className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">FTCTV.Online</span>
          </div>

          {hasRegionalPair && (
            <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Выбор региональной трансляции">
              <button type="button" onClick={() => setSelectedRegion("farEast")} aria-pressed={selectedRegion === "farEast"} className={`rounded-full border px-4 py-2 text-sm font-bold transition-colors ${selectedRegion === "farEast" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"}`}>
                Вы смотрите трансляцию на Дальний Восток
              </button>
              <button type="button" onClick={() => setSelectedRegion("moscow")} aria-pressed={selectedRegion === "moscow"} className={`rounded-full border px-4 py-2 text-sm font-bold transition-colors ${selectedRegion === "moscow" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"}`}>
                Вы смотрите трансляцию на Московский регион
              </button>
            </div>
          )}

          <div className="w-full aspect-video bg-black rounded-2xl overflow-hidden shadow-2xl relative border border-border/20 mb-8 ring-1 ring-white/10">
            {renderPlayer()}
          </div>

          {renderLiveScheduleCarousel()}

          <div className="bg-card border rounded-2xl p-6 md:p-8 shadow-sm">
            <h2 className="text-2xl md:text-3xl font-black leading-tight mb-4 text-foreground">
              {livestream.title}
            </h2>
            {livestream.description && (
              <p className="text-base md:text-lg text-muted-foreground whitespace-pre-wrap font-light">
                {livestream.description}
              </p>
            )}
          </div>

        </div>
      ) : (
        <div className="container mx-auto px-4 pb-16 max-w-5xl">
          <div className="w-full md:aspect-video bg-card border rounded-3xl overflow-hidden shadow-sm relative flex flex-col items-center justify-center py-10 px-4 md:p-6 text-center mb-16">
            <div className="absolute inset-0 bg-secondary/30" />
            <div className="w-20 h-20 bg-background rounded-full flex items-center justify-center mb-6 shadow-md relative z-10">
              <Play className="w-8 h-8 text-muted-foreground ml-1" />
            </div>
            <h2 className="text-2xl md:text-4xl font-black uppercase tracking-tight mb-4 relative z-10 text-foreground/90">
              Эфир не ведется
            </h2>
            <p className="text-muted-foreground text-lg md:text-xl font-light max-w-2xl mx-auto relative z-10 mb-8">
              Когда начнется следующая трансляция, плеер появится на этой странице автоматически.
            </p>

            <div className="bg-background border rounded-2xl p-6 max-w-md w-full relative z-10 flex flex-col gap-4 shadow-sm">
              <div className="flex items-center justify-center gap-3 text-primary mb-2">
                <Calendar className="w-5 h-5" />
                <span className="font-bold uppercase tracking-wider">Анонсы трансляций</span>
              </div>
              <p className="text-sm text-muted-foreground">
                Следите за расписанием и анонсами в нашем Telegram-канале, чтобы ничего не пропустить.
              </p>
              <a
                href="https://t.me/ftctv_official"
                target="_blank"
                rel="noreferrer"
                className="mt-2 w-full bg-[#0088cc] hover:bg-[#0077b5] text-white px-6 py-3 rounded-full font-bold uppercase tracking-wider text-sm transition-colors flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                @ftctv_official
              </a>
            </div>
          </div>

          {renderSchedulePanel()}

          {postsData?.posts && postsData.posts.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-8 pb-4 border-b">
                <h3 className="text-xl md:text-2xl font-black uppercase tracking-tight">Пока нет эфира — читайте новости</h3>
                <Link href="/" className="text-sm font-bold uppercase tracking-wider text-primary flex items-center gap-1 hover:underline">
                  Все новости <ChevronRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {postsData.posts.map((post) => (
                  <Link key={post.id} href={`/post/${post.id}`} className="group flex flex-col bg-card border rounded-xl overflow-hidden hover:shadow-md transition-all">
                    <div className="aspect-[16/9] w-full bg-muted overflow-hidden relative">
                      {post.images?.[0] ? (
                        <img src={post.images[0]} alt="" className="w-full h-full object-cover transition-transform group-hover:scale-105" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <img src="/logo.png" alt="" className="h-8 opacity-20 grayscale" />
                        </div>
                      )}
                    </div>
                    <div className="p-4 flex flex-col flex-grow">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                        {formatDate(post.createdAt)}
                      </span>
                      <h4 className="font-bold line-clamp-2 group-hover:text-primary transition-colors">
                        {post.title}
                      </h4>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
