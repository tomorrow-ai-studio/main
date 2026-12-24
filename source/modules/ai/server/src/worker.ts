// Tiến trình ai-worker. WORKER_QUEUES chọn queue (director, agents); mặc định chạy cả hai.
import { NativeConnection, Worker } from "@temporalio/worker";
import { fileURLToPath } from "node:url";
import * as activities from "./temporal/activities";
import { config, QUEUES } from "./config";

const queues = (process.env.WORKER_QUEUES ?? `${QUEUES.director},${QUEUES.agents}`).split(",").map((s) => s.trim()).filter(Boolean);
const connection = await NativeConnection.connect({ address: config.TEMPORAL_ADDRESS });
const workflowsPath = fileURLToPath(new URL("./temporal/workflows.ts", import.meta.url));

const workers = await Promise.all(queues.map((taskQueue) =>
  Worker.create({ connection, namespace: config.TEMPORAL_NAMESPACE, taskQueue, workflowsPath, activities })));
await Promise.all(workers.map((w) => w.run()));
