import { loadConfig } from "@studio/common";
import { z } from "zod";

export const config = loadConfig({
  MAX_PARALLEL: z.coerce.number().default(2),
  DEFAULT_BUDGET_USD: z.coerce.number().default(15),
  PUBLISHER_BUDGET_USD: z.coerce.number().default(0.3),
  /** Khoá mã hoá token tài khoản đăng bài (32 byte base64) */
  ACCOUNTS_KEY: z.string().optional(),
  /** URL công khai (redirect OAuth): https://virture-studio.vodka.bid */
  PUBLIC_URL: z.string().default("http://localhost:5182"),
});
export const TASK_QUEUE = "projects";
