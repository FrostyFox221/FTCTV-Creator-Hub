import { useState } from "react";
import { MonitorPlay } from "lucide-react";

function youtubeThumbnail(url: string): string | null {
  try {
    const parsed = new URL(url);
    let id = "";
    if (parsed.hostname === "youtu.be") {
      id = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    } else if (parsed.hostname.endsWith("youtube.com") || parsed.hostname.endsWith("youtube-nocookie.com")) {
      id = parsed.searchParams.get("v") ?? parsed.pathname.match(/^\/(?:embed|shorts)\/([^/?]+)/)?.[1] ?? "";
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
  } catch {
    return null;
  }
}

/** Shows a still frame only; the post detail page remains the place to play the video. */
export default function VideoThumbnail({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const youtubePoster = youtubeThumbnail(src);

  if (youtubePoster && !failed) {
    return <img src={youtubePoster} alt={alt} className={className} loading="lazy" onError={() => setFailed(true)} />;
  }

  if (!youtubePoster && !failed) {
    return (
      <video
        src={src}
        muted
        playsInline
        preload="auto"
        controls={false}
        disablePictureInPicture
        aria-label={alt}
        className={className}
        onLoadedData={event => event.currentTarget.pause()}
        onError={() => setFailed(true)}
      />
    );
  }

  return <div className={`flex items-center justify-center bg-black/10 ${className}`} aria-label={alt}><MonitorPlay className="h-10 w-10 text-white/70" /></div>;
}
