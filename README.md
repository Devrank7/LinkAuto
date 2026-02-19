# LinkedIn Lead Finder

AI-инструмент для автоматического поиска людей в LinkedIn, которым потенциально нужны AI-решения.
Ты пишешь промпт на естественном языке — система находит лидов — отдаёт JSON-отчёт — отправляет в Telegram.

---

## Быстрый старт

### 1. Установи зависимости
```bash
npm install
```

### 2. Настрой API-ключи
Файл `.env` уже содержит все ключи. Если нужно обновить:
```bash
cp .env.example .env
# Отредактируй .env — вставь свои ключи
```

### 3. Запусти
```bash
npx tsx src/index.ts "найди 100 лидов которым нужен ИИ ассистент в ОАЭ"
```

---

## Примеры использования

```bash
# Поиск AI-лидов в ОАЭ
npx tsx src/index.ts "найди 100 лидов которым потенциально нужен ИИ ассистент в Арабских Эмиратах"

# Стартап-фаундеры в Германии
npx tsx src/index.ts "find 50 startup founders in Germany who need automation"

# Агентства недвижимости в США
npx tsx src/index.ts "find 75 real estate agency owners in USA who could benefit from AI chatbots"

# CEO малого бизнеса в Дубае
npx tsx src/index.ts "найди 30 CEO малого бизнеса в Дубае которые ищут автоматизацию"

# Люди которые писали про AI в постах
npx tsx src/index.ts "find people who posted about needing AI help in Saudi Arabia"
```

---

## Как это работает

```
Твой промпт (на любом языке)
    │
    ▼
┌─────────────────────────────┐
│  Gemini AI                  │  Генерирует 10-15 поисковых
│  (query-generator)          │  запросов для Google
└─────────────────────────────┘
    │
    ▼
┌─────────────────────────────┐
│  Serper.dev                 │  Ищет в Google с фильтром
│  (ротация API ключей)       │  site:linkedin.com
│  (3 страницы на запрос)     │  ~30 результатов на запрос
└─────────────────────────────┘
    │
    ▼
┌─────────────────────────────┐
│  Дедупликация               │  Убирает дубли по URL
└─────────────────────────────┘
    │
    ▼
┌─────────────────────────────┐
│  Gemini AI                  │  Анализирует батчами по 25
│  (lead-analyzer)            │  Скоринг 0.0-1.0
│                             │  Отсекает score < 0.5
└─────────────────────────────┘
    │
    ▼
┌─────────────────────────────┐
│  JSON файл                  │  output/output_ДАТА_ВРЕМЯ.json
└─────────────────────────────┘
    │
    ▼
┌─────────────────────────────┐
│  Telegram                   │  Отправляет файл в чат(ы)
└─────────────────────────────┘
```

---

## Формат вывода (JSON)

Файлы сохраняются в папку `output/` с именем `output_YYYY-MM-DD_HH-MM-SS.json`:

```json
{
  "goal": "найди 100 лидов которым нужен ИИ ассистент в ОАЭ",
  "search_parameters": {
    "region": "UAE",
    "target_count": 100
  },
  "created_at": "2026-02-19T15:30:00.000Z",
  "leads": [
    {
      "name": "Ahmed Al Rashid",
      "linkedin_url": "https://linkedin.com/in/ahmed-al-rashid",
      "title": "CEO & Founder",
      "company": "TechVentures Dubai",
      "snippet": "Looking to implement AI solutions for our customer service...",
      "relevance_score": 0.92,
      "source_type": "post",
      "why_needs_ai": "CEO стартапа в Дубае, ищет AI-решения для автоматизации"
    }
  ],
  "total_found": 87,
  "search_queries_used": [
    "site:linkedin.com/in CEO UAE AI",
    "site:linkedin.com/posts need AI Dubai"
  ]
}
```

---

## Управление API-ключами

| Ресурс | Лимит | Расход за 1 запуск |
|--------|-------|--------------------|
| Serper.dev (5 ключей) | ~2400 кредитов каждый | ~40-50 кредитов (14 запросов x 3 страницы) |
| Gemini AI | Бесплатный тир | ~$0.003 (1 + ~12 вызовов) |
| Telegram | Без лимита | Бесплатно |

- Ключи Serper ротируются автоматически (round-robin)
- Каждый запрос использует 3 страницы по 10 результатов = 30 результатов
- При 14 запросах: ~420 результатов за один прогон
- Gemini анализирует батчами по 25 и останавливается досрочно, когда набирает цель

---

## Устранение проблем

| Проблема | Решение |
|----------|---------|
| `No SERPER_API_KEY found` | Проверь `.env` — нужен хотя бы 1 ключ SERPER_API_KEY_N |
| `Not enough credits` | Один из ключей Serper исчерпан — удали его из `.env` |
| Gemini ошибки | Проверь GEMINI_API_KEY, попробуй `GEMINI_MODEL=gemini-2.0-flash` |
| Telegram не отправляет | Проверь BOT_TOKEN и CHAT_IDS. Бот должен иметь доступ к чатам |
| Мало результатов | Используй более широкие термины или убери ограничение по региону |
| Хочу детальные логи | Поставь `LOG_LEVEL=debug` в `.env` |

---

## Структура проекта

```
src/
├── index.ts                  # Точка входа (CLI)
├── config.ts                 # Загрузка конфигурации из .env
├── pipeline.ts               # Главный оркестратор (6 шагов)
├── services/
│   ├── gemini.ts             # Google Gemini AI клиент
│   ├── serper.ts             # Serper.dev + ротация ключей + пагинация
│   ├── query-generator.ts    # AI-генерация поисковых запросов
│   └── telegram.ts           # Отправка JSON в Telegram
├── processors/
│   ├── deduplicator.ts       # URL-дедупликация результатов
│   └── lead-analyzer.ts      # Батч-анализ лидов через Gemini
├── types/
│   └── index.ts              # TypeScript интерфейсы
└── utils/
    ├── logger.ts             # Логгер с уровнями
    ├── retry.ts              # Retry с exponential backoff
    └── file.ts               # Запись output JSON
```
