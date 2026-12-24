// Sự kiện AI nhận → khởi động workflow hoặc gửi signal (docs/trien-khai/03-ai/du-lieu-api.md "Nhận").
import { type EventBus, PgInbox, idempotent } from "@studio/common";
import { parseEventData, type StudioEvent } from "@studio/contracts";
import type { Client } from "@temporalio/client";
import { WorkflowExecutionAlreadyStartedError } from "@temporalio/client";
import { eq } from "drizzle-orm";
import { QUEUES } from "./config";
import { db, log } from "./deps";
import { changeRequests, metricsSeen, preferences } from "./db/schema";

const director = (pid: string) => `director-${pid}`;

async function start(temporal: Client, type: string, workflowId: string, taskQueue: string, args: unknown[]) {
  try {
    await temporal.workflow.start(type, { workflowId, taskQueue, args });
  } catch (e) {
    if (!(e instanceof WorkflowExecutionAlreadyStartedError)) throw e; // giao lại sự kiện: bỏ qua
  }
}

export async function handle(ev: StudioEvent, temporal: Client) {
  switch (ev.type) {
    case "AgentJobRequested.v1": {
      const d = parseEventData("AgentJobRequested.v1", ev.data);
      return start(temporal, "AgentJobWorkflow", `job-${d.jobId}`, QUEUES.agents, [d]);
    }
    case "ProductionStarted.v1": {
      const d = parseEventData("ProductionStarted.v1", ev.data);
      return start(temporal, "DirectorWorkflow", director(d.projectId), QUEUES.director, [d]);
    }
    case "MilestoneApproved.v1": {
      const d = parseEventData("MilestoneApproved.v1", ev.data);
      return temporal.workflow.getHandle(director(d.projectId)).signal("milestone_approved", { milestone: d.milestone });
    }
    case "MilestoneReturned.v1": {
      const d = parseEventData("MilestoneReturned.v1", ev.data);
      await db.insert(preferences).values({ source: "MilestoneReturned", text: `${d.milestone}: ${d.feedback}` });
      return temporal.workflow.getHandle(director(d.projectId)).signal("milestone_returned", { milestone: d.milestone, feedback: d.feedback });
    }
    case "HumanMessagePosted.v1": {
      const d = parseEventData("HumanMessagePosted.v1", ev.data);
      return temporal.workflow.getHandle(director(d.projectId)).signal("human_message", { text: d.text });
    }
    case "ChangeRequestDecided.v1": {
      const d = parseEventData("ChangeRequestDecided.v1", ev.data);
      const [c] = await db.update(changeRequests).set({ decision: d.accept ? "accept" : "reject" }).where(eq(changeRequests.id, d.changeId)).returning();
      return temporal.workflow.getHandle(director(d.projectId)).signal("change_decided", { changeId: d.changeId, accept: d.accept, reopens: c?.reopens ?? [] });
    }
    case "ProductionCommand.v1": {
      const d = parseEventData("ProductionCommand.v1", ev.data);
      return temporal.workflow.getHandle(director(d.projectId)).signal("production_command", d);
    }
    case "IdeaRejected.v1": {
      const d = parseEventData("IdeaRejected.v1", ev.data);
      if (d.reason && d.reason !== "expired") await db.insert(preferences).values({ source: "IdeaRejected", text: `${d.title}: ${d.reason}` });
      return;
    }
    case "MetricsCollected.v1": {
      const d = parseEventData("MetricsCollected.v1", ev.data);
      await db.insert(metricsSeen).values({ projectId: d.projectId, postId: d.postId, at: d.at, data: d }).onConflictDoNothing();
      return;
    }
    default:
      log.warn({ type: ev.type }, "sự kiện không xử lý");
  }
}

export async function subscribeAll(bus: EventBus, temporal: Client) {
  const inbox = new PgInbox(db);
  const h = idempotent(inbox, (e) => handle(e, temporal));
  await bus.subscribe("ai-jobs", ["AgentJobRequested.v1"], h);
  await bus.subscribe("ai-projects", [
    "ProductionStarted.v1", "MilestoneApproved.v1", "MilestoneReturned.v1", "HumanMessagePosted.v1",
    "ChangeRequestDecided.v1", "ProductionCommand.v1", "MetricsCollected.v1",
  ], h);
  await bus.subscribe("ai-ideas", ["IdeaRejected.v1"], h);
}
