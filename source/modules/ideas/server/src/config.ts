import { loadConfig } from "@studio/common";
import { z } from "zod";

export const config = loadConfig({
  YOUTUBE_API_KEY: z.string().optional(),
  SCOUT_BUDGET_USD: z.coerce.number().default(0.5),
  SCOUT_TIMEOUT_MIN: z.coerce.number().default(30),
});
export const TASK_QUEUE = "ideas";
