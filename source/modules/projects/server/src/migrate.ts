// Chạy migration Drizzle (Helm hook pre-install/pre-upgrade): npm run migrate
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { fileURLToPath } from "node:url";
import { db, log, pool } from "./deps";

await migrate(db, { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) });
log.info("migrations applied");
await pool.end();
