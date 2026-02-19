type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const currentLevel: LogLevel =
  (process.env.LOG_LEVEL as LogLevel) || "info";

function shouldLog(level: LogLevel): boolean {
  return LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[currentLevel];
}

function ts(): string {
  return new Date().toISOString().substring(11, 19);
}

export const log = {
  debug: (msg: string) => {
    if (shouldLog("debug")) console.log(`[${ts()}] [DEBUG] ${msg}`);
  },
  info: (msg: string) => {
    if (shouldLog("info")) console.log(`[${ts()}] [INFO]  ${msg}`);
  },
  warn: (msg: string) => {
    if (shouldLog("warn")) console.warn(`[${ts()}] [WARN]  ${msg}`);
  },
  error: (msg: string) => {
    if (shouldLog("error")) console.error(`[${ts()}] [ERROR] ${msg}`);
  },
};
