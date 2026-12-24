import { db } from "@workspace/db";
import { tickerCacheTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "../lib/logger";

// TTLs in seconds
const TTL_WEATHER = 10 * 60;   // 10 min
const TTL_RATES = 30 * 60;     // 30 min
const TTL_METALS = 30 * 60;    // 30 min

const TROY_OZ_GRAMS = 31.1035;

async function getCached(key: string, ttlSec: number): Promise<any | null> {
  const rows = await db.select().from(tickerCacheTable).where(eq(tickerCacheTable.cacheKey, key)).limit(1);
  if (!rows.length) return null;
  const row = rows[0]!;
  const age = (Date.now() - new Date(row.updatedAt).getTime()) / 1000;
  if (age > ttlSec) return null;
  try { return JSON.parse(row.data); } catch { return null; }
}

async function setCache(key: string, data: any): Promise<void> {
  const json = JSON.stringify(data);
  const existing = await db.select({ id: tickerCacheTable.id }).from(tickerCacheTable).where(eq(tickerCacheTable.cacheKey, key)).limit(1);
  if (existing.length) {
    await db.update(tickerCacheTable).set({ data: json, updatedAt: new Date() }).where(eq(tickerCacheTable.cacheKey, key));
  } else {
    await db.insert(tickerCacheTable).values({ cacheKey: key, data: json, updatedAt: new Date() });
  }
}

async function getStale(key: string): Promise<any | null> {
  const rows = await db.select().from(tickerCacheTable).where(eq(tickerCacheTable.cacheKey, key)).limit(1);
  if (!rows.length) return null;
  try { return JSON.parse(rows[0]!.data); } catch { return null; }
}

// ---------- Weather ----------
async function fetchWeatherFromSource(city: string): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1&lang=ru`, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`Weather provider returned ${r.status}`);
    const data: any = await r.json();
    const c = data.current_condition?.[0];
    if (!c) return null;
    const forecast = (data.weather || []).slice(0, 3).map((day: any) => {
      const hours = Array.isArray(day.hourly) ? day.hourly : [];
      const representative = hours.find((hour: any) => String(hour.time).padStart(4, "0") === "1200") || hours[Math.floor(hours.length / 2)] || hours[0] || {};
      const humidityValues = hours.map((hour: any) => Number(hour.humidity)).filter(Number.isFinite);
      const rainValues = hours.flatMap((hour: any) => [Number(hour.chanceofrain), Number(hour.chanceofsnow)]).filter(Number.isFinite);
      const astronomy = day.astronomy?.[0] || {};
      return {
        date: day.date,
        minTemp: day.mintempC ?? day.avgtempC ?? "—",
        maxTemp: day.maxtempC ?? day.avgtempC ?? "—",
        description: representative.lang_ru?.[0]?.value || representative.weatherDesc?.[0]?.value || "",
        weatherCode: Number.parseInt(representative.weatherCode || c.weatherCode, 10),
        windSpeed: day.maxwindKmph ?? representative.windspeedKmph ?? c.windspeedKmph,
        humidity: representative.humidity ?? (humidityValues.length ? Math.round(humidityValues.reduce((a: number, b: number) => a + b, 0) / humidityValues.length) : c.humidity),
        rainChance: rainValues.length ? Math.max(...rainValues) : 0,
        sunrise: astronomy.sunrise || null,
        sunset: astronomy.sunset || null,
      };
    });
    return {
      temp: c.temp_C,
      feelsLike: c.FeelsLikeC,
      description: c.lang_ru?.[0]?.value || c.weatherDesc?.[0]?.value || "",
      windSpeed: c.windspeedKmph,
      humidity: c.humidity,
      weatherCode: parseInt(c.weatherCode),
      forecast,
    };
  } finally { clearTimeout(timer); }
}

export async function getWeather(city: string): Promise<any> {
  const key = `weather:${city}`;
  const cached = await getCached(key, TTL_WEATHER);
  if (cached && Array.isArray(cached.forecast)) return cached;
  try {
    const fresh = await fetchWeatherFromSource(city);
    if (fresh) await setCache(key, fresh);
    return fresh;
  } catch (e) {
    logger.warn({ err: e, city }, "Weather fetch failed, using stale");
    return getStale(key);
  }
}

// ---------- Rates ----------
async function fetchRatesFromSource(): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch("https://www.cbr-xml-daily.ru/daily_json.js", { signal: ctrl.signal });
    const data: any = await r.json();
    const pick = ["USD", "EUR", "CNY", "GBP"];
    const usdVal = data.Valute["USD"];
    const usdRate = usdVal.Value / usdVal.Nominal;
    const rates = pick.map((code: string) => {
      const v = data.Valute[code];
      return {
        code,
        value: v.Value / v.Nominal,
        prev: v.Previous / v.Nominal,
        date: data.Date || null,
        previousDate: data.PreviousDate || null,
      };
    });
    return { rates, usdRate, date: data.Date || null, previousDate: data.PreviousDate || null };
  } finally { clearTimeout(timer); }
}

export async function getRates(): Promise<any> {
  const key = "rates:cbr";
  const cached = await getCached(key, TTL_RATES);
  if (cached?.date && Array.isArray(cached.rates)) return cached;
  try {
    const fresh = await fetchRatesFromSource();
    if (fresh) await setCache(key, fresh);
    return fresh;
  } catch (e) {
    logger.warn({ err: e }, "Rates fetch failed, using stale");
    return getStale(key);
  }
}

// ---------- Metals ----------
async function fetchMetalsFromSource(_usdRate: number): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    // Request enough history to include the latest two published business-day values.
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - 14);
    const fmt = (d: Date) => `${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}/${d.getFullYear()}`;
    const url = `https://www.cbr.ru/scripts/xml_metall.asp?date_req1=${fmt(start)}&date_req2=${fmt(end)}`;
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`CBR metals returned ${r.status}`);
    const text = await r.text();

    // Code: 1=Gold, 2=Silver, 3=Platinum, 4=Palladium.
    const map: Record<string, { name: string; symbol: string }> = {
      "1": { name: "Золото", symbol: "Au" },
      "2": { name: "Серебро", symbol: "Ag" },
      "3": { name: "Платина", symbol: "Pt" },
      "4": { name: "Палладий", symbol: "Pd" },
    };
    const history = new Map<string, Map<string, number>>();
    const recordRe = /<Record([^>]*)>([\s\S]*?)<\/Record>/g;
    let match: RegExpExecArray | null;
    while ((match = recordRe.exec(text)) !== null) {
      const attributes = match[1]!;
      const body = match[2]!;
      const code = attributes.match(/\bCode="(\d)"/)?.[1];
      const rawDate = attributes.match(/\bDate="([^"]+)"/)?.[1] || "";
      const buyText = body.match(/<Buy>([\d.,]+)<\/Buy>/)?.[1];
      const sellText = body.match(/<Sell>([\d.,]+)<\/Sell>/)?.[1];
      if (!code || !map[code] || !buyText || !sellText) continue;
      const isoDate = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})/)?.slice(1).join("-");
      const shortDate = rawDate.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      const date = isoDate || (shortDate ? `${shortDate[3]}-${shortDate[2]}-${shortDate[1]}` : "");
      if (!date) continue;
      const buy = Number.parseFloat(buyText.replace(",", "."));
      const sell = Number.parseFloat(sellText.replace(",", "."));
      if (!Number.isFinite(buy) || !Number.isFinite(sell)) continue;
      const values = history.get(code) || new Map<string, number>();
      values.set(date, (buy + sell) / 2);
      history.set(code, values);
    }

    const result = Object.entries(map).flatMap(([code, meta]) => {
      const values = [...(history.get(code)?.entries() || [])].sort(([a], [b]) => b.localeCompare(a));
      if (!values.length) return [];
      return [{
        ...meta,
        priceRub: values[0]![1],
        date: values[0]![0],
        previousPriceRub: values[1]?.[1] ?? null,
        previousDate: values[1]?.[0] ?? null,
      }];
    });
    return result.length > 0 ? result : null;
  } finally { clearTimeout(timer); }
}
export async function getMetals(): Promise<any> {
  const key = "metals:spot";
  const cached = await getCached(key, TTL_METALS);
  if (Array.isArray(cached) && cached.every((metal: any) => metal.date !== undefined)) return cached;
  try {
    // need USD rate
    const ratesData = await getRates();
    const usdRate = ratesData?.usdRate || 90;
    const fresh = await fetchMetalsFromSource(usdRate);
    if (fresh) await setCache(key, fresh);
    return fresh;
  } catch (e) {
    logger.warn({ err: e }, "Metals fetch failed, using stale");
    return getStale(key);
  }
}

// ---------- Combined ----------
export async function getAllTickerData(city: string): Promise<{ weather: any; rates: any; metals: any }> {
  const [weather, ratesData, metals] = await Promise.all([
    getWeather(city).catch(() => null),
    getRates().catch(() => null),
    getMetals().catch(() => null),
  ]);
  return {
    weather,
    rates: ratesData?.rates || null,
    metals,
  };
}
