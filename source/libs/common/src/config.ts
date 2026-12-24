// Cấu hình chung đọc từ biến môi trường (Secret/ConfigMap do Helm cấp). Không bao giờ log giá trị bí mật.
import { z } from "zod";

export const BaseEnv = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(8080),
  LOG_LEVEL: z.string().default("info"),
  DATABASE_URL: z.string().default("postgres://studio:studio@localhost:5432/studio"),
  /** "memory" để chạy local/test không cần NATS */
  NATS_URL: z.string().default("memory"),
  TEMPORAL_ADDRESS: z.string().default("localhost:7233"),
  TEMPORAL_NAMESPACE: z.string().default("default"),
  S3_ENDPOINT: z.string().default("http://localhost:9000"),
  S3_BUCKET: z.string().default("studio"),
  /** Đường dẫn gốc sau ingress: /ideas, /projects, /ai */
  BASE_PATH: z.string().default(""),
});
export type BaseEnv = z.infer<typeof BaseEnv>;

export function loadConfig<S extends z.ZodRawShape>(extra: S, env: NodeJS.ProcessEnv = process.env) {
  return BaseEnv.extend(extra).parse(env) as BaseEnv & z.infer<z.ZodObject<S>>;
}
