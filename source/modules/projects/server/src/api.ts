// Tiến trình projects-api: HTTP + nhận sự kiện + relay outbox.
import { makeBus, makeServer, PgOutbox, startRelay, temporalClient } from "@studio/common";
import { config } from "./config";
import { db, log, pool, storage } from "./deps";
import { subscribeAll } from "./handlers";
import { registerRoutes } from "./routes";

const temporal = await temporalClient(config.TEMPORAL_ADDRESS, config.TEMPORAL_NAMESPACE).catch((e) => {
  log.warn({ err: e }, "không nối được Temporal; phát hành sẽ tắt");
  return null;
});

void storage.ensureBucket().catch((e) => log.warn({ err: String(e) }, "bucket"));
const bus = await makeBus(config.NATS_URL);
await subscribeAll(bus, temporal);
const stopRelay = startRelay("projects", new PgOutbox(db), bus, log);

const { app } = makeServer({ module: "projects", ready: async () => (await pool.query("select 1")).rowCount === 1 });
registerRoutes(app, temporal);
await app.listen({ host: "0.0.0.0", port: config.PORT });

for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, async () => { stopRelay(); await app.close(); await bus.close(); await pool.end(); process.exit(0); });
