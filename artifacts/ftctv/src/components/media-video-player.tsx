import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  Maximize, Minimize, Pause, PictureInPicture2, Play, Settings2,
  Volume2, VolumeX,
} from "lucide-react";

export type MediaVideoQuality = { label: string; src: string };

export function getMediaVideoQualities(value: unknown): MediaVideoQuality[] {
  if (!value || typeof value !== "object") return [];
  const candidates = (value as { qualitySources?: unknown }).qualitySources;
  if (!Array.isArray(candidates)) return [];
  return candidates.filter((item): item is MediaVideoQuality =>
    !!item && typeof item === "object" &&
    typeof (item as MediaVideoQuality).label === "string" &&
    typeof (item as MediaVideoQuality).src === "string" &&
    (item as MediaVideoQuality).src.length > 0
  );
}

type MediaVideoPlayerProps = {
  src: string;
  poster?: string | null;
  className?: string;
  autoPlay?: boolean;
  qualities?: MediaVideoQuality[];
};

function clock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export default function MediaVideoPlayer({ src, poster, className = "", autoPlay = false, qualities = [] }: MediaVideoPlayerProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pendingRestoreRef = useRef<{ time: number; wasPlaying: boolean } | null>(null);
  const [activeSrc, setActiveSrc] = useState(src);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [inPip, setInPip] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    setActiveSrc(src);
    setCurrentTime(0);
    setError(false);
  }, [src]);

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(document.fullscreenElement === frameRef.current);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onEnterPip = () => setInPip(true);
    const onLeavePip = () => setInPip(false);
    video.addEventListener("enterpictureinpicture", onEnterPip);
    video.addEventListener("leavepictureinpicture", onLeavePip);
    return () => {
      video.removeEventListener("enterpictureinpicture", onEnterPip);
      video.removeEventListener("leavepictureinpicture", onLeavePip);
    };
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => setPlaying(false));
    else video.pause();
  };

  const onQualityChange = (nextSrc: string) => {
    const video = videoRef.current;
    if (!video || nextSrc === activeSrc) return;
    pendingRestoreRef.current = { time: video.currentTime, wasPlaying: !video.paused };
    setActiveSrc(nextSrc);
    setSettingsOpen(false);
  };

  const onMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    setDuration(Number.isFinite(video.duration) ? video.duration : 0);
    const pending = pendingRestoreRef.current;
    if (pending) {
      video.currentTime = Math.min(pending.time, Number.isFinite(video.duration) ? video.duration : pending.time);
      pendingRestoreRef.current = null;
      if (pending.wasPlaying) void video.play().catch(() => setPlaying(false));
    }
  };

  const togglePip = async () => {
    const video = videoRef.current as (HTMLVideoElement & { webkitSetPresentationMode?: (mode: string) => void; webkitPresentationMode?: string }) | null;
    if (!video) return;
    try {
      if (document.pictureInPictureElement === video) await document.exitPictureInPicture();
      else if (document.pictureInPictureEnabled && video.requestPictureInPicture) await video.requestPictureInPicture();
      else if (video.webkitSetPresentationMode) video.webkitSetPresentationMode(video.webkitPresentationMode === "picture-in-picture" ? "inline" : "picture-in-picture");
    } catch {
      // Some browsers only allow PiP after playback has started or from a user gesture.
    }
  };

  const toggleFullscreen = async () => {
    if (!frameRef.current) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await frameRef.current.requestFullscreen();
    } catch {
      // Fullscreen can be restricted by the browser or embedding context.
    }
  };

  const handleKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement || event.target instanceof HTMLSelectElement) return;
    const video = videoRef.current;
    if (!video) return;
    if (event.code === "Space" || event.key.toLowerCase() === "k") { event.preventDefault(); togglePlay(); }
    if (event.key === "ArrowLeft") { event.preventDefault(); video.currentTime = Math.max(0, video.currentTime - 10); }
    if (event.key === "ArrowRight") { event.preventDefault(); video.currentTime = Math.min(video.duration || Infinity, video.currentTime + 10); }
    if (event.key.toLowerCase() === "m") { event.preventDefault(); setMuted((value) => !value); }
  };

  const hasPip = typeof document !== "undefined" && (
    ("pictureInPictureEnabled" in document && document.pictureInPictureEnabled) ||
    (typeof HTMLVideoElement !== "undefined" && "webkitSupportsPresentationMode" in HTMLVideoElement.prototype)
  );
  const selectedQuality = qualities.find((quality) => quality.src === activeSrc)?.label ?? "Исходное";

  return (
    <div ref={frameRef} onKeyDown={handleKeys} tabIndex={0} className={`group/player relative isolate overflow-hidden rounded-2xl bg-black text-white outline-none focus-visible:ring-2 focus-visible:ring-primary ${className}`}>
      <video
        ref={videoRef}
        src={activeSrc}
        poster={poster || undefined}
        autoPlay={autoPlay}
        preload="metadata"
        playsInline
        className="block aspect-video h-full w-full object-contain"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onDurationChange={onMetadata}
        onLoadedMetadata={onMetadata}
        onVolumeChange={(event) => { setVolume(event.currentTarget.volume); setMuted(event.currentTarget.muted); }}
        onEnded={() => setPlaying(false)}
        onError={() => setError(true)}
      />

      {!playing && !error && (
        <button type="button" onClick={togglePlay} aria-label="Воспроизвести" className="absolute inset-0 grid place-items-center bg-black/15 transition hover:bg-black/25">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-xl transition-transform hover:scale-105 sm:h-16 sm:w-16"><Play className="ml-1 h-6 w-6 fill-current sm:h-7 sm:w-7" /></span>
        </button>
      )}
      {error && <div className="absolute inset-0 grid place-items-center bg-black/75 p-6 text-center text-sm text-white/80">Не удалось воспроизвести этот файл в браузере.</div>}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-3 pb-3 pt-12 opacity-100 transition-opacity sm:px-4 sm:pb-4 sm:group-hover/player:opacity-100 md:opacity-0 md:group-hover/player:opacity-100 md:group-focus-within/player:opacity-100">
        <div className="pointer-events-auto">
          <input
            aria-label="Позиция воспроизведения"
            type="range" min={0} max={duration || 0} step={0.1} value={Math.min(currentTime, duration || currentTime)}
            onChange={(event) => { const value = Number(event.target.value); if (videoRef.current) videoRef.current.currentTime = value; setCurrentTime(value); }}
            className="mb-2 h-1.5 w-full cursor-pointer accent-primary"
          />
          <div className="flex items-center gap-1 sm:gap-2">
            <button type="button" onClick={togglePlay} aria-label={playing ? "Пауза" : "Воспроизвести"} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-white/15"><span className="sr-only">{playing ? "Пауза" : "Воспроизвести"}</span>{playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}</button>
            <button type="button" onClick={() => { const v = videoRef.current; if (v) v.currentTime = Math.max(0, v.currentTime - 10); }} aria-label="Назад на 10 секунд" className="hidden h-9 rounded-lg px-2 text-xs font-bold hover:bg-white/15 sm:block">−10</button>
            <button type="button" onClick={() => { const v = videoRef.current; if (v) v.currentTime = Math.min(v.duration || Infinity, v.currentTime + 10); }} aria-label="Вперёд на 10 секунд" className="hidden h-9 rounded-lg px-2 text-xs font-bold hover:bg-white/15 sm:block">+10</button>
            <span className="min-w-[72px] text-[11px] tabular-nums text-white/85">{clock(currentTime)} <span className="text-white/45">/</span> {clock(duration)}</span>
            <div className="flex-1" />
            <button type="button" onClick={() => { const v = videoRef.current; if (!v) return; v.muted = !v.muted; }} aria-label={muted || volume === 0 ? "Включить звук" : "Выключить звук"} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-white/15">{muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}</button>
            <div className="hidden w-20 sm:block"><input aria-label="Громкость" type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume} onChange={(event) => { const next = Number(event.target.value); if (videoRef.current) { videoRef.current.volume = next; videoRef.current.muted = next === 0; } setVolume(next); setMuted(next === 0); }} className="h-1 w-full cursor-pointer accent-white" /></div>
            <div className="relative">
              <button type="button" onClick={() => setSettingsOpen((value) => !value)} aria-label="Настройки видео" aria-expanded={settingsOpen} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/15"><Settings2 className="h-4 w-4" /></button>
              {settingsOpen && <div className="absolute bottom-11 right-0 z-20 w-48 rounded-xl border border-white/10 bg-zinc-950/95 p-3 shadow-2xl backdrop-blur">
                <label className="mb-3 block text-[10px] font-bold uppercase tracking-wider text-white/55">Скорость</label>
                <select value={speed} onChange={(event) => { const next = Number(event.target.value); setSpeed(next); if (videoRef.current) videoRef.current.playbackRate = next; }} className="mb-3 w-full rounded-lg border border-white/10 bg-zinc-800 px-2.5 py-2 text-sm text-white outline-none focus:border-primary">
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => <option key={rate} value={rate}>{rate === 1 ? "Обычная" : `${rate}×`}</option>)}
                </select>
                {qualities.length > 1 && <><label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-white/55">Качество</label><select value={activeSrc} onChange={(event) => onQualityChange(event.target.value)} className="w-full rounded-lg border border-white/10 bg-zinc-800 px-2.5 py-2 text-sm text-white outline-none focus:border-primary"><option value={src}>Исходное</option>{qualities.map((quality) => <option key={`${quality.label}-${quality.src}`} value={quality.src}>{quality.label}</option>)}</select><p className="mt-1.5 text-[10px] text-white/40">{selectedQuality}</p></>}
              </div>}
            </div>
            {hasPip && <button type="button" onClick={togglePip} aria-label={inPip ? "Вернуть видео на страницу" : "Картинка в картинке"} title="Картинка в картинке" className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-white/15 ${inPip ? "text-primary" : ""}`}><PictureInPicture2 className="h-4 w-4" /></button>}
            <button type="button" onClick={toggleFullscreen} aria-label={isFullscreen ? "Выйти из полноэкранного режима" : "На весь экран"} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-white/15">{isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
