import pino from 'pino';

const isTTY = process.stdout.isTTY;

export function createLogger({ verbose = false } = {}) {
  return pino({
    level: verbose ? 'debug' : 'info',
    transport: isTTY
      ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } }
      : undefined,
  });
}

export const logger = createLogger();
