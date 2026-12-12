import { Clock } from "lucide-react";
import { useEffect, useState } from "react";

type Countdown = { hours: number; minutes: number; seconds: number };

export default function Maintenance({ endsAt, message }: { endsAt?: string | null; message?: string }) {
  const [timeLeft, setTimeLeft] = useState<Countdown>({ hours: 0, minutes: 0, seconds: 0 });
  const [countdownExpired, setCountdownExpired] = useState(false);

  useEffect(() => {
    if (!endsAt) return;
    const update = () => {
      const distance = new Date(endsAt).getTime() - Date.now();
      if (!Number.isFinite(distance) || distance <= 0) {
        setCountdownExpired(true);
        setTimeLeft({ hours: 0, minutes: 0, seconds: 0 });
        return;
      }

      setCountdownExpired(false);
      setTimeLeft({
        hours: Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
        minutes: Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60)),
        seconds: Math.floor((distance % (1000 * 60)) / 1000),
      });
    };

    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [endsAt]);

  const units: Array<{ key: keyof Countdown; label: string }> = [
    { key: "hours", label: "ч" },
    { key: "minutes", label: "м" },
    { key: "seconds", label: "с" },
  ];

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center overflow-x-hidden bg-zinc-950 p-4 text-center font-sans sm:p-6">
      <style>{`@keyframes countdownDigit { from { opacity: .35; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } } @media (prefers-reduced-motion: reduce) { .countdown-digit { animation: none !important; } }`}</style>
      <div className="flex w-full max-w-md min-w-0 flex-col items-center animate-in fade-in zoom-in duration-700">
        <div className="w-full min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 backdrop-blur-sm sm:p-8">
          <Clock className="mx-auto mb-6 h-12 w-12 text-primary animate-pulse" />
          <h1 className="mb-4 break-words text-base font-semibold leading-relaxed text-white sm:text-lg" style={{ overflowWrap: "break-word" }}>
            {message || "На сайте проводятся плановые профилактические работы"}
          </h1>

          {endsAt && (
            <div className="inline-flex w-full max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg border border-zinc-800 bg-zinc-950 p-3 sm:p-4">
              <span className="text-xs font-semibold uppercase text-zinc-500">Осталось:</span>
              {countdownExpired ? (
                <span className="font-sans text-lg font-semibold text-primary sm:text-xl">Скоро завершится</span>
              ) : (
                <span className="inline-flex items-baseline gap-2 font-sans text-xl font-semibold tabular-nums tracking-wide text-primary sm:text-2xl" aria-label={`${timeLeft.hours} часов ${timeLeft.minutes} минут ${timeLeft.seconds} секунд`}>
                  {units.map(({ key, label }) => (
                    <span key={key} className="inline-flex items-baseline gap-0.5">
                      <span
                        key={`${key}-${timeLeft[key]}`}
                        className="countdown-digit inline-block"
                        style={{ animation: "countdownDigit 260ms cubic-bezier(.2,.7,.25,1) both" }}
                      >
                        {String(timeLeft[key]).padStart(2, "0")}
                      </span>
                      <span className="text-sm font-medium">{label}</span>
                    </span>
                  ))}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
