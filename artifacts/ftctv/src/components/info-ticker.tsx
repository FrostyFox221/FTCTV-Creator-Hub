import { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Sun, Wind, MapPin, ChevronDown, Search, TrendingUp, ChevronUp, X, CalendarDays, Droplets, ArrowDownRight, ArrowUpRight } from "lucide-react";
import { apiFetch } from "@/lib/api-url";

const CITIES = [
  "Абакан","Анапа","Архангельск","Астана","Астрахань","Алматы","Ашхабад",
  "Баку","Барнаул","Белгород","Биробиджан","Бишкек","Благовещенск","Братск","Брянск",
  "Великий Новгород","Владивосток","Владикавказ","Владимир","Волгоград","Вологда","Воронеж",
  "Грозный","Душанбе",
  "Екатеринбург","Ереван",
  "Иваново","Ижевск","Иркутск",
  "Йошкар-Ола",
  "Казань","Калининград","Калуга","Кемерово","Киров","Кишинёв",
  "Комсомольск-на-Амуре","Кострома","Краснодар","Красноярск","Курган","Курск",
  "Липецк",
  "Магадан","Магнитогорск","Махачкала","Минск","Москва","Мурманск",
  "Набережные Челны","Нижний Новгород","Новокузнецк","Новосибирск","Норильск",
  "Омск","Орёл","Оренбург",
  "Пенза","Пермь","Петрозаводск","Петропавловск-Камчатский","Псков",
  "Ростов-на-Дону","Рязань",
  "Самара","Санкт-Петербург","Саранск","Саратов","Смоленск","Сочи","Ставрополь","Сургут","Сыктывкар",
  "Тамбов","Ташкент","Тбилиси","Тверь","Тольятти","Томск","Тула","Тюмень",
  "Улан-Удэ","Ульяновск","Уфа",
  "Хабаровск","Чебоксары","Челябинск","Череповец","Чита",
  "Южно-Сахалинск","Якутск","Ярославль",
].sort((a, b) => a.localeCompare(b, "ru"));


function WeatherIcon({ code, className }: { code: number; className?: string }) {
  const cls = className || "w-4 h-4";
  // Open-Meteo uses WMO codes; wttr.in uses its own codes (e.g. 113/116).
  if (code === 0 || code === 113) return <Sun className={cls} />;
  if ([1, 116].includes(code)) return <CloudSun className={cls} />;
  if ([2, 3, 119, 122].includes(code)) return <Cloud className={cls} />;
  if ([45, 48, 143, 248, 260].includes(code)) return <CloudFog className={cls} />;
  if ([51, 53, 55, 56, 57, 182, 185, 281, 284, 317, 320, 350, 362, 365].includes(code)) return <CloudDrizzle className={cls} />;
  if ([61, 63, 65, 66, 67, 80, 81, 82, 176, 263, 266, 293, 296, 299, 302, 305, 308, 311, 314, 353, 356, 359].includes(code)) return <CloudRain className={cls} />;
  if ([71, 73, 75, 77, 85, 86, 179, 227, 230, 323, 326, 329, 332, 335, 338, 368, 371, 374, 377].includes(code)) return <CloudSnow className={cls} />;
  if ([95, 96, 99, 200, 386, 389, 392, 395].includes(code)) return <CloudLightning className={cls} />;
  return <CloudSun className={cls} />;
}

function wmoDescription(code: number): string {
  if (code === 0) return "Ясно";
  if (code === 1) return "Преимущественно ясно";
  if (code === 2) return "Переменная облачность";
  if (code === 3) return "Пасмурно";
  if ([45, 48].includes(code)) return "Туман";
  if ([51, 53, 55, 56, 57].includes(code)) return "Морось";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Дождь";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Снег";
  if ([95, 96, 99].includes(code)) return "Гроза";
  return "Облачно";
}

async function fetchBrowserWeather(city: string, signal: AbortSignal): Promise<WeatherData> {
  const geocodingUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
  geocodingUrl.search = new URLSearchParams({ name: city, count: "5", language: "ru", format: "json" }).toString();
  const geocodingResponse = await fetch(geocodingUrl, { signal });
  if (!geocodingResponse.ok) throw new Error("Не удалось найти город.");
  const geocodingData = await geocodingResponse.json();
  const matches = Array.isArray(geocodingData.results) ? geocodingData.results : [];
  const place = matches.find((item: any) => String(item.name).toLocaleLowerCase("ru") === city.toLocaleLowerCase("ru")) || matches[0];
  if (!place) throw new Error("Город не найден в погодном сервисе.");

  const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
  forecastUrl.search = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code,wind_speed_10m_max,relative_humidity_2m_mean,sunrise,sunset",
    forecast_days: "3",
    timezone: "auto",
  }).toString();
  const forecastResponse = await fetch(forecastUrl, { signal });
  if (!forecastResponse.ok) throw new Error("Не удалось получить прогноз.");
  const data = await forecastResponse.json();
  const current = data.current;
  const daily = data.daily;
  if (!current || !Array.isArray(daily?.time)) throw new Error("Сервис не вернул прогноз.");
  const toText = (value: unknown) => value == null ? "—" : String(Math.round(Number(value)));
  const toTime = (value?: string) => value?.match(/T(\d{2}:\d{2})/)?.[1] || value || null;
  const forecast: WeatherForecastDay[] = daily.time.slice(0, 3).map((date: string, index: number) => {
    const code = Number(daily.weather_code?.[index] ?? 0);
    return {
      date,
      minTemp: toText(daily.temperature_2m_min?.[index]),
      maxTemp: toText(daily.temperature_2m_max?.[index]),
      description: wmoDescription(code),
      weatherCode: code,
      windSpeed: toText(daily.wind_speed_10m_max?.[index]),
      humidity: toText(daily.relative_humidity_2m_mean?.[index]),
      rainChance: Number(daily.precipitation_probability_max?.[index] ?? 0),
      sunrise: toTime(daily.sunrise?.[index]),
      sunset: toTime(daily.sunset?.[index]),
    };
  });
  const currentCode = Number(current.weather_code ?? 0);
  return {
    temp: toText(current.temperature_2m),
    feelsLike: toText(current.apparent_temperature),
    description: wmoDescription(currentCode),
    windSpeed: toText(current.wind_speed_10m),
    humidity: toText(current.relative_humidity_2m),
    weatherCode: currentCode,
    forecast,
  };
}

interface WeatherForecastDay {
  date: string;
  minTemp: string | number;
  maxTemp: string | number;
  description: string;
  weatherCode: number;
  windSpeed: string | number;
  humidity: string | number;
  rainChance: number;
  sunrise?: string | null;
  sunset?: string | null;
}

interface WeatherData {
  temp: string;
  feelsLike: string;
  description: string;
  windSpeed: string;
  humidity: string;
  weatherCode: number;
  forecast?: WeatherForecastDay[];
}

interface CurrencyItem {
  code: string;
  value: number;
  prev: number;
  date?: string | null;
  previousDate?: string | null;
}

interface MetalItem {
  name: string;
  symbol: string;
  priceRub: number;
  previousPriceRub?: number | null;
  date?: string | null;
  previousDate?: string | null;
}

type DetailTab = "weather" | "rates" | "metals";

function formatSourceDate(value?: string | null): string {
  if (!value) return "дата не указана";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

function formatForecastDate(value: string): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return value;
  const [, year, month, day] = match;
  return new Date(Number(year), Number(month) - 1, Number(day), 12).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
}

export default function InfoTicker() {
  const [phase, setPhase] = useState(0); // 0=weather, 1=currencies, 2=metals
  const [city, setCity] = useState(() => localStorage.getItem("ftctv_ticker_city") || "Хабаровск");
  const [citySearch, setCitySearch] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [rates, setRates] = useState<CurrencyItem[] | null>(null);
  const [metals, setMetals] = useState<MetalItem[] | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [ratesLoading, setRatesLoading] = useState(true);
  const [metalsLoading, setMetalsLoading] = useState(true);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsMinimized, setDetailsMinimized] = useState(false);
  const [detailTab, setDetailTab] = useState<DetailTab>("weather");
  const tickerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [dropdownPos, setDropdownPos] = useState<{top:number;right:number}|null>(null);

  // The ticker pauses while its expanded details window is open.
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 768px)");
    const isMobile = () => mq.matches;
    if (isMobile()) setPhase(0);
    if (detailsOpen) return;
    const t = setInterval(() => {
      if (!isMobile()) setPhase((p) => (p + 1) % 3);
      else setPhase(0);
    }, 10000);
    const onResize = () => { if (isMobile()) setPhase(0); };
    mq.addEventListener("change", onResize);
    return () => { clearInterval(t); mq.removeEventListener("change", onResize); };
  }, [detailsOpen]);

  // Save city
  useEffect(() => {
    localStorage.setItem("ftctv_ticker_city", city);
  }, [city]);

  // Rates/metals use the site API. Weather also has a browser-side Open-Meteo fallback,
  // so the forecast keeps working if the API server is offline or still on an older build.
  useEffect(() => {
    setWeatherLoading(true);
    setRatesLoading(true);
    setMetalsLoading(true);
    const ctrl = new AbortController();
    let apiHasForecast = false;
    let browserWeather: WeatherData | null = null;

    const browserWeatherTask = fetchBrowserWeather(city, ctrl.signal).then((result) => {
      browserWeather = result;
      if (!apiHasForecast && !ctrl.signal.aborted) setWeather(result);
      if (!ctrl.signal.aborted) setWeatherLoading(false);
      return result;
    }).catch(() => {
      if (!ctrl.signal.aborted) setWeatherLoading(false);
      return null;
    });

    const tickerTask = apiFetch(`/api/ticker?city=${encodeURIComponent(city)}`, { signal: ctrl.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Ticker API returned ${response.status}`);
        return response.json();
      })
      .then((data) => {
        if (ctrl.signal.aborted) return;
        setRates(data.rates || null);
        setMetals(data.metals || null);
        const apiWeather: WeatherData | null = data.weather || null;
        if (apiWeather?.forecast?.length) {
          apiHasForecast = true;
          setWeather(apiWeather);
        } else if (!browserWeather && apiWeather) {
          setWeather(apiWeather);
        }
      })
      .catch(() => {
        if (ctrl.signal.aborted) return;
        setRates(null);
        setMetals(null);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) {
          setRatesLoading(false);
          setMetalsLoading(false);
        }
      });

    void Promise.all([browserWeatherTask, tickerTask]).then(() => {
      if (!ctrl.signal.aborted && !apiHasForecast && !browserWeather) setWeather(null);
    });
    return () => ctrl.abort();
  }, [city]);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
        setCitySearch("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!detailsOpen) return;
    const handler = (event: KeyboardEvent) => { if (event.key === "Escape") setDetailsOpen(false); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [detailsOpen]);

  const filtered = useMemo(() => {
    if (!citySearch.trim()) return CITIES;
    const q = citySearch.toLowerCase();
    return CITIES.filter(c => c.toLowerCase().includes(q));
  }, [citySearch]);

  const selectCity = (c: string) => {
    setCity(c);
    setDropdownOpen(false);
    setCitySearch("");
  };

  const phaseClass = (idx: number) => {
    if (phase === idx) return "opacity-100 translate-y-0";
    if ((phase + 1) % 3 === idx) return "opacity-0 translate-y-8 pointer-events-none";
    return "opacity-0 -translate-y-8 pointer-events-none";
  };

  const showDetails = (tab: DetailTab) => {
    setDetailTab(tab);
    setDetailsMinimized(false);
    setDetailsOpen(true);
  };

  const toggleDetails = (tab: DetailTab) => {
    if (detailsOpen && !detailsMinimized && detailTab === tab) {
      setDetailsOpen(false);
      return;
    }
    showDetails(tab);
  };

  return (
    <div ref={tickerRef} className="relative z-40 w-full bg-secondary/40 dark:bg-white/[0.03] border-b border-border/60">
      <div className="container mx-auto px-4 h-10 flex items-center justify-between gap-4">
        {/* Animated content */}
        <div className="flex-1 min-w-0 relative h-full flex items-center overflow-hidden">
          {/* Weather */}
          <button
            type="button"
            aria-label={`Открыть подробную погоду для города ${city}`}
            aria-expanded={detailsOpen && detailTab === "weather" && !detailsMinimized}
            tabIndex={phase === 0 ? 0 : -1}
            onClick={() => toggleDetails("weather")}
            className={`flex items-center gap-2.5 absolute inset-y-0 items-center text-left transition-all duration-500 ease-in-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${phaseClass(0)}`}
          >
            {weatherLoading ? (
              <span className="text-xs text-muted-foreground animate-pulse">Загрузка погоды...</span>
            ) : weather ? (
              <>
                <WeatherIcon code={weather.weatherCode} className="w-4 h-4 text-primary shrink-0" />
                <span className="text-xs font-bold whitespace-nowrap">{weather.temp}&deg;C</span>
                <span className="text-[11px] text-muted-foreground hidden sm:inline whitespace-nowrap">
                  ощущается {weather.feelsLike}&deg;C
                </span>
                <span className="text-muted-foreground/40 hidden md:inline">&middot;</span>
                <span className="text-[11px] text-muted-foreground hidden md:inline whitespace-nowrap first-letter:uppercase">
                  {weather.description.toLowerCase()}
                </span>
                <span className="text-muted-foreground/40 hidden lg:inline">&middot;</span>
                <span className="text-[11px] text-muted-foreground hidden lg:inline whitespace-nowrap flex items-center gap-1">
                  <Wind className="w-3 h-3 inline" /> {weather.windSpeed} км/ч
                </span>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">Погода недоступна</span>
            )}
          </button>

          {/* Rates */}
          <button
            type="button"
            aria-label="Открыть подробные курсы валют"
            aria-expanded={detailsOpen && detailTab === "rates" && !detailsMinimized}
            tabIndex={phase === 1 ? 0 : -1}
            onClick={() => toggleDetails("rates")}
            className={`flex items-center gap-3 md:gap-4 absolute inset-y-0 items-center text-left transition-all duration-500 ease-in-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${phaseClass(1)}`}
          >
            {ratesLoading ? (
              <span className="text-xs text-muted-foreground animate-pulse">Загрузка курсов...</span>
            ) : rates ? (
              rates.map(c => {
                const diff = c.value - c.prev;
                const up = diff >= 0;
                return (
                  <span key={c.code} className="flex items-center gap-1 text-xs whitespace-nowrap">
                    <span className="font-bold text-foreground/80">{c.code}</span>
                    <span className="font-semibold">{c.value.toFixed(2)}</span>
                    <span className={`text-[10px] font-medium ${up ? "text-green-500" : "text-red-500"}`}>
                      {up ? "\u25B2" : "\u25BC"}{Math.abs(diff).toFixed(2)}
                    </span>
                  </span>
                );
              })
            ) : (
              <span className="text-xs text-muted-foreground">Курсы недоступны</span>
            )}
          </button>

          {/* Metals */}
          <button
            type="button"
            aria-label="Открыть подробную сводку по металлам"
            aria-expanded={detailsOpen && detailTab === "metals" && !detailsMinimized}
            tabIndex={phase === 2 ? 0 : -1}
            onClick={() => toggleDetails("metals")}
            className={`flex items-center gap-3 md:gap-4 absolute inset-y-0 items-center text-left transition-all duration-500 ease-in-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${phaseClass(2)}`}
          >
            {metalsLoading ? (
              <span className="text-xs text-muted-foreground animate-pulse">Загрузка металлов...</span>
            ) : metals ? (
              <>
                <TrendingUp className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                {metals.map(m => (
                  <span key={m.symbol} className="flex items-center gap-1 text-xs whitespace-nowrap">
                    <span className="font-bold text-amber-600 dark:text-amber-400">{m.symbol}</span>
                    <span className="font-semibold">{m.priceRub.toFixed(m.symbol === "Ag" ? 2 : 0)}</span>
                    <span className="text-[10px] text-muted-foreground">₽/г</span>
                  </span>
                ))}
              </>
            ) : (
              <span className="text-xs text-muted-foreground">Металлы недоступны</span>
            )}
          </button>
        </div>

        {/* City selector */}
        <div className="relative shrink-0" ref={dropdownRef}>
          <button
            ref={buttonRef}
            onClick={() => {
              if (!dropdownOpen && buttonRef.current) {
                const rect = buttonRef.current.getBoundingClientRect();
                setDropdownPos({ top: rect.bottom + 6, right: window.innerWidth - rect.right });
              }
              setDropdownOpen(!dropdownOpen);
            }}
            className="flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded-md hover:bg-secondary/80"
          >
            <MapPin className="w-3 h-3 shrink-0" />
            <span className="max-w-[90px] sm:max-w-[120px] truncate">{city}</span>
            <ChevronDown className={`w-3 h-3 shrink-0 transition-transform duration-200 ${dropdownOpen ? "rotate-180" : ""}`} />
          </button>

          {dropdownOpen && (
            <div className="fixed w-60 bg-background border border-border rounded-xl shadow-2xl z-[9999] overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200" style={dropdownPos ? { top: dropdownPos.top, right: dropdownPos.right } : {}}>
              <div className="p-2 border-b border-border">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Поиск города..."
                    value={citySearch}
                    onChange={e => setCitySearch(e.target.value)}
                    autoFocus
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-secondary/50 border border-border rounded-lg outline-none focus:ring-1 focus:ring-primary/30"
                  />
                </div>
              </div>
              <div className="max-h-52 overflow-y-auto overscroll-contain">
                {filtered.length > 0 ? (
                  filtered.map(c => (
                    <button
                      key={c}
                      onClick={() => selectCity(c)}
                      className={`w-full text-left px-3 py-2 text-xs transition-colors ${
                        c === city
                          ? "bg-primary/10 text-primary font-bold"
                          : "text-foreground/80 hover:bg-secondary"
                      }`}
                    >
                      {c}
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-4 text-xs text-muted-foreground text-center">Город не найден</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {detailsOpen && createPortal(
        <div
          className={detailsMinimized
            ? "fixed inset-x-0 top-14 z-[120] px-2 sm:px-4"
            : "fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto bg-black/35 px-2 py-14 sm:px-4"}
          onClick={(event) => {
            if (!detailsMinimized && event.target === event.currentTarget) setDetailsOpen(false);
          }}
        >
          <div className="container mx-auto">
            <section role="dialog" aria-modal={!detailsMinimized} aria-label="Подробная сводка" className="max-h-[calc(100dvh-7rem)] overflow-hidden rounded-2xl border border-border bg-background/95 shadow-2xl backdrop-blur-xl">
              {detailsMinimized ? (
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <button type="button" onClick={() => setDetailsMinimized(false)} className="flex min-w-0 items-center gap-2 text-sm font-semibold hover:text-primary">
                    <ChevronDown className="h-4 w-4 shrink-0" /> Развернуть сводку · {detailTab === "weather" ? `Погода, ${city}` : detailTab === "rates" ? "Курсы валют" : "Драгоценные металлы"}
                  </button>
                  <button type="button" onClick={() => setDetailsOpen(false)} aria-label="Закрыть сводку" className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"><X className="h-4 w-4" /></button>
                </div>
              ) : (
                <>
                  <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-4 py-3 sm:px-6">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        {detailTab === "weather" ? <CloudSun className="h-5 w-5" /> : detailTab === "rates" ? <TrendingUp className="h-5 w-5" /> : <TrendingUp className="h-5 w-5" />}
                      </div>
                      <div>
                        <h2 className="text-sm font-bold sm:text-base">Подробная сводка</h2>
                        <p className="text-xs text-muted-foreground">{detailTab === "weather" ? `Погода · ${city}` : detailTab === "rates" ? "Официальные курсы валют · ЦБ РФ" : "Драгоценные металлы · ЦБ РФ"}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => setDetailsMinimized(true)} aria-label="Свернуть сводку" title="Свернуть" className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"><ChevronUp className="h-4 w-4" /></button>
                      <button type="button" onClick={() => setDetailsOpen(false)} aria-label="Закрыть сводку" title="Закрыть" className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"><X className="h-4 w-4" /></button>
                    </div>
                  </header>

                  <nav aria-label="Разделы сводки" className="flex gap-1 overflow-x-auto border-b border-border/70 px-3 py-2 sm:px-5">
                    {(["weather", "rates", "metals"] as DetailTab[]).map((tab) => (
                      <button key={tab} type="button" onClick={() => setDetailTab(tab)} className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:px-4 ${detailTab === tab ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}>
                        {tab === "weather" ? "Погода" : tab === "rates" ? "Валюты" : "Металлы"}
                      </button>
                    ))}
                  </nav>

                  <div className="max-h-[min(68vh,620px)] overflow-y-auto p-4 sm:p-6">
                    {detailTab === "weather" && (
                      <div>
                        {weather && <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-secondary/50 p-3 text-sm">
                          <span className="flex items-center gap-2 font-semibold"><WeatherIcon code={weather.weatherCode} className="h-5 w-5 text-primary" /> Сейчас: {weather.temp}°C</span>
                          <span className="text-muted-foreground">Ощущается как {weather.feelsLike}°C</span>
                          <span className="flex items-center gap-1.5 text-muted-foreground"><Wind className="h-4 w-4" /> {weather.windSpeed} км/ч</span>
                          <span className="flex items-center gap-1.5 text-muted-foreground"><Droplets className="h-4 w-4" /> {weather.humidity}%</span>
                        </div>}
                        {weatherLoading ? <p className="py-8 text-center text-sm text-muted-foreground">Загружаем прогноз…</p> : weather?.forecast?.length ? (
                          <div className="grid gap-3 md:grid-cols-3">
                            {weather.forecast.slice(0, 3).map((day, index) => (
                              <article key={`${day.date}-${index}`} className="rounded-xl border border-border bg-card p-4">
                                <div className="flex items-start justify-between gap-2">
                                  <div><h3 className="font-bold">{["Сегодня", "Завтра", "Послезавтра"][index]}</h3><p className="mt-0.5 text-xs text-muted-foreground">{formatForecastDate(day.date)}</p></div>
                                  <WeatherIcon code={day.weatherCode} className="h-6 w-6 text-primary" />
                                </div>
                                <p className="mt-3 min-h-5 text-sm capitalize text-muted-foreground">{day.description || "Прогноз"}</p>
                                <div className="mt-1 flex items-baseline gap-2"><span className="text-2xl font-bold">{day.maxTemp}°</span><span className="text-sm text-muted-foreground">мин. {day.minTemp}°C</span></div>
                                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border pt-3 text-[11px]">
                                  <span className="flex items-center gap-1 text-muted-foreground"><Droplets className="h-3.5 w-3.5 text-sky-500" /> {day.rainChance ?? 0}%</span>
                                  <span className="flex items-center gap-1 text-muted-foreground"><Wind className="h-3.5 w-3.5" /> {day.windSpeed}</span>
                                  <span className="text-right text-muted-foreground">Влажн. {day.humidity}%</span>
                                </div>
                                {(day.sunrise || day.sunset) && <p className="mt-3 text-[10px] text-muted-foreground">{day.sunrise ? `Восход ${day.sunrise}` : ""}{day.sunrise && day.sunset ? " · " : ""}{day.sunset ? `Закат ${day.sunset}` : ""}</p>}
                              </article>
                            ))}
                          </div>
                        ) : <p className="py-8 text-center text-sm text-muted-foreground">Прогноз для этого города сейчас недоступен.</p>}
                      </div>
                    )}

                    {detailTab === "rates" && (
                      <div>
                        {ratesLoading ? <p className="py-8 text-center text-sm text-muted-foreground">Загружаем курсы…</p> : rates?.length ? (
                          <>
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                              {rates.map((item) => {
                                const diff = item.value - item.prev;
                                const positive = diff >= 0;
                                return <article key={item.code} className="rounded-xl border border-border bg-card p-4">
                                  <div className="flex items-center justify-between"><h3 className="font-bold">{item.code}</h3><span className={`flex items-center text-xs font-semibold ${positive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>{positive ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}{Math.abs(diff).toFixed(4)}</span></div>
                                  <p className="mt-3 text-2xl font-bold">{item.value.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ₽</p>
                                  <p className="mt-1 text-xs text-muted-foreground">за 1 единицу · было {item.prev.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ₽</p>
                                </article>;
                              })}
                            </div>
                            <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />Дата курса: {formatSourceDate(rates[0]?.date)} · сравнение с предыдущей публикацией</p>
                          </>
                        ) : <p className="py-8 text-center text-sm text-muted-foreground">Курсы валют сейчас недоступны.</p>}
                      </div>
                    )}

                    {detailTab === "metals" && (
                      <div>
                        {metalsLoading ? <p className="py-8 text-center text-sm text-muted-foreground">Загружаем котировки…</p> : metals?.length ? (
                          <>
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                              {metals.map((metal) => {
                                const diff = metal.previousPriceRub == null ? null : metal.priceRub - metal.previousPriceRub;
                                return <article key={metal.symbol} className="rounded-xl border border-border bg-card p-4">
                                  <div className="flex items-center justify-between"><h3 className="font-bold">{metal.name}</h3><span className="rounded-md bg-secondary px-2 py-1 text-xs font-bold">{metal.symbol}</span></div>
                                  <p className="mt-3 text-2xl font-bold">{metal.priceRub.toLocaleString("ru-RU", { maximumFractionDigits: 2 })} ₽</p>
                                  <p className="mt-1 text-xs text-muted-foreground">за грамм</p>
                                  {diff !== null && <p className={`mt-3 flex items-center gap-1 text-xs font-semibold ${diff >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>{diff >= 0 ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}{Math.abs(diff).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} ₽ к предыдущей публикации</p>}
                                </article>;
                              })}
                            </div>
                            <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />Данные на {formatSourceDate(metals[0]?.date)} · сравнение с предыдущей публикацией</p>
                          </>
                        ) : <p className="py-8 text-center text-sm text-muted-foreground">Данные по металлам сейчас недоступны.</p>}
                      </div>
                    )}
                  </div>
                  <footer className="border-t border-border/70 px-4 py-2 text-[10px] leading-5 text-muted-foreground sm:px-6">Погода: <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">Open-Meteo</a>. Валюты и металлы — справочные данные ЦБ РФ; в выходные и праздники показывается последняя доступная публикация.</footer>
                </>
              )}
            </section>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
