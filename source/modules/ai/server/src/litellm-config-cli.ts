// In config.yaml của LiteLLM từ DB: npm run litellm:config -w @studio/ai-server > litellm.yaml
import { db, pool } from "./deps";
import { models, providers } from "./db/schema";
import { litellmConfig } from "./domain/litellm";

process.stdout.write(litellmConfig(await db.select().from(providers), await db.select().from(models)));
await pool.end();
