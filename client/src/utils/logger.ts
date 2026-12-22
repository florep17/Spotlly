export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  category: string;
  message: string;
  meta?: Record<string, unknown>;
}

const MAX_BUFFER_SIZE = 100;
const logBuffer: LogEntry[] = [];

function record(level: LogLevel, category: string, message: string, meta?: Record<string, unknown>) {
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    category,
    message,
    meta,
  };

  logBuffer.push(entry);
  if (logBuffer.length > MAX_BUFFER_SIZE) {
    logBuffer.shift();
  }

  const prefix = `[${entry.timestamp}] [${level.toUpperCase()}] [${category}]`;
  if (level === 'error') {
    console.error(prefix, message, meta ?? '');
  } else if (level === 'warn') {
    console.warn(prefix, message, meta ?? '');
  } else if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.log(prefix, message, meta ?? '');
  }
}

export const logger = {
  debug: (category: string, message: string, meta?: Record<string, unknown>) =>
    record('debug', category, message, meta),
  info: (category: string, message: string, meta?: Record<string, unknown>) =>
    record('info', category, message, meta),
  warn: (category: string, message: string, meta?: Record<string, unknown>) =>
    record('warn', category, message, meta),
  error: (category: string, message: string, meta?: Record<string, unknown>) =>
    record('error', category, message, meta),
  getRecentLogs: (): LogEntry[] => [...logBuffer],
  clearLogs: () => {
    logBuffer.length = 0;
  },
};
