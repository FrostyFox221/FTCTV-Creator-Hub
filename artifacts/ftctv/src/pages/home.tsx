import { useGetPosts, useGetBanners, useGetArticles } from "@workspace/api-client-react";
import StoriesReel from "@/components/stories-reel";
import InfoTicker from "@/components/info-ticker";
import { Link } from "wouter";
import { MonitorPlay, ChevronLeft, ChevronRight, ExternalLink, FileText } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { formatDate } from "@/lib/format";
import { getImageUrl } from "@/lib/image-url";
import LatestHourNews from "@/components/latest-hour-news";
import TelegramNewsFeed from "@/components/telegram-news-feed";
import VideoThumbnail from "@/components/video-thumbnail";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

function BannerCarousel() {
  const { data: allBanners } = useGetBanners({ query: { queryKey: ["banners"] } });
  const banners = (allBanners ?? []).filter(b => b.isEnabled);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (banners.length <= 1 || paused || reduceMotion) return;
    const timer = window.setInterval(() => setIdx(i => (i + 1) % banners.length), 10000);
    return () => window.clearInterval(timer);
  }, [banners.length, paused, reduceMotion]);

  useEffect(() => {
    setIdx(current => banners.length ? current % banners.length : 0);
  }, [banners.length]);

  if (!banners.length) return null;

  const activeIndex = idx % banners.length;
  const banner = banners[activeIndex];
  const hasAdCopy = Boolean(banner.title?.trim() || banner.text?.trim());
  const duration = reduceMotion ? 0 : 0.8;

  return (
    <section
      className="w-full border-b border-border"
      aria-label="Баннеры и рекламные материалы"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      <div className="relative w-full aspect-[21/9] max-h-[280px] overflow-hidden bg-zinc-900">
        <AnimatePresence initial={false} mode="sync">
          <motion.div
            key={`${banner.id ?? banner.title}-${activeIndex}`}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration, ease: "easeInOut" }}
          >
            {banner.imageUrl ? (
              <motion.img
                src={getImageUrl(banner.imageUrl)}
                alt={banner.title}
                className="w-full h-full object-cover"
                initial={reduceMotion ? false : { scale: 1.035 }}
                animate={{ scale: 1 }}
                transition={{ duration: reduceMotion ? 0 : 9.5, ease: "linear" }}
                onError={event => { (event.target as HTMLImageElement).style.opacity = "0"; }}
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-primary/30 to-zinc-900" />
            )}

            {hasAdCopy && <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />}
            {!hasAdCopy && banner.link && (
              <a href={banner.link} target="_blank" rel="noopener noreferrer" aria-label="Открыть баннер" className="absolute inset-0 z-[2]" />
            )}

            {hasAdCopy && <motion.div
              className="absolute bottom-0 left-0 right-0 p-3 md:p-5"
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.5, delay: reduceMotion ? 0 : 0.12, ease: "easeOut" }}
            >
              <p className="text-[8px] font-bold uppercase tracking-widest text-primary/80 mb-0.5">Реклама</p>
              {banner.link ? (
                <a href={banner.link} target="_blank" rel="noopener noreferrer" className="group">
                  <h3 className="text-white font-black text-xs md:text-sm uppercase tracking-tight leading-tight mb-0.5 group-hover:text-primary transition-colors">
                    {banner.title}
                  </h3>
                </a>
              ) : (
                <h3 className="text-white font-black text-xs md:text-sm uppercase tracking-tight leading-tight mb-0.5">{banner.title}</h3>
              )}
              {banner.text && <p className="text-zinc-300 text-[9px] md:text-[11px] font-light line-clamp-1">{banner.text}</p>}
              {banner.link && (
                <a href={banner.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 mt-2 text-[10px] font-bold text-primary uppercase tracking-wider hover:underline">
                  Подробнее <ExternalLink className="w-2.5 h-2.5" />
                </a>
              )}
            </motion.div>}
          </motion.div>
        </AnimatePresence>

        {banners.length > 1 && (
          <div className="absolute bottom-3 right-4 z-10 flex items-center gap-1.5">
            {banners.map((item, index) => (
              <button
                key={item.id ?? index}
                type="button"
                onClick={() => setIdx(index)}
                aria-label={`Показать баннер ${index + 1} из ${banners.length}`}
                aria-current={index === activeIndex ? "true" : undefined}
                className={`w-1.5 h-1.5 rounded-full transition-all duration-500 ${index === activeIndex ? "bg-white w-4" : "bg-white/40 hover:bg-white/70"}`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default function Home() {
  const { data: postsData, isLoading } = useGetPosts(
    { page: 1, limit: 1, source: 'admin' },
    { query: { queryKey: ["posts", 1, "", "admin"] } }
  );

  const featuredPost = postsData?.posts?.[0];

  // Editorial articles
  const { data: articlesData, isLoading: articlesLoading } = useGetArticles({ query: { queryKey: ["home_articles"] } });
  const latestArticles = (articlesData?.articles ?? []).slice(0, 8);
  const articlesCarouselRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const scrollArticles = (direction: -1 | 1) => {
    const carousel = articlesCarouselRef.current;
    if (!carousel) return;
    const firstSlide = carousel.querySelector<HTMLElement>("[data-article-slide]");
    const gap = Number.parseFloat(getComputedStyle(carousel).columnGap) || 0;
    carousel.scrollBy({
      left: direction * ((firstSlide?.offsetWidth ?? carousel.clientWidth) + gap),
      behavior: reduceMotion ? "auto" : "smooth",
    });
  };

  return (
    <div className="w-full">
      <InfoTicker />
      <BannerCarousel />
      <div className="md:hidden"><StoriesReel /></div>


      {/* Новости за последний час — после рекламы */}
      <LatestHourNews />
      <div className="container mx-auto px-4"><div className="border-t-2 border-[#8953F2]/30 my-1"></div></div>
      {/* Telegram-новости */}
      <TelegramNewsFeed />
      <div className="container mx-auto px-4"><div className="border-t-2 border-[#8953F2]/30 my-1"></div></div>

      <div className="container mx-auto px-4 py-5 md:py-8 flex flex-col gap-8">
        {!isLoading && featuredPost && (
          <section>
            <Link href={`/post/${featuredPost.id}`} className="group block relative rounded-xl overflow-hidden shadow-md border border-border bg-card transition-transform duration-300 hover:-translate-y-0.5 hover:shadow-lg">
              <div className="flex flex-col md:flex-row">
                <div className="w-full md:w-3/5 lg:w-2/3 aspect-[2/1] md:aspect-auto md:max-h-[260px] relative bg-muted flex-shrink-0">
                  {featuredPost.images?.[0] ? (
                    <img src={getImageUrl(featuredPost.images[0])} alt={featuredPost.title} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" loading="lazy" />
                  ) : featuredPost.videoUrl ? (
                    <VideoThumbnail key={featuredPost.videoUrl} src={featuredPost.videoUrl} alt={`Кадр из видео: ${featuredPost.title}`} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-secondary/50">
                      <img src="/logo.png" alt="FTCTV" className="h-12 opacity-10 grayscale" />
                    </div>
                  )}
                  {featuredPost.videoUrl && (
                    <div className="absolute top-3 left-3 bg-black/80 backdrop-blur-sm px-2.5 py-1 rounded-full text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 shadow-lg">
                      <MonitorPlay className="w-3 h-3" /> Видео
                    </div>
                  )}
                </div>
                <div className="w-full md:w-2/5 lg:w-1/3 p-4 md:p-5 lg:p-6 flex flex-col justify-center">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded">
                      {featuredPost.source === 'telegram' ? 'Telegram' : 'Редакция'}
                    </span>
                    <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                      {formatDate(featuredPost.createdAt)}
                    </span>
                  </div>
                  <h3 className="text-xl md:text-2xl font-black leading-tight mb-2 group-hover:text-primary transition-colors line-clamp-3">
                    {featuredPost.title}
                  </h3>
                  <p className="text-muted-foreground font-light text-sm line-clamp-2 mb-3">
                    {featuredPost.content.substring(0, 120)}...
                  </p>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary mt-auto">
                    Читать далее <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
              </div>
            </Link>
          </section>
        )}


        {/* Карусель последних редакционных статей */}
        <section aria-label="Статьи редакции">
          <div className="flex items-center justify-between mb-5 border-b pb-3 gap-3">
            <h2 className="text-xl md:text-2xl font-black uppercase tracking-tight">Статьи редакции</h2>
            <div className="flex items-center gap-2 shrink-0">
              {latestArticles.length > 3 && !articlesLoading && (
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => scrollArticles(-1)} aria-label="Предыдущие статьи" className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-border hover:bg-muted transition-colors">
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => scrollArticles(1)} aria-label="Следующие статьи" className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-border hover:bg-muted transition-colors">
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
              <Link href="/media/articles" className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-primary hover:underline">
                Все статьи <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
          {articlesLoading ? (
            <div className="flex gap-4 md:gap-5 overflow-hidden">
              {[1, 2, 3].map((i) => (
                <div key={i} className="animate-pulse flex-none w-[88%] sm:w-[48%] lg:w-[calc((100%-2.5rem)/3)] flex flex-col gap-3 rounded-2xl border p-5">
                  <div className="bg-muted h-6 w-3/4 rounded" />
                  <div className="bg-muted h-4 w-full rounded" />
                  <div className="bg-muted h-4 w-2/3 rounded" />
                </div>
              ))}
            </div>
          ) : latestArticles.length === 0 ? (
            <div className="text-center py-12 border rounded-2xl bg-card border-dashed">
              <p className="text-muted-foreground text-sm">Статей пока нет</p>
            </div>
          ) : (
            <div
              ref={articlesCarouselRef}
              className="flex gap-4 md:gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              role="region"
              aria-label="Карусель статей редакции"
              tabIndex={0}
            >
              {latestArticles.map((article) => (
                <Link
                  key={article.id}
                  data-article-slide
                  href={`/media/articles/${article.id}`}
                  className="group flex flex-col flex-none snap-start w-[88%] sm:w-[48%] lg:w-[calc((100%-2.5rem)/3)] min-h-[230px] bg-card rounded-2xl overflow-hidden border border-border shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
                >
                  <div className="relative aspect-[16/9] max-h-44 w-full shrink-0 overflow-hidden bg-gradient-to-br from-primary/15 via-muted to-card">
                    {article.mediaUrl && !(/\.(mp4|webm)/i.test(article.mediaUrl) || /type=video/i.test(article.mediaUrl)) ? (
                      <img src={getImageUrl(article.mediaUrl)} alt={article.title} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" loading="lazy" />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-primary/70">
                        {article.mediaUrl ? <MonitorPlay className="h-9 w-9" /> : <FileText className="h-9 w-9" />}
                        <span className="text-[10px] font-bold uppercase tracking-[0.18em]">{article.mediaUrl ? "Видео" : "Статья"}</span>
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
                  </div>
                  <div className="flex flex-col flex-grow p-4 md:p-5">
                    <div className="flex items-center gap-3 mb-3">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded">Редакция</span>
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">{formatDate(article.createdAt)}</span>
                    </div>
                    <h3 className="text-lg md:text-xl font-bold leading-snug mb-3 group-hover:text-primary transition-colors line-clamp-2">{article.title}</h3>
                    <p className="text-muted-foreground text-sm font-light line-clamp-3 mb-4 mt-auto">
                      {article.content.replace(/<[^>]+>/g, "").slice(0, 120)}...
                    </p>
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                      Читать <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
