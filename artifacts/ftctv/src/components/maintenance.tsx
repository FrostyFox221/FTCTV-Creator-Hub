export default function Maintenance({ message }: { message?: string; endsAt?: string | null }) {
  const musicSource = `${import.meta.env.BASE_URL.replace(/\/?$/, "/")}maintenance-music.mp3`;
  const displayMessage = message?.trim() || "На сайте проводятся плановые профилактические работы.";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-background px-5 py-12 text-center text-foreground">
      <p className="max-w-2xl text-lg font-medium leading-relaxed sm:text-2xl">
        {displayMessage}
      </p>
      <audio
        controls
        preload="metadata"
        src={musicSource}
        aria-label="Музыка"
        className="w-full max-w-xs"
        style={{ colorScheme: "dark" }}
      />
    </main>
  );
}
