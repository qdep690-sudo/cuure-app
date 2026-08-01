/**
 * Lightweight app logger — prefixes tags so Metro/console output is easy to scan.
 * Toggle with EXPO_PUBLIC_LOG_LEVEL=debug|info|warn|error|silent
 */

type LogLevel = "debug" | "info" | "warn" | "error" | "silent";

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

const configured = (process.env.EXPO_PUBLIC_LOG_LEVEL ?? "info").toLowerCase() as LogLevel;
const threshold = LEVEL_ORDER[configured] ?? LEVEL_ORDER.info;

const stamp = () => new Date().toISOString().slice(11, 23);

function shouldLog(level: LogLevel) {
  return LEVEL_ORDER[level] >= threshold;
}

function format(tag: string, message: string, extra?: unknown) {
  const base = `[${stamp()}] [Cuure:${tag}] ${message}`;
  return extra === undefined ? [base] : [base, extra];
}

export const logger = {
  debug(tag: string, message: string, extra?: unknown) {
    if (!shouldLog("debug")) return;
    console.debug(...format(tag, message, extra));
  },
  info(tag: string, message: string, extra?: unknown) {
    if (!shouldLog("info")) return;
    console.log(...format(tag, message, extra));
  },
  warn(tag: string, message: string, extra?: unknown) {
    if (!shouldLog("warn")) return;
    console.warn(...format(tag, message, extra));
  },
  error(tag: string, message: string, extra?: unknown) {
    if (!shouldLog("error")) return;
    console.error(...format(tag, message, extra));
  },
};

export default logger;
