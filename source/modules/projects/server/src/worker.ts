// Tiến trình projects-worker: chạy ReleaseWorkflow / MetricsWorkflow.
import { NativeConnection, Worker } from "@temporalio/worker";
import { fileURLToPath } from "node:url";
import * as activities from "./temporal/activities";
import { config, TASK_QUEUE } from "./config";

const connection = await NativeConnection.connect({ address: config.TEMPORAL_ADDRESS });
const worker = await Worker.create({
  connection, namespace: config.TEMPORAL_NAMESPACE, taskQueue: TASK_QUEUE,
  workflowsPath: fileURLToPath(new URL("./temporal/workflows.ts", import.meta.url)), activities,
});
await worker.run();
