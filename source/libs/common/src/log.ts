import pino from "pino";

const REDACT = ["*.apiKey", "*.api_key", "*.token", "*.password", "headers.authorization", "headers.cookie"];

export function makeLogger(module: string, level = process.env.LOG_LEVEL ?? "info") {
  return pino({ level, base: { module }, redact: { paths: REDACT, censor: "[redacted]" } });
}
export type Logger = ReturnType<typeof makeLogger>;
