import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "wouter";
import { CalendarDays, ChevronLeft, ExternalLink, Film, Users } from "lucide-react";
import { SavePageButton } from "@/components/save-page-button";
import { apiFetch } from "@/lib/api-url";

type ProgramDetailsData = {
  id: number;
  title: string;
  posterUrl?: string | null;
  ageRating?: string | null;
  genre?: string | null;
  creators?: string | null;
  cast?: string | null;
  description?: string | null;
  country?: string | null;
  releaseYear?: number | null;
  durationMinutes?: number | null;
  trailerUrl?: string | null;
  lastAiredAt?: string | null;
};

function fetchProgram(id: string): Promise<ProgramDetailsData> {
  return apiFetch(`/api/programs/${id}`).then(async response => {
    if (!response.ok) throw new Error(response.status === 404 ? "Программа не найдена" : "Не удалось загрузить страницу программы");
    return response.json();
  });
}
function displayDate(value?: string | null) {
  if (!value) return "Пока не выходила в эфир";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day, 12).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

export default function ProgramDetail() {
  const { id = "" } = useParams<{ id: string }>();
  const { data: program, isLoading, isError } = useQuery({ queryKey: ["program", id], queryFn: () => fetchProgram(id), enabled: !!id });

  if (isLoading) return <main className="container mx-auto max-w-5xl px-4 py-10"><div className="grid animate-pulse gap-8 md:grid-cols-[320px_1fr]"><div className="aspect-[2/3] rounded-2xl bg-muted" /><div className="space-y-4"><div className="h-10 rounded bg-muted" /><div className="h-5 w-1/2 rounded bg-muted" /><div className="h-40 rounded bg-muted" /></div></div></main>;
  if (isError || !program) return <main className="container mx-auto max-w-4xl px-4 py-20 text-center"><p className="text-muted-foreground">Страница программы не найдена или временно недоступна.</p><Link href="/media/schedule" className="mt-4 inline-flex text-sm font-bold text-primary hover:underline">Вернуться к программе передач</Link></main>;

  const trailerUrl = program.trailerUrl && /^https:\/\//i.test(program.trailerUrl) ? program.trailerUrl : null;
  const details = [
    ["Год", program.releaseYear ? String(program.releaseYear) : null],
    ["Страна", program.country],
    ["Жанр", program.genre],
    ["Возраст", program.ageRating],
    ["Продолжительность", program.durationMinutes ? `${program.durationMinutes} мин` : null],
    ["Последний показ на FTCTV", displayDate(program.lastAiredAt)],
  ].filter(([, value]) => value);

  return (
    <main className="mx-auto max-w-6xl px-4 py-7 sm:py-10">
      <div className="mb-6 flex items-center gap-3"><Link href="/media/schedule" aria-label="Назад к программе передач" className="grid h-10 w-10 place-items-center rounded-full border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground"><ChevronLeft className="h-5 w-5" /></Link><p className="text-xs font-bold uppercase tracking-[.18em] text-primary">О программе</p></div>
      <article className="overflow-hidden rounded-3xl border border-[#413d3b] bg-[#282524] text-white shadow-2xl shadow-black/20">
        <section className="relative isolate min-h-[440px] overflow-hidden bg-gradient-to-br from-[#39343d] via-[#4b375f] to-[#282524] sm:min-h-[510px] lg:min-h-[570px]">
          {program.posterUrl ? <img src={program.posterUrl} alt={program.title} className="absolute inset-0 -z-20 h-full w-full object-cover object-center" /> : <div className="absolute inset-0 -z-20 grid place-items-center bg-gradient-to-br from-[#353130] via-[#49356b] to-[#282524]"><Film className="h-24 w-24 text-[#98FF98]/45" /></div>}
          <div aria-hidden="true" className="absolute inset-0 -z-10" style={{ background: "linear-gradient(180deg, rgba(40,37,36,.10) 0%, rgba(40,37,36,.16) 30%, rgba(40,37,36,.72) 66%, #282524 100%)" }} />
          {program.ageRating && <span className="absolute right-5 top-5 rounded-lg bg-[#98FF98] px-3 py-1.5 text-sm font-black text-[#282524] sm:right-8 sm:top-8">{program.ageRating}</span>}
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-6 pb-8 sm:px-10 sm:pb-10 lg:px-14 lg:pb-12">
            <div className="min-w-0">
              <h1 className="max-w-4xl text-3xl font-black leading-tight tracking-tight text-white drop-shadow-lg sm:text-4xl lg:text-6xl">{program.title}</h1>
              {program.genre && <p className="mt-3 text-sm font-semibold text-white/75 sm:text-base">{program.genre}</p>}
            </div>
            <SavePageButton className="border-white/30 bg-black/25 text-white hover:border-white/60 hover:bg-black/50 hover:text-white" />
          </div>
        </section>
        <div className="bg-[#282524] px-5 pb-7 sm:px-10 sm:pb-10 lg:px-14 lg:pb-12">
          {program.description && <p className="max-w-4xl whitespace-pre-line text-sm leading-7 text-white/80 sm:text-base">{program.description}</p>}

          <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {details.map(([label, value]) => <div key={label} className="rounded-xl border border-white/10 bg-[#33302f] p-3.5"><p className="text-[10px] font-bold uppercase tracking-wider text-white/50">{label}</p><p className="mt-1 text-sm font-semibold text-white">{value}</p></div>)}
          </div>

          {(program.creators || program.cast) && <div className="mt-7 space-y-5 border-t border-white/10 pt-6">
            {program.creators && <section><h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white"><Users className="h-4 w-4 text-[#98FF98]" /> Авторы и создатели</h2><p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-white/65">{program.creators}</p></section>}
            {program.cast && <section><h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white"><Users className="h-4 w-4 text-[#98FF98]" /> В ролях / участники</h2><p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-white/65">{program.cast}</p></section>}
          </div>}

          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/media/schedule" className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-xs font-black uppercase tracking-wider text-primary-foreground transition hover:opacity-90"><CalendarDays className="h-4 w-4" /> Смотреть в сетке</Link>
            {trailerUrl && <a href={trailerUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-white/10"><ExternalLink className="h-4 w-4" /> Трейлер</a>}
          </div>
        </div>
      </article>
    </main>
  );
}
