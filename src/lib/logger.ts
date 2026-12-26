/**
 * Structured logging utility for Pension
 * Provides consistent logging across client and server with proper log levels
 */

const isServer = typeof window === "undefined";
const isDev = process.env.NODE_ENV === "development";

type LogLevel = "error" | "warn" | "info" | "debug";
type LogMeta = Record<string, unknown>;

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  meta?: LogMeta;
  service: string;
}

function formatLog(level: LogLevel, message: string, meta?: LogMeta): LogEntry {
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    service: "pension",
  };

  if (meta && Object.keys(meta).length > 0) {
    entry.meta = meta;
  }

  return entry;
}

function output(level: LogLevel, entry: LogEntry): void {
  if (isServer) {
    // Server-side: JSON structured logging for log aggregation
    const logFn =
      level === "error"
        ? console.error
        : level === "warn"
          ? console.warn
          : console.log;
    logFn(JSON.stringify(entry));
  } else {
    // Client-side: human-readable in dev, minimal in prod
    if (isDev) {
      const logFn =
        level === "error"
          ? console.error
          : level === "warn"
            ? console.warn
            : level === "debug"
              ? console.debug
              : console.info;
      logFn(`[${level.toUpperCase()}] ${entry.message}`, entry.meta || "");
    } else if (level === "error" || level === "warn") {
      // Only log errors/warnings in production client
      console[level](entry.message, entry.meta);
    }
  }
}

export const logger = {
  error: (message: string, meta?: LogMeta) => {
    output("error", formatLog("error", message, meta));
  },

  warn: (message: string, meta?: LogMeta) => {
    output("warn", formatLog("warn", message, meta));
  },

  info: (message: string, meta?: LogMeta) => {
    output("info", formatLog("info", message, meta));
  },

  debug: (message: string, meta?: LogMeta) => {
    // Only log debug in development
    if (isDev) {
      output("debug", formatLog("debug", message, meta));
    }
  },
};

export default logger;
