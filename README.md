# WinBix AI — Lead Finder v3.0

## Что это?

AI-автоматизация для поиска **горячих лидов** — владельцев бизнесов, которым нужен AI-чатбот, но они ещё не знают об этом.

Ты пишешь одну фразу — система за 3 минуты:
1. Генерирует **37 поисковых запросов по 9 направлениям** (LinkedIn, Reddit, X/Twitter, Facebook, News)
2. Ищет через Google по всем платформам — **1000+ результатов**
3. AI фильтрует: оставляет только реальных владельцев бизнеса
4. **Аудит сайта** — Wappalyzer (3000+ технологий) + Serper Scrape (обход Cloudflare)
5. **Google-отзывы** — прямой доступ через Serper Reviews API
6. **Вакансии** — нанимают ресепшиониста = нужна автоматизация
7. **Новости** — бизнес расширяется? ему нужен AI
8. **Скоринг по 8 факторам** + генерация персонализированных сообщений
9. **Кэширование в SQLite** — не тратит кредиты на повторные проверки
10. Отправляет отчёт в Telegram

---

## Для кого это?

Для команды **WinBix AI**. Мы продаём AI-ассистента — виджет на сайте, который:
- Бронирует в CRM клиента
- Отвечает на FAQ 24/7
- Смотрит свободные даты в календаре и записывает
- Заменяет менеджера в WhatsApp, Instagram, Telegram в нерабочее время

Эта автоматизация находит владельцев бизнесов (клиники, салоны, рестораны, агентства), у которых **нет** такого решения — и которым оно нужно.

---

## Быстрый старт

### 1. Установка

```bash
cd LinkedInFounderFinder
npm install
```

Устанавливаются зависимости:
- `@google/genai` — Gemini AI
- `wapalyzer-core` — определение технологий на сайтах (3000+ технологий)
- `better-sqlite3` — SQLite для кэширования
- `dotenv` — загрузка .env

### 2. Настройка API-ключей

```bash
cp .env.example .env
```

Заполни `.env`:

```env
# Serper.dev — поиск в Google (до 6 ключей, минимум 1)
# Ключи ротируются автоматически round-robin
SERPER_API_KEY_1=ваш_ключ_1
SERPER_API_KEY_2=ваш_ключ_2

# Gemini AI — анализ и генерация
GEMINI_API_KEY=ваш_ключ
GEMINI_MODEL=gemini-2.5-flash-lite

# Telegram — доставка отчётов
TELEGRAM_BOT_TOKEN=токен_бота
TELEGRAM_CHAT_IDS=id_чата_1,id_чата_2
```

### 3. Запуск

```bash
npx tsx src/index.ts "ваш запрос"
```

Результат придёт в Telegram через 2–3 минуты.

---

## Примеры запросов

```bash
# Стоматологи в Дубае
npx tsx src/index.ts "найди 20 стоматологов в Дубае которым нужен AI чатбот на сайт"

# Салоны красоты в ОАЭ
npx tsx src/index.ts "найди 30 владельцев салонов красоты в ОАЭ которым нужна автоматизация"

# Рестораны в Саудовской Аравии
npx tsx src/index.ts "find 50 restaurant owners in Saudi Arabia who need booking automation"

# Клиники в Германии
npx tsx src/index.ts "find 25 clinic owners in Germany who need AI assistant"

# Агентства недвижимости в Катаре
npx tsx src/index.ts "найди 15 агентств недвижимости в Катаре которым нужен чатбот"
```

Можно писать на русском или английском — система понимает оба.

---

## Как работает пайплайн (8 шагов)

```
Твой промпт: "найди 20 стоматологов в Дубае"
    │
    ▼
┌─────────────────────────────────────────────────────────┐
│  ШАГ 1: Генерация запросов (Gemini AI)                  │
│  Создаёт 9 потоков поисковых запросов:                   │
│  1. Владельцы — профили в LinkedIn                      │
│  2. Боль — посты о проблемах с записью/звонками         │
│  3. Мультиплатформа — общий поиск по форумам            │
│  4. WinBix боль — WhatsApp ночью, пропущенные звонки   │
│  5. Вакансии — нанимают ли ресепшиониста                │
│  6. Reddit — обсуждения в сабреддитах                   │
│  7. Twitter/X — твиты о проблемах бизнеса               │
│  8. Facebook — посты в группах                           │
│  9. Новости — расширение, открытие филиалов              │
└─────────────────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────────────────┐
│  ШАГ 2: Поиск (Serper.dev → Google)                     │
│  37 запросов × 3 страницы = ~1000 результатов           │
│  Платформы: LinkedIn, Reddit, X, Facebook, форумы       │
│  Ключи Serper ротируются автоматически (round-robin)    │
└─────────────────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────────────────┐
│  ШАГ 3: Дедупликация                                    │
│  ~1000 → ~770 уникальных (нормализация URL)             │
└─────────────────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────────────────┐
│  ШАГ 4: AI-квалификация (Gemini AI)                     │
│  Анализирует батчами по 25                              │
│  Оставляет ТОЛЬКО реальных владельцев бизнеса           │
│  Выкидывает: AI-компании, консультантов, SaaS           │
└─────────────────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────────────────┐
│  ШАГ 5: ОБОГАЩЕНИЕ (для каждого лида параллельно)       │
│                                                         │
│  Аудит сайта (Wappalyzer + Serper Scrape)              │
│     1. Находит сайт через Serper Search                 │
│     2. Загружает HTML (fetch → Serper Scrape fallback)  │
│     3. Wappalyzer: 3000+ технологий, CMS, CRM          │
│     4. HTML-парсер: 14 чат-виджетов, 8 систем записи   │
│     Нет виджета + нет записи = HOT LEAD                 │
│                                                         │
│  Google-отзывы (Serper Reviews API)                     │
│     Если есть CID — полные тексты отзывов               │
│     Fallback — поисковые сниппеты                       │
│     AI анализирует: жалобы на связь? на запись?         │
│                                                         │
│  Вакансии                                               │
│     Нанимают ресепшиониста / администратора?            │
│     LinkedIn Jobs, Bayt, Indeed                         │
│                                                         │
│  Поиск боли по имени                                   │
│     "Имя человека" + chatbot/automate/AI                │
│                                                         │
│  Новости / Рост бизнеса                                │
│     Serper News API: расширение, найм, инвестиции       │
│     Растущий бизнес = нужна автоматизация              │
└─────────────────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────────────────┐
│  ШАГ 6: Многомерный скоринг (8 факторов)                │
│                                                         │
│  Фактор                      │ Вес                      │
│  ─────────────────────────────┼──────                    │
│  Нет чат-виджета на сайте     │ +0.15                    │
│  Нет онлайн-записи            │ +0.10                    │
│  Жалобы в отзывах             │ +0.18                    │
│  Явно упоминал нужду в AI     │ +0.18                    │
│  Нанимает ресепшиониста       │ +0.12                    │
│  Новости: рост / расширение   │ +0.10                    │
│  Владелец + правильная ниша   │ +0.07                    │
│  Найден в нескольких потоках  │ +0.10                    │
│  ─────────────────────────────┼──────                    │
│  Максимум                     │ 1.00                     │
│                                                         │
│  HOT LEAD = нет чата + нет записи + сайт найден         │
│                                                         │
│  Персонализированное сообщение                          │
│     AI генерирует outreach для hot leads (score >= 0.5) │
│     Учитывает конкретные боли лида                      │
└─────────────────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────────────────┐
│  ШАГ 7: JSON-отчёт → output/output_ДАТА_ВРЕМЯ.json     │
│          Кэширование в SQLite → data/leads_cache.db     │
│  ШАГ 8: Отправка в Telegram                             │
└─────────────────────────────────────────────────────────┘
```

---

## Формат выходного JSON

Каждый запуск создаёт файл в `output/output_YYYY-MM-DD_HH-MM-SS.json`:

```json
{
  "goal": "найди 20 стоматологов в Дубае",
  "pipeline_version": "3.0",
  "search_parameters": {
    "region": "Dubai",
    "target_count": 20,
    "streams": {
      "owner_queries": 5,
      "pain_queries": 6,
      "multiplatform_queries": 4,
      "enhanced_pain_queries": 4,
      "job_posting_queries": 2,
      "reddit_queries": 5,
      "twitter_queries": 5,
      "facebook_queries": 3,
      "news_queries": 3
    }
  },
  "leads": [
    {
      "name": "Dr. Dominique Caron",
      "linkedin_url": "https://linkedin.com/in/...",
      "title": "Owner & Medical Director",
      "company": "Versailles Dental Clinic",
      "why_needs_ai": "No chat widget, no online booking",
      "final_score": 0.62,
      "hot_lead": true,
      "scoring": {
        "no_chat_widget": 0.15,
        "no_booking_system": 0.10,
        "negative_reviews": 0,
        "explicit_pain": 0.18,
        "hiring_receptionist": 0.12,
        "news_growth_signal": 0,
        "base_industry_owner": 0.07,
        "multi_stream": 0,
        "total": 0.62
      },
      "enrichment": {
        "website_audit": {
          "website_url": "https://www.versaillesdentalclinic.com/",
          "chat_widget_detected": false,
          "chat_providers": [],
          "booking_system_detected": false,
          "contact_methods": ["phone", "email", "whatsapp"]
        },
        "review_analysis": {
          "has_booking_complaints": false,
          "has_communication_complaints": false,
          "sentiment_summary": "Positive feedback on service quality"
        },
        "job_posting_signals": {
          "hiring_receptionist": true
        },
        "news_signals": {
          "news_found": true,
          "is_expanding": false,
          "is_hiring": false
        },
        "tech_detection": {
          "technologies": [
            {"name": "Google Tag Manager", "categories": ["Tag managers"]},
            {"name": "Google Analytics", "categories": ["Analytics"]}
          ],
          "has_chat_widget": false,
          "has_booking_system": false,
          "cms_name": null
        }
      },
      "outreach_message": {
        "subject": "Streamlining patient flow",
        "body": "Hi Dr. Caron, noticed your site doesn't have a chat widget...",
        "personalization_points": ["No chat widget", "Hiring receptionist"],
        "language": "en"
      }
    }
  ],
  "enrichment_stats": {
    "leads_enriched": 5,
    "websites_audited": 5,
    "reviews_analyzed": 5,
    "job_postings_checked": 5,
    "news_signals_found": 4,
    "hot_leads_found": 2,
    "outreach_messages_generated": 3,
    "cached_businesses": 5
  }
}
```

### Как читать результат

- **`final_score`** — итоговый балл от 0 до 1. Чем выше — тем горячее.
- **`hot_lead: true`** — нет чат-виджета + нет записи + сайт найден. Идеальный клиент.
- **`scoring`** — разбивка по каждому из 8 факторов.
- **`enrichment.tech_detection`** — все технологии на сайте (Wappalyzer).
- **`enrichment.news_signals`** — растёт ли бизнес, расширяется, инвестиции.
- **`outreach_message`** — готовое персонализированное сообщение для лида.

---

## Настройки

В `.env` можно тонко настраивать поведение:

```env
# ═══ ОСНОВНЫЕ ═══

# Serper.dev — минимум 1 ключ, максимум 6
SERPER_API_KEY_1=...
SERPER_API_KEY_2=...

# Gemini AI
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-2.5-flash-lite

# Telegram
TELEGRAM_BOT_TOKEN=...
TELEGRAM_CHAT_IDS=id1,id2

# Уровень логов: debug | info | warn | error
LOG_LEVEL=info

# ═══ ОБОГАЩЕНИЕ ═══

# Включить/выключить обогащение целиком
ENRICHMENT_ENABLED=true

# Сколько лидов обогащать (больше = дольше + больше API-запросов)
ENRICHMENT_MAX_LEADS=30

# Бюджет Serper-запросов на обогащение (default: 150)
ENRICHMENT_MAX_SERPER_QUERIES=150

# Параллельность (сколько лидов обогащать одновременно)
ENRICHMENT_CONCURRENCY=3

# Таймаут загрузки сайтов (мс). Если timeout — используется Serper Scrape
ENRICHMENT_WEBSITE_TIMEOUT=10000

# ═══ ОТДЕЛЬНЫЕ ФУНКЦИИ ═══

ENRICHMENT_WEBSITE_AUDIT=true     # Аудит сайта (Wappalyzer + Scrape)
ENRICHMENT_REVIEW_ANALYSIS=true   # Анализ Google-отзывов
ENRICHMENT_JOB_SEARCH=true        # Поиск вакансий
ENRICHMENT_PAIN_SEARCH=true       # Поиск боли по имени
ENRICHMENT_NEWS_SIGNALS=true      # Новости / рост бизнеса
ENRICHMENT_OUTREACH=true          # Генерация outreach-сообщений
```

### Советы по экономии API

Приоритет отключения (от менее важного к более важному):
1. `ENRICHMENT_NEWS_SIGNALS=false` — экономит 1 запрос/лид
2. `ENRICHMENT_PAIN_SEARCH=false` — экономит 1 запрос/лид
3. `ENRICHMENT_JOB_SEARCH=false` — экономит 1 запрос/лид
4. `ENRICHMENT_OUTREACH=false` — экономит 1 Gemini-вызов/лид (Serper не тратит)
5. `ENRICHMENT_REVIEW_ANALYSIS=false` — экономит 1 запрос + 1 Gemini/лид
6. `ENRICHMENT_WEBSITE_AUDIT=false` — не рекомендуется, это ключевая функция

---

## SQLite-кэш

При каждом запуске данные сохраняются в `data/leads_cache.db`. Это даёт:

- **Экономия кредитов** — если бизнес уже проверен (< 7 дней), данные берутся из кэша
- **Дедупликация лидов** — трекинг `linkedin_url`, чтобы не показывать одного и того же лида дважды
- **История запусков** — таблица `run_history` с промптом, регионом, количеством лидов
- **Рост базы** — при каждом запуске база растёт, покрытие бизнесов увеличивается

### Таблицы

| Таблица | Назначение |
|---------|-----------|
| `businesses` | Кэш данных о бизнесах (сайт, виджеты, технологии). Протухает через 7 дней |
| `seen_leads` | Все найденные лиды с лучшим скором и статусом hot_lead |
| `run_history` | Лог всех запусков с параметрами |

Кэш создаётся автоматически при первом запуске. Для очистки — просто удалите файл `data/leads_cache.db`.

---

## Serper API — используемые эндпоинты

Serper.dev предоставляет несколько API-эндпоинтов. В v3.0 мы используем 4 из них:

| Эндпоинт | Где используется | Что даёт |
|----------|-----------------|----------|
| `/search` | Основной поиск (9 стримов) + обогащение | Web-результаты Google |
| `/news` | Поиск новостей о бизнесе | Расширение, найм, инвестиции |
| `/reviews` | Анализ отзывов (если есть CID) | Полные тексты Google Reviews |
| `/scrape` | Fallback для аудита сайтов | HTML страницы (обход Cloudflare) |
| `/places` | Подготовлено, не в основном пайплайне | Google Maps бизнесы |

Все эндпоинты используют те же Serper API-ключи, дополнительная регистрация не нужна.

---

## Wappalyzer — определение технологий

В v3.0 интегрирован `wapalyzer-core` (open-source форк Wappalyzer) для профессионального определения технологий на сайтах.

**Что детектирует:**
- **Чат-виджеты** (категория Live Chat): Tidio, Intercom, Drift, Zendesk, Crisp, Tawk.to, LiveChat, HubSpot, Freshdesk/Freshchat, Olark, Chatra, Smartsupp, JivoChat и другие
- **Системы записи** (Appointment Scheduling): Calendly, Acuity, Booksy, Fresha, Mindbody, Setmore, SimplyBook и другие
- **CRM**: Salesforce, HubSpot CRM, Zoho и другие
- **CMS**: WordPress, Wix, Squarespace, Shopify и другие
- **Аналитика**: Google Analytics, Google Tag Manager, Facebook Pixel и другие

Wappalyzer работает **локально** (нет API-вызовов). Результаты дополняют встроенный HTML-парсер (14 паттернов чат-виджетов + 8 систем записи).

---

## Standalone-инструменты (Agent Skills)

Отдельные инструменты, которые можно использовать независимо от полного пайплайна:

### Аудит сайта

```bash
npx tsx skills/website-audit/scripts/audit.ts "Pearl Dental Clinic" "Dubai"
```

Покажет: чат-виджеты, системы записи, технологии (Wappalyzer), контактные методы.

### Анализ отзывов

```bash
npx tsx skills/review-analyzer/scripts/analyze.ts "Dr Joy Dental Clinics" "Dubai"
```

Покажет: жалобы на связь и запись, sentiment summary.

### Обогащение существующего отчёта

```bash
npx tsx skills/lead-finder/scripts/enrich.ts output/output_2026-02-19_14-15-47.json
```

Создаст `output_2026-02-19_14-15-47_enriched.json` с полным обогащением v3.0.

---

## Расход API-ключей

### За один запуск (20 лидов)

| Ресурс | Фаза поиска | Фаза обогащения | Итого |
|--------|-------------|-----------------|-------|
| Serper.dev | ~100 запросов (9 стримов) | ~100 запросов | ~200 |
| Gemini AI | ~8 вызовов (квалификация) | ~40 вызовов (отзывы + outreach) | ~48 |
| Telegram | — | — | 2 сообщения |

### Лимиты и рекомендации

| Ресурс | Лимит | Хватит на |
|--------|-------|-----------|
| Serper.dev (5 ключей × 2500) | ~12 500 запросов | ~60 полных прогонов |
| Gemini AI (бесплатный тир) | 15 RPM | Без проблем |
| SQLite кэш | Безлимитно | Растёт с каждым запуском |
| Telegram | Безлимитно | Бесплатно |

С включённым кэшированием реальный расход уменьшается на 20-50% при повторных запусках в том же регионе.

---

## Устранение проблем

| Проблема | Решение |
|----------|---------|
| `No SERPER_API_KEY found` | Проверь `.env` — нужен хотя бы 1 ключ `SERPER_API_KEY_N` |
| `Not enough credits` | Один из ключей Serper исчерпан — удали его из `.env` |
| Gemini 503 (high demand) | Временное. Система автоматически пропускает batch и идёт дальше |
| Telegram не отправляет | Проверь `TELEGRAM_BOT_TOKEN` и `TELEGRAM_CHAT_IDS`. Бот должен быть в чате |
| Мало результатов | Используй широкие запросы + больше лидов: "найди 50..." |
| Все скоры ~0.07 | Сайты возвращают 403 и Serper Scrape тоже не помог. Нормально для некоторых сайтов |
| Wappalyzer ошибки | Не критично — система автоматически использует fallback HTML-парсер |
| Детальные логи | `LOG_LEVEL=debug` в `.env` |
| Обогащение медленное | Уменьши `ENRICHMENT_MAX_LEADS` или увеличь `ENRICHMENT_CONCURRENCY` |
| Кэш устарел | Удали `data/leads_cache.db` — будет создан заново |
| Экономия API | Выключи функции по приоритету (см. раздел "Советы по экономии") |

---

## Структура проекта

```
LinkedInFounderFinder/
├── src/
│   ├── index.ts                        # CLI — точка входа (v3.0)
│   ├── config.ts                       # Загрузка конфигурации из .env
│   ├── pipeline.ts                     # Главный оркестратор (8 шагов, 9 стримов)
│   ├── services/
│   │   ├── gemini.ts                   # Google Gemini AI клиент
│   │   ├── serper.ts                   # Serper: search + places + reviews + news + scrape
│   │   ├── query-generator.ts          # AI-генерация 9 потоков запросов
│   │   └── telegram.ts                 # Отправка JSON в Telegram
│   ├── processors/
│   │   ├── deduplicator.ts             # URL-дедупликация
│   │   ├── lead-analyzer.ts            # AI-квалификация лидов
│   │   └── multi-scorer.ts             # Скоринг по 8 факторам
│   ├── enrichment/
│   │   ├── enrichment-orchestrator.ts  # Координатор обогащения + кэш
│   │   ├── website-auditor.ts          # Аудит: fetch → Serper Scrape → Wappalyzer
│   │   ├── review-analyzer.ts          # Отзывы: Serper Reviews → Gemini
│   │   ├── job-signal-searcher.ts      # Вакансии: LinkedIn Jobs, Bayt, Indeed
│   │   ├── news-searcher.ts            # Новости: Serper News API
│   │   └── outreach-generator.ts       # Персонализированные сообщения
│   ├── types/
│   │   └── index.ts                    # Все TypeScript-типы
│   └── utils/
│       ├── logger.ts                   # Логгер
│       ├── retry.ts                    # Retry с exponential backoff
│       ├── file.ts                     # Запись JSON-файлов
│       ├── html-analyzer.ts            # Детектор виджетов (14 чат + 8 букинг)
│       ├── tech-detector.ts            # Wappalyzer: 3000+ технологий
│       ├── cache.ts                    # SQLite кэш (businesses, leads, runs)
│       └── concurrency.ts             # Параллельное выполнение + BudgetTracker
├── skills/                             # Agent Skills (agentskills.io)
│   ├── lead-finder/                    # Полный пайплайн + standalone enrich
│   ├── website-audit/                  # Standalone аудит сайта
│   └── review-analyzer/               # Standalone анализ отзывов
├── data/                               # SQLite кэш (создаётся автоматически)
│   └── leads_cache.db
├── output/                             # Сгенерированные JSON-отчёты
├── .env                                # API-ключи (не коммитить!)
├── .env.example                        # Шаблон для .env
├── package.json
└── tsconfig.json
```

---

## Что нового в v3.0 (по сравнению с v2.0)

| Функция | v2.0 | v3.0 |
|---------|------|------|
| Поисковые стримы | 5 | **9** (+Reddit, Twitter/X, Facebook, News) |
| Raw results за запуск | ~700 | **~1000+** |
| Определение технологий | 14 паттернов HTML | **Wappalyzer (3000+ технологий)** |
| Обход Cloudflare | Нет (403 ошибки) | **Serper Scrape API** |
| Google-отзывы | Поиск сниппетов | **Serper Reviews API** (полные тексты) |
| Новости | Нет | **Serper News API** |
| Скоринг | 7 факторов | **8 факторов** (+рост бизнеса) |
| Outreach-сообщения | Нет | **AI-генерация** для hot leads |
| Кэширование | Нет | **SQLite** (businesses + leads + runs) |
| Платформы | LinkedIn, Twitter, Reddit | **+Facebook, News** |
| Бюджет обогащения | 100 запросов | **150 запросов** |

---

## Agent Skills

Проект поддерживает стандарт [Agent Skills](https://agentskills.io). Каждый инструмент оформлен как skill с `SKILL.md`. AI-агенты (Claude Code и др.) могут автоматически обнаруживать и использовать эти навыки.

Skills находятся в `skills/`. Каждый содержит `SKILL.md` (описание) и `scripts/` (исполняемые скрипты).
