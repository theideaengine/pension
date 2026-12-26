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

  // Specialized loggers for common operations
  ai: {
    request: (provider: string, model: string, meta?: LogMeta) => {
      logger.info(`AI request: ${provider}/${model}`, {
        type: "ai_request",
        provider,
        model,
        ...meta,
      });
    },
    response: (provider: string, model: string, meta?: LogMeta) => {
      logger.debug(`AI response: ${provider}/${model}`, {
        type: "ai_response",
        provider,
        model,
        ...meta,
      });
    },
    error: (provider: string, error: unknown, meta?: LogMeta) => {
      logger.error(`AI error: ${provider}`, {
        type: "ai_error",
        provider,
        error: error instanceof Error ? error.message : String(error),
        ...meta,
      });
    },
  },

  rag: {
    search: (query: string, results: number, meta?: LogMeta) => {
      logger.debug(`RAG search: ${results} results`, {
        type: "rag_search",
        queryLength: query.length,
        results,
        ...meta,
      });
    },
    init: (status: "success" | "failed", meta?: LogMeta) => {
      const level = status === "failed" ? "warn" : "info";
      logger[level](
        `RAG ${status === "success" ? "connected" : "not available"}`,
        { type: "rag_init", status, ...meta },
      );
    },
  },

  webhook: {
    received: (type: string, meta?: LogMeta) => {
      logger.info(`Webhook received: ${type}`, {
        type: "webhook",
        eventType: type,
        ...meta,
      });
    },
    error: (type: string, error: unknown, meta?: LogMeta) => {
      logger.error(`Webhook error: ${type}`, {
        type: "webhook_error",
        eventType: type,
        error: error instanceof Error ? error.message : String(error),
        ...meta,
      });
    },
  },

  performance: {
    metric: (name: string, value: number, unit: string, meta?: LogMeta) => {
      logger.debug(`Perf: ${name}=${value}${unit}`, {
        type: "performance",
        name,
        value,
        unit,
        ...meta,
      });
    },
  },
};

export default logger;
