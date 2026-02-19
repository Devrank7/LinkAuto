import { AppConfig } from "./types/index.js";

export function loadConfig(): AppConfig {
  const serperKeys = [
    process.env.SERPER_API_KEY_1,
    process.env.SERPER_API_KEY_2,
    process.env.SERPER_API_KEY_3,
    process.env.SERPER_API_KEY_4,
    process.env.SERPER_API_KEY_5,
    process.env.SERPER_API_KEY_6,
  ].filter((k): k is string => !!k);

  if (serperKeys.length === 0) {
    throw new Error("No SERPER_API_KEY_* found in .env");
  }
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY not set in .env");
  }
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    throw new Error("TELEGRAM_BOT_TOKEN not set in .env");
  }

  return {
    serperApiKeys: serperKeys,
    geminiApiKey: process.env.GEMINI_API_KEY,
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
    telegramChatIds: (process.env.TELEGRAM_CHAT_IDS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    geminiModel: process.env.GEMINI_MODEL || "gemini-2.0-flash",
    serperResultsPerQuery: 10,
    pagesPerQuery: 3,
    maxRetries: 3,
    retryDelayMs: 1000,
  };
}
