import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db, postsTable } from "@workspace/db";

export type TelegramAIDisposition = "news" | "junk" | "pending";
export type TelegramAIResult = { disposition: TelegramAIDisposition; confidence: number; reason: string };
type Example = { text: string; label: "news" | "junk"; weight: number };

// Small Russian-language seed set. Editorial decisions in the admin are added as stronger examples.
const SEED_EXAMPLES: Example[] = [
  ...[
    "В Хабаровске открыли новый спортивный комплекс для жителей города.",
    "В Комсомольске-на-Амуре после ремонта возобновила работу поликлиника.",
    "В Приморском крае спасатели ликвидировали последствия сильного паводка.",
    "В Амурской области началось строительство нового моста.",
    "Во Владивостоке пройдет городской фестиваль документального кино.",
    "Жители Хабаровского края выберут проекты благоустройства общественных территорий.",
    "В регионе объявили штормовое предупреждение из-за циклона.",
    "Власти сообщили о запуске нового автобусного маршрута между районами.",
    "Полицейские задержали подозреваемого в серии краж в Благовещенске.",
    "В Сахалинской области зарегистрировали землетрясение, пострадавших нет.",
    "Местная команда выиграла финал краевого турнира по волейболу.",
    "В Биробиджане начался набор волонтеров для помощи пожилым людям.",
    "На Камчатке ученые обнаружили новый вид морских организмов.",
    "В Магадане после снегопада восстановили движение по федеральной трассе.",
    "МЧС предупредило жителей Дальнего Востока о сильном ветре.",
    "Депутаты приняли закон о дополнительных мерах поддержки семей региона.",
    "В городе пройдет открытая встреча с главой администрации по вопросам транспорта.",
    "Фестиваль коренных народов собрал участников из нескольких районов края.",
    "Во Владивостоке на следующей неделе пройдет открытая выставка местных художников.",
    "В Хабаровске запустили горячую линию для жителей по вопросам отопления.",
    "Прокуратура проверит состояние дороги после обращений жителей района.",
    "На трассе Хабаровск — Комсомольск-на-Амуре восстановили движение после аварии.",
    "В регионе перенесли дату открытия нового детского сада.",
    "Власти объявили о закрытии моста из-за аварийного состояния.",
    "В муниципалитете отменили занятия в школах из-за сильного снегопада.",
    "Пожарные локализовали возгорание в жилом доме, пострадавших нет.",
    "Вышел новый выпуск программы FTCTV о жизни жителей Дальнего Востока.",
    "Команда FTCTV подготовила специальный репортаж о паводковой ситуации в крае.",
    "В Приморье объявили режим повышенной готовности из-за циклона.",
    "В Сахалинской области начали прием заявок на гранты для местных проектов.",
    "Местный театр представил премьеру спектакля по произведению дальневосточного автора.",
    "В районе построят новую школу и детский сад.",
    "В Забайкалье построят современный медицинский центр.",
    "Сегодня в 19:00 на FTCTV начнется прямая трансляция заседания городской думы.",
    "Во Владивостоке состоится концерт местных музыкальных коллективов.",
    "Власти края планируют открыть новую поликлинику к началу учебного года.",
    "Команда телеканала FTCTV подготовила прямой эфир с места происшествия.",
    "В регионе ввели скидки на проезд для пенсионеров.",
  ].map(text => ({ text, label: "news" as const, weight: 1 })),
  ...[
    "Доброе утро, друзья! Всем отличного настроения и хорошего дня.",
    "Подписывайтесь на наш канал и ставьте реакции под каждым постом.",
    "Реклама. Покупайте косметику со скидкой по промокоду BEAUTY.",
    "Розыгрыш смартфона! Сделайте репост и отметьте трех друзей.",
    "Заказывайте торты и доставку еды, телефон для заказа в профиле.",
    "Гороскоп на сегодня: Львам улыбнется удача, а Рыбам лучше отдохнуть.",
    "Спасибо всем за поздравления, было очень приятно вас увидеть.",
    "Переходите в наш магазин, новая коллекция уже в продаже.",
    "Не забудьте поставить лайк, подписаться и включить уведомления.",
    "Наш телеграм-канал теперь в MAX, ссылка в описании.",
    "Продам автомобиль, подробности и цена в личных сообщениях.",
    "Сегодня пятница, желаем всем прекрасных выходных.",
    "Промокод на обучение дает скидку 30 процентов, регистрируйтесь по ссылке.",
    "Приглашаем на марафон желаний, участие платное, пишите в директ.",
    "Новая акция в салоне красоты, запись по телефону.",
    "Смотрите наше новое видео и делитесь им с друзьями.",
    "Поздравляем подписчиков с праздником и желаем счастья.",
    "Поддержите наш проект донатом, реквизиты указаны в закрепе.",
    "Доброе утро, друзья! Всем хорошего дня и отличного настроения.",
    "Переходите в наш канал и ставьте реакции под постом.",
    "Ставьте лайк и пишите комментарии, чтобы поддержать охваты.",
    "Забирайте скидку по промокоду, предложение действует только сегодня.",
    "Приглашаем на платный курс, подробности в личных сообщениях.",
    "Мем дня: отправьте друзьям и поднимите себе настроение.",
    "Репостните эту запись десяти друзьям, иначе вас ждет неудача.",
    "Новое видео уже на канале, жмите на ссылку и смотрите до конца.",
    "Всем спокойной ночи, пусть завтра будет прекрасный день.",
    "Успейте записаться на маникюр, осталось два окошка.",
    "Бесплатная консультация по инвестициям, пишите в директ.",
    "Поздравляем всех с праздником, счастья, здоровья и благополучия.",
    "Подпишитесь на резервный канал, основной скоро заблокируют.",
    "Астрологический прогноз на неделю для всех знаков зодиака.",
    "С днем рождения, любимый город! Желаем процветания и счастья.",
    "Займы без отказа, одобрение за пять минут, переходите по ссылке.",
    "Срочно перешлите это сообщение всем знакомым.",
    "Успейте купить курс со скидкой, акция заканчивается сегодня.",
    "Мы переехали в новый канал, подпишитесь на резервный аккаунт.",
    "Лучшие предложения по кредитам, оставьте заявку на сайте.",
    "Реклама! Концерт в Хабаровске, купите билеты по ссылке.",
    "В Хабаровске появится новый магазин, скидка в день открытия.",
  ].map(text => ({ text, label: "junk" as const, weight: 1 })),
];

const FEATURE_COUNT = 16384;
const NEWS_THRESHOLD = 0.68;
const JUNK_THRESHOLD = 0.12;
let cachedModel: ReturnType<typeof train> | null = null;
let cachedEditorialExamples: Example[] = [];
let cachedRecentTelegramTexts: string[] = [];
let cachedModelAt = 0;
const HARD_JUNK_MARKERS = /реклам|промокод|розыгрыш|скидк|заказывайте|запись по телефону|пишите в директ|куплю|продам|гороскоп|донат|платный курс|покупайте|закажите|займы без отказа|одобрение за.{0,20}минут|акция заканчивается|салон красоты|осталось два окошка|магазин.{0,40}скидк|скидк.{0,40}магазин|купите билеты|билеты по ссылке/i;
const SOCIAL_NOISE_MARKERS = /подписывайтесь|подпишитесь|переходите в наш канал|ставьте лайк|ставьте реакции|доброе утро|добрый день|хорошего дня|хорошего вечера|доброго вечера|спокойной ночи|всем привет|всем добра|любим вас|репостните|перешлите|перешли это сообщение|всем знакомым|мем дня|отправьте друзьям|поднимите себе настроение|поздравляем.*праздник|с дн[её]м рождения|желаем процветания/i;
const EVENT_MARKERS = /произош|открыли|открыл|приняли|сообщили|объявили|задержали|пострадал|погиб|запустили|запустят|начал|начнут|проведут|провел|провели|пройдет|пройдёт|состоится|состоял|восстановили|предупрежд|предупред|ожидается|эвакуир|спасател|полици|прокуратур|губернатор|мэр|отменили|перенесли|построят|построит|планируют|появится|появятся|откроется|откроются|откроют|выпустили|вышел|вышла|вышло|выпуск|представил|пожар|авари|паводок|циклон|выставк|фестивал|премьер|ремонт|строительств|заявк|маршрут|концерт|трансляц|прямой эфир|школ|детский сад|поликлиник|медицинск центр|заседани|закон|бюджет|выделили|повысили|снизили|опубликовали|ввели|обязали|прогноз|шторм|снегопад|подтоп|гололед|гололёд|ураган|синоптик|погода|температур|осадк|отключили|перекрыли|остановили|обруш|сгорел|сбой|прош|появил|введ|матч|турнир|побед|соревнован|чемпионат|музей|мэрия|благоустройств|введут|запретили|расширили|сократили|возобновили|эфир|передач|репортаж|интервью|съемк|съёмк|журналист|редакци|ftctv/i;
const REGION_MARKERS = /дальний восток|дальнем востоке|дальнего востока|дальневосток|комсомольск|благовещенск|примор|хабаров|владивосток|сахалин|камчат|амур|биробиджан|магадан|якут|еврейск|забайкал|чукот|уссурийск|находк|артем|арсеньев|петропавловск|анадырь|советская гавань|николаевск|корсаков|регион|крае|области|районе|района|городе|города|поселке|посёлке/i;
const PUBLIC_INTEREST_MARKERS = /пенсионер|льгот|выплат|пособи|субсиди|тариф|проезд|социальн|поддержк|государствен|муниципальн|бюджет|закон|помощ|школ|поликлиник|инфраструктур|аварийн|безопасност|коммунал|детсад|семей/i;

function hashFeature(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % FEATURE_COUNT;
}

function vectorize(text: string): Map<number, number> {
  const tokens = (text.toLocaleLowerCase("ru-RU").match(/[\p{L}\p{N}]{2,}/gu) ?? []).slice(0, 900);
  const features = new Map<number, number>();
  const add = (feature: string, value = 1) => {
    const index = hashFeature(feature);
    features.set(index, Math.min(3, (features.get(index) ?? 0) + value));
  };
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    add(`w:${token}`);
    if (i > 0) add(`b:${tokens[i - 1]}_${token}`, 0.7);
    // Character n-grams make the tiny model less sensitive to Russian word endings.
    const padded = `^${token}$`;
    for (let n = 3; n <= 5; n++) {
      for (let j = 0; j + n <= padded.length; j++) add(`c:${padded.slice(j, j + n)}`, 0.25);
    }
  }
  const scale = 1 / Math.sqrt(Math.max(1, features.size));
  for (const [index, value] of features) features.set(index, value * scale);
  // Keep high-level editorial signals at a stable scale, even for long Telegram posts.
  const addMeta = (feature: string, value: number) => {
    const index = hashFeature(feature);
    features.set(index, (features.get(index) ?? 0) + value);
  };
  if (EVENT_MARKERS.test(text)) addMeta("meta:event", 1.5);
  if (REGION_MARKERS.test(text)) addMeta("meta:regional", 1.2);
  if (HARD_JUNK_MARKERS.test(text)) addMeta("meta:commercial", 1.5);
  if (SOCIAL_NOISE_MARKERS.test(text)) addMeta("meta:social", 1.1);
  if (PUBLIC_INTEREST_MARKERS.test(text)) addMeta("meta:public-interest", 1.2);
  if (/https?:\/\/|t\.me\/|bit\.ly\/|vk\.cc\//i.test(text)) addMeta("meta:external-link", 0.7);
  if (/(?:19|20)\d{2}|\d{1,2}[./-]\d{1,2}|\b\d{1,2}:\d{2}\b|\d+\s?(?:руб|процент|%)?/i.test(text)) addMeta("meta:specific-detail", 0.6);
  return features;
}

function train(examples: Example[]) {
  const weights = new Float64Array(FEATURE_COUNT);
  let bias = 0;
  const learningRate = 0.12;
  const regularization = 0.0006;
  const newsCount = Math.max(1, examples.filter(example => example.label === "news").length);
  const junkCount = Math.max(1, examples.filter(example => example.label === "junk").length);
  const classWeights = { news: examples.length / (2 * newsCount), junk: examples.length / (2 * junkCount) };

  for (let epoch = 0; epoch < 140; epoch++) {
    const order = examples.map((_, index) => index);
    let randomState = (epoch + 1) * 0x45d9f3b;
    for (let i = order.length - 1; i > 0; i--) {
      randomState ^= randomState << 13;
      randomState ^= randomState >>> 17;
      randomState ^= randomState << 5;
      const j = (randomState >>> 0) % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }

    for (const index of order) {
      const example = examples[index];
      const features = vectorize(example.text);
      let score = bias;
      for (const [featureIndex, value] of features) score += weights[featureIndex] * value;
      const probability = 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, score))));
      const target = example.label === "news" ? 1 : 0;
      const error = (target - probability) * example.weight * classWeights[example.label];
      for (const [featureIndex, value] of features) {
        weights[featureIndex] += learningRate * (error * value - regularization * weights[featureIndex]);
      }
      bias += learningRate * error;
    }
  }
  return { weights, bias };
}

async function getEditorialExamples(): Promise<Example[]> {
  try {
    const [editorialRows, verifiedNewsRows] = await Promise.all([
      db.select({ text: postsTable.content, aiDisposition: postsTable.aiDisposition })
        .from(postsTable)
        .where(and(
          eq(postsTable.source, "telegram"),
          eq(postsTable.aiReason, "Решение редактора"),
          inArray(postsTable.aiDisposition, ["news", "junk"]),
        ))
        .orderBy(desc(postsTable.createdAt))
        .limit(500),
      db.select({ text: postsTable.content })
        .from(postsTable)
        .where(and(eq(postsTable.source, "admin"), eq(postsTable.published, true)))
        .orderBy(desc(postsTable.createdAt))
        .limit(300),
    ]);
    return [
      ...verifiedNewsRows.map(row => ({ text: row.text, label: "news" as const, weight: 1 })),
      ...editorialRows.map(row => ({ text: row.text, label: row.aiDisposition as "news" | "junk", weight: 2.5 })),
    ];
  } catch {
    return [];
  }
}

async function getRecentTelegramTexts(): Promise<string[]> {
  try {
    const rows = await db.select({ text: postsTable.content })
      .from(postsTable)
      .where(and(
        eq(postsTable.source, "telegram"),
        gte(postsTable.createdAt, new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)),
      ))
      .orderBy(desc(postsTable.createdAt))
      .limit(300);
    return rows.map(row => row.text);
  } catch {
    return [];
  }
}

function normalizeForDuplicateCheck(text: string): string {
  return text.toLocaleLowerCase("ru-RU")
    .replace(/https?:\/\/\S+|t\.me\/\S+/giu, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function isNearDuplicate(text: string): boolean {
  const normalized = normalizeForDuplicateCheck(text);
  const words = new Set(normalized.split(/\s+/u).filter(word => word.length > 2));
  if (normalized.length < 70 || words.size < 12) return false;
  for (const previousText of cachedRecentTelegramTexts) {
    const previous = normalizeForDuplicateCheck(previousText);
    if (previous.length < 70) continue;
    if (normalized === previous) return true;
    const previousWords = new Set(previous.split(/\s+/u).filter(word => word.length > 2));
    if (previousWords.size < 12) continue;
    let overlap = 0;
    for (const word of words) if (previousWords.has(word)) overlap++;
    const similarity = overlap / (words.size + previousWords.size - overlap);
    if (similarity >= 0.95) return true;
  }
  return false;
}

export function rememberTelegramPost(text: string): void {
  const normalized = normalizeForDuplicateCheck(text);
  if (normalized.length >= 70) cachedRecentTelegramTexts = [text, ...cachedRecentTelegramTexts].slice(0, 300);
}

/** Local, dependency-free text classifier. It never sends Telegram content outside the server. */
export async function classifyTelegramPost(text: string): Promise<TelegramAIResult> {
  if (!cachedModel || Date.now() - cachedModelAt > 60_000) {
    const [editorialExamples, recentTexts] = await Promise.all([getEditorialExamples(), getRecentTelegramTexts()]);
    cachedEditorialExamples = editorialExamples;
    cachedRecentTelegramTexts = recentTexts;
    cachedModel = train([...SEED_EXAMPLES, ...cachedEditorialExamples]);
    cachedModelAt = Date.now();
  }
  if (isNearDuplicate(text)) {
    return { disposition: "junk", confidence: 99, reason: "Повтор похожего Telegram-поста уже есть в ленте." };
  }
  const model = cachedModel;
  const editorialExamples = cachedEditorialExamples;
  const features = vectorize(text);
  let score = model.bias;
  for (const [index, value] of features) score += model.weights[index] * value;
  const newsProbability = 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, score))));

  const hasEventSignal = EVENT_MARKERS.test(text);
  const hasRegionSignal = REGION_MARKERS.test(text);
  const hasHardJunkSignal = HARD_JUNK_MARKERS.test(text);
  const hasSocialNoiseSignal = SOCIAL_NOISE_MARKERS.test(text);
  const hasPublicInterestSignal = PUBLIC_INTEREST_MARKERS.test(text);
  const credibleLocalNews = hasEventSignal && hasRegionSignal && ((hasPublicInterestSignal && newsProbability >= 0.42) || newsProbability >= 0.68);
  if (hasHardJunkSignal && !hasEventSignal) {
    return { disposition: "junk", confidence: 94, reason: "Локальная модель: явная реклама, продажа или спам." };
  }
  if (hasHardJunkSignal && hasEventSignal && !credibleLocalNews) {
    return { disposition: "pending", confidence: Math.round(Math.max(newsProbability, 1 - newsProbability) * 100), reason: "Есть и рекламные, и новостные признаки; пост опубликован и оставлен редактору." };
  }
  if (hasSocialNoiseSignal && !(hasEventSignal && (hasRegionSignal || newsProbability >= 0.6))) {
    return { disposition: "junk", confidence: 92, reason: "Локальная модель: приветствие, поздравление или призыв без новостного повода." };
  }
  if (hasEventSignal && hasRegionSignal && newsProbability >= 0.38) {
    return { disposition: "news", confidence: Math.max(70, Math.round(newsProbability * 100)), reason: `Локальная модель: событие связано с регионом FTCTV (${Math.round(newsProbability * 100)}%).` };
  }
  if (hasEventSignal && newsProbability >= 0.52) {
    return { disposition: "news", confidence: Math.round(newsProbability * 100), reason: `Локальная модель: обнаружены признаки новостного события (${Math.round(newsProbability * 100)}%).` };
  }
  if (newsProbability >= NEWS_THRESHOLD && (hasEventSignal || hasRegionSignal || editorialExamples.length >= 6)) {
    return { disposition: "news", confidence: Math.round(newsProbability * 100), reason: `Локальная модель: похоже на новостной материал (${Math.round(newsProbability * 100)}%).` };
  }
  if (newsProbability <= JUNK_THRESHOLD && !hasEventSignal && !hasRegionSignal) {
    return { disposition: "junk", confidence: Math.round((1 - newsProbability) * 100), reason: `Локальная модель: низкая новостная релевантность (${Math.round((1 - newsProbability) * 100)}%).` };
  }
  return { disposition: "pending", confidence: Math.round(Math.max(newsProbability, 1 - newsProbability) * 100), reason: `Локальная модель не уверена (${Math.round(newsProbability * 100)}% за новость); пост опубликован и оставлен на проверку.` };
}
