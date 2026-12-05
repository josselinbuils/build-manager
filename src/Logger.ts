import { green, red } from './utils/colors.ts';

export const LogLevel = {
  Error: 'ERROR',
  Info: 'INFO',
} as const;

export type LogLevel = (typeof LogLevel)[keyof typeof LogLevel];

export const Logger = {
  error(str: string): void {
    log(LogLevel.Error, str);
  },
  info(str: string): void {
    log(LogLevel.Info, str);
  },
};

function log(level: LogLevel, str: string): void {
  const now = new Date();
  const time = `[${now.toDateString()} ${now.toLocaleTimeString()}]`;
  const prefix =
    level === LogLevel.Error
      ? `${time} ${red(level)}`
      : `${time} [${green(level)}]`;

  console.log(`${prefix} ${str}`);
}
