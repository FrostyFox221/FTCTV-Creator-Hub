import { useEffect, useMemo, useState } from "react";
import { useGetSchedule } from "@workspace/api-client-react";
import { Link } from "wouter";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Radio, Star } from "lucide-react";

type DatedScheduleItem = {
  id: number;
  dayOfWeek: number;
  timeSlot: string;
  title: string;
  description?: string | null;
  genre?: string | null;
  date?: string | null;
  scheduleDate?: string | null;
  programId?: number | null;
  programPublished?: boolean | null;
  programAgeRating?: string | null;
  imageUrl?: string | null;
  isPremiere: boolean;
  isLiveShow: boolean;
};

const WEEKDAYS = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

function siteDateNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Vladivostok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return new Date(get("year"), get("month") - 1, get("day"), 12);
}
function toISODate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function fromISODate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}
function weekdayIndex(date: Date) {
  return (date.getDay() + 6) % 7;
}
function makeDateRange(start: Date, count = 14) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index, 12);
    return { date, iso: toISODate(date) };
  });
}
function dateLabel(date: Date) {
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}
function formatDurationLabel(date: Date) {
  return `${WEEKDAYS[weekdayIndex(date)]}, ${dateLabel(date)}`;
}
function getItemsForDate(items: DatedScheduleItem[], date: Date, iso: string) {
  const weekday = weekdayIndex(date);
  const exact = items.filter((item) => item.scheduleDate === iso);
  const recurring = items.filter((item) => !item.scheduleDate && item.dayOfWeek === weekday);
  const exactTimes = new Set(exact.map((item) => item.timeSlot));
  return [...recurring.filter((item) => !exactTimes.has(item.timeSlot)), ...exact]
    .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));
}

export default function MediaSchedule() {
  const { data, isLoading, isError } = useGetSchedule({ query: { queryKey: ["schedule"] } });
  const items = (data ?? []) as DatedScheduleItem[];
  const [clock, setClock] = useState(() => new Date());
  const today = useMemo(() => siteDateNow(), []);
  const todayISO = toISODate(siteDateNow(clock));
  const [rangeStart, setRangeStart] = useState(() => new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12));
  const [selectedDate, setSelectedDate] = useState(() => toISODate(siteDateNow()));
  const dates = useMemo(() => makeDateRange(rangeStart), [rangeStart]);
  const selected = fromISODate(selectedDate);
  const programs = useMemo(() => getItemsForDate(items, selected, selectedDate), [items, selectedDate]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const isToday = selectedDate === todayISO;
  const clockTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Vladivostok", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(clock);
  const currentIndex = isToday ? programs.findIndex((item, index) => item.timeSlot <= clockTime && (!programs[index + 1] || programs[index + 1].timeSlot > clockTime)) : -1;
  const currentProgramId = currentIndex >= 0 ? programs[currentIndex].id : null;
  const nextProgramId = currentIndex >= 0 ? programs[currentIndex + 1]?.id : (isToday ? programs.find((item) => item.timeSlot > clockTime)?.id : null);

  const shiftRange = (days: number) => {
    setRangeStart((current) => new Date(current.getFullYear(), current.getMonth(), current.getDate() + days, 12));
    setSelectedDate((current) => {
      const d = fromISODate(current);
      d.setDate(d.getDate() + days);
      return toISODate(d);
    });
  };
  const goToday = () => {
    const siteToday = siteDateNow(clock);
    setRangeStart(siteToday);
    setSelectedDate(toISODate(siteToday));
  };

  return (
    <main className="min-h-[70vh] pb-16">
      <section className="relative overflow-hidden bg-[#282524] text-white">
        <div className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full bg-[#8953F2]/25 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-4 pb-7 pt-8 sm:px-6 sm:pb-10 sm:pt-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-black tracking-tight sm:text-5xl">Программа передач</h1>
              <p className="mt-2 text-sm text-white/65">Выберите дату и узнайте, что будет в эфире</p>
            </div>
            <Link href="/live" className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-4 py-2.5 text-sm font-bold transition hover:bg-white/10"><Radio className="h-4 w-4 text-[#98FF98]" /> Прямой эфир</Link>
          </div>

          <div className="mt-8 rounded-2xl border border-white/10 bg-white/[.04] p-3 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-white/50">Расписание на две недели</p>
                <p className="mt-1 truncate text-sm font-semibold text-white/90">{dateLabel(dates[0].date)} — {dateLabel(dates[13].date)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" onClick={() => shiftRange(-7)} aria-label="Предыдущие дни" className="grid h-9 w-9 place-items-center rounded-full border border-white/15 text-white/80 transition hover:bg-white/10"><ChevronLeft className="h-4 w-4" /></button>
                <button type="button" onClick={goToday} className="h-9 rounded-full border border-white/15 px-3 text-xs font-bold text-white/85 transition hover:bg-white/10">Сегодня</button>
                <button type="button" onClick={() => shiftRange(7)} aria-label="Следующие дни" className="grid h-9 w-9 place-items-center rounded-full border border-white/15 text-white/80 transition hover:bg-white/10"><ChevronRight className="h-4 w-4" /></button>
              </div>
            </div>
            <div className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto pb-1 sm:gap-2">
              {dates.map(({ date, iso }) => {
                const active = iso === selectedDate;
                const todayChip = iso === todayISO;
                return (
                  <button key={iso} type="button" onClick={() => setSelectedDate(iso)} aria-pressed={active}
                    className={`relative flex min-h-[66px] min-w-[48px] shrink-0 snap-start flex-col items-center justify-center rounded-xl px-1 py-2 transition sm:min-h-[74px] sm:min-w-0 sm:flex-1 ${active ? "bg-[#8953F2] text-white shadow-lg shadow-[#8953F2]/25" : "bg-white/[.055] text-white/75 hover:bg-white/10 hover:text-white"}`}>
                    <span className={`text-[9px] font-bold uppercase tracking-wide sm:text-[10px] ${active ? "text-white/75" : "text-white/50"}`}>{WEEKDAYS[weekdayIndex(date)].slice(0, 2)}</span>
                    <span className="mt-0.5 text-lg font-black leading-none sm:text-xl">{date.getDate()}</span>
                    <span className={`mt-1 text-[8px] uppercase tracking-wider sm:text-[9px] ${active ? "text-white/75" : "text-white/45"}`}>{date.toLocaleDateString("ru-RU", { month: "short" }).replace(".", "")}</span>
                    {todayChip && <span className={`absolute bottom-1 h-1 w-1 rounded-full ${active ? "bg-[#98FF98]" : "bg-[#98FF98]"}`} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-7 sm:px-6 sm:pt-9">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-primary">На выбранную дату</p>
            <h2 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">{formatDurationLabel(selected)}</h2>
          </div>
          <div className="flex items-center gap-4 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> Премьера</span>
            <span className="inline-flex items-center gap-1.5"><Radio className="h-3.5 w-3.5 text-red-500" /> Прямой эфир</span>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />)}</div>
        ) : isError ? (
          <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-6 text-sm text-muted-foreground">Не удалось загрузить программу передач. Попробуйте обновить страницу.</div>
        ) : programs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
            <CalendarDays className="mx-auto h-8 w-8 text-muted-foreground/50" />
            <h3 className="mt-4 text-lg font-bold">Программа пока не опубликована</h3>
            <p className="mt-1 text-sm text-muted-foreground">На выбранную дату сетка передач ещё не заполнена.</p>
          </div>
        ) : (
          <div className="relative">
            <div className="absolute bottom-8 left-[31px] top-8 w-px bg-border sm:left-[43px]" />
            <div className="space-y-2 sm:space-y-3">
              {programs.map((item) => {
                const isCurrent = item.id === currentProgramId;
                const isNext = item.id === nextProgramId;
                return (
                  <article key={item.id} className={`relative grid grid-cols-[48px_1fr] gap-3 rounded-2xl border p-3 transition sm:grid-cols-[66px_1fr] sm:gap-4 sm:p-4 ${isCurrent ? "border-[#8953F2]/45 bg-[#8953F2]/[.07] shadow-sm" : "border-border bg-card hover:border-primary/25 hover:shadow-sm"}`}>
                    <div className="relative z-10 flex flex-col items-center pt-1">
                      <span className={`text-sm font-black tabular-nums sm:text-base ${isCurrent ? "text-[#8953F2]" : "text-foreground"}`}>{item.timeSlot}</span>
                      <span className={`mt-2 h-2.5 w-2.5 rounded-full border-[3px] bg-background ${isCurrent ? "border-[#8953F2] ring-4 ring-[#8953F2]/10" : "border-border"}`} />
                    </div>
                    <div className="flex min-w-0 items-start gap-3 sm:gap-4">
                      {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-[76px] w-[112px] shrink-0 rounded-xl object-cover sm:h-[88px] sm:w-[138px]" /> : <div className="grid h-[76px] w-[112px] shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#282524] to-[#4b375f] text-[10px] font-black uppercase tracking-[.15em] text-white/75 sm:h-[88px] sm:w-[138px]">FTCTV</div>}
                      <div className="min-w-0 flex-1 pt-0.5">
                        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                          {isCurrent && <span className="rounded-full bg-[#98FF98] px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#282524]">Сейчас</span>}
                          {isNext && !isCurrent && <span className="rounded-full bg-[#8953F2]/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#8953F2]">Скоро</span>}
                          {item.isPremiere && <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-600"><Star className="h-3 w-3 fill-current" /> Премьера</span>}
                          {item.isLiveShow && <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-red-600"><Radio className="h-3 w-3" /> Прямой эфир</span>}
                          {item.programAgeRating && <span className="rounded bg-[#98FF98] px-1.5 py-0.5 text-[9px] font-black text-[#282524]">{item.programAgeRating}</span>}
                        </div>
                        <h3 className="line-clamp-2 text-sm font-extrabold leading-snug sm:text-base">{item.programId && item.programPublished ? <Link href={`/programs/${item.programId}`} className="transition hover:text-primary">{item.title}</Link> : item.title}</h3>
                        {(item.genre || item.description) && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{item.genre}{item.genre && item.description ? " · " : ""}{item.description}</p>}
                        {item.date && <p className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-muted-foreground"><Clock3 className="h-3 w-3" />{item.date}</p>}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
