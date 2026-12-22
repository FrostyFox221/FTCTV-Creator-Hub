import { useEffect, useMemo, useState } from "react";
import { useGetSchedule } from "@workspace/api-client-react";
import { Link } from "wouter";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from "lucide-react";

type DatedScheduleItem = {
  id: number;
  dayOfWeek: number;
  timeSlot: string;
  title: string;
  description?: string | null;
  genre?: string | null;
  programType?: string | null;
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
const WEEKDAY_ABBREVIATIONS = ["ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ", "ВС"];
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
            </div>
          </div>

          <div className="mt-8 rounded-2xl border border-white/10 bg-white/[.04] p-3 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white/90">{dateLabel(dates[0].date)} — {dateLabel(dates[13].date)}</p>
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
                    <span className={`text-[9px] font-bold uppercase tracking-wide sm:text-[10px] ${active ? "text-white/75" : "text-white/50"}`}>{WEEKDAY_ABBREVIATIONS[weekdayIndex(date)]}</span>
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
            <h2 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">{formatDurationLabel(selected)}</h2>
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
            <p className="mt-1 text-sm text-muted-foreground">Сетка передач ещё не заполнена.</p>
          </div>
        ) : (
          <div className="space-y-2 sm:space-y-3">
            {programs.map((item) => {
              const isCurrent = item.id === currentProgramId;
              const isNext = item.id === nextProgramId;
              const isFeatured = item.isPremiere || item.isLiveShow;
              const featuredBorder = item.isLiveShow
                ? "border-red-500 bg-red-500/[.035]"
                : "border-yellow-400 bg-yellow-400/[.035]";
              return (
                <article key={item.id} className={`grid grid-cols-[84px_minmax(0,1fr)] items-start gap-3 px-1 py-4 transition sm:grid-cols-[96px_minmax(0,1fr)] sm:gap-5 sm:px-4 sm:py-5 ${isFeatured ? `rounded-2xl border-2 ${featuredBorder}` : "border-b border-border"}`}>
                  <div className="flex min-w-0 flex-col items-start pt-0.5">
                    <span className={`whitespace-nowrap text-[1.4rem] font-medium leading-none tabular-nums tracking-tight sm:text-3xl ${isCurrent ? "text-primary" : "text-foreground"}`}>{item.timeSlot}</span>
                    {item.isPremiere && <span className="mt-2 inline-flex max-w-full items-center whitespace-nowrap rounded-md bg-yellow-400 px-1.5 py-1 text-[9px] font-black leading-none tracking-tight text-black sm:text-[10px]">Премьера</span>}
                    {item.isLiveShow && <span className="mt-1 inline-flex max-w-full items-center whitespace-nowrap rounded-md bg-red-600 px-1 py-1 text-[7px] font-black leading-none tracking-tight text-white sm:text-[10px]">Прямой эфир</span>}
                  </div>
                  <div className="min-w-0 pt-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {(isCurrent || (isNext && !isCurrent)) && <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                          {isCurrent && <span className="rounded-full bg-[#98FF98] px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#282524]">Сейчас</span>}
                          {isNext && !isCurrent && <span className="rounded-full bg-[#8953F2]/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#8953F2]">Скоро</span>}
                        </div>}
                        <h3 className="line-clamp-2 text-base font-extrabold leading-snug sm:text-xl">{item.programId && item.programPublished ? <Link href={`/programs/${item.programId}`} className="transition hover:text-primary">{item.title}</Link> : item.title}</h3>
                      </div>
                      {item.programAgeRating && <span className="mt-0.5 shrink-0 rounded-full border border-muted-foreground/40 px-1.5 py-1 text-[9px] font-bold leading-none text-muted-foreground sm:text-[10px]">{item.programAgeRating}</span>}
                    </div>
                    {((item.programType || item.genre) || item.description) && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.programType || item.genre}{(item.programType || item.genre) && item.description ? " · " : ""}{item.description}</p>}
                    {item.date && <p className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-muted-foreground"><Clock3 className="h-3 w-3" />{item.date}</p>}
                    {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" className="mt-4 aspect-video w-full max-w-[440px] rounded-xl object-cover" /> : <div className="mt-4 grid aspect-video w-full max-w-[440px] place-items-center rounded-xl bg-gradient-to-br from-[#282524] to-[#4b375f] text-xs font-black uppercase tracking-[.15em] text-white/75">FTCTV</div>}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
