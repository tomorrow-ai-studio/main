// Tiến trình ai-api: HTTP + nhận sự kiện (→ workflow/signal) + relay outbox.
import { makeBus, makeServer, PgOutbox, startRelay, temporalClient } from "@studio/common";
import { config } from "./config";
import { db, log, pool, storage } from "./deps";
import { seed } from "./seed";
import { AgentRegistry } from "./domain/registry";
import { subscribeAll } from "./handlers";
import { registerRoutes } from "./routes";

const registry = AgentRegistry.fromDir(config.AGENTS_DIR);
await seed().catch((e) => log.warn({ err: String(e) }, "seed bỏ qua (DB chưa migrate?)"));
void import("./litellm-sync").then((m) => m.syncLitellm()).catch((e) => log.warn({ err: String(e) }, "sync litellm"));
void storage.ensureBucket().catch((e) => log.warn({ err: String(e) }, "bucket ai"));
// AI không chạy được nếu thiếu Temporal: để pod khởi động lại thay vì nuốt sự kiện.
const temporal = await temporalClient(config.TEMPORAL_ADDRESS, config.TEMPORAL_NAMESPACE);

const bus = await makeBus(config.NATS_URL);
await subscribeAll(bus, temporal);
const stopRelay = startRelay("ai", new PgOutbox(db), bus, log);

const { app } = makeServer({ module: "ai", ready: async () => (await pool.query("select 1")).rowCount === 1 });
registerRoutes(app, registry);
await app.listen({ host: "0.0.0.0", port: config.PORT });

for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, async () => { stopRelay(); await app.close(); await bus.close(); await pool.end(); process.exit(0); });
