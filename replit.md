# FTCTV.Online

Новостной сайт FTCTV.Online с синхронизацией из Telegram, прямыми эфирами, панелью администратора и автоматической тёмной темой.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — запустить API сервер (порт 8080)
- `pnpm --filter @workspace/ftctv run dev` — запустить фронтенд (порт 19651)
- `pnpm run typecheck` — полная проверка типов
- `pnpm run build` — сборка всех пакетов
- `pnpm --filter @workspace/api-spec run codegen` — перегенерировать API хуки и Zod схемы
- `pnpm --filter @workspace/db run push` — применить изменения схемы БД
- Required env: `DATABASE_URL` — строка подключения к MySQL; `AUTH_TOKEN_SECRET` — случайный секрет сессий не короче 32 символов; `ADMIN_PANEL_PASSWORD` — общий пароль панели (не короче 12 символов); `TELEGRAM_BOT_TOKEN` — при использовании Telegram

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite, Tailwind CSS, Framer Motion, wouter
- Font: Unbounded (Google Fonts)
- API: Express 5
- DB: MySQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (из OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — OpenAPI спецификация (источник истины)
- `lib/db/src/schema/` — схема базы данных (posts, settings, livestream)
- `artifacts/api-server/src/routes/` — API маршруты
- `artifacts/ftctv/src/` — фронтенд React

## Architecture decisions

- User sessions are signed on the server; configure `AUTH_TOKEN_SECRET` as a runtime secret.
- Uploads accept files up to 5 GiB and stream them to local disk. Production hosting/proxy must allow request bodies of that size, and the `uploads/` volume must have sufficient persistent free space.
- Admin panel uses a shared password (`ADMIN_PANEL_PASSWORD`) and signed 30-day admin sessions. Every authenticated panel session has identical access; account roles do not grant different panel permissions.
- Never store credentials or API tokens in tracked files; rotate any credentials that were previously committed.
- Personal notes and saved materials are scoped to the authenticated user and stored in the database.

## Product

- Главная страница с новостной лентой, поиском и пагинацией
- Страница поста с видеоплеером, галереей и полным текстом
- Страница прямого эфира (YouTube/VK/Telegram)
- Панель администратора: посты, эфир, Telegram-синхронизация, настройки
- Заглушка на техобслуживание с таймером обратного отсчёта

## User preferences

- Шрифт: Unbounded
- Цвета: белый фон, тёмно-серые и фиолетовые элементы
- Без эмодзи в UI и в постах
- Тема поста выделяется жирным
- Логотип: /logo.png, высота ~44px в хедере
- Футер: "FTC MEDIA 2025–2026. Все права защищены." + ftcmedia@mail.com

## Gotchas

- После изменения openapi.yaml обязательно запустить codegen перед использованием новых типов
- Telegram getUpdates работает только для сообщений, отправленных боту напрямую или в каналах, где бот является администратором
- Заглушка техобслуживания рассчитывается на сервере в UTC+7 (не зависит от клиента)

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
