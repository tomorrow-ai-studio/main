// Workflow của module AI: AgentJobWorkflow (một lần) và DirectorWorkflow (sản xuất dài, có người duyệt).
// Chỉ import phần thuần (vocabulary): bundle workflow của Temporal không được kéo node:crypto.
import type { EventData } from "@studio/contracts";
import { MILESTONES, type MilestoneKey, type TaskKind } from "@studio/contracts/vocabulary";
import {
  ApplicationFailure, condition, continueAsNew, defineSignal, executeChild, proxyActivities, setHandler, workflowInfo,
} from "@temporalio/workflow";
import { defaultPlan, isComplete, readyTasks, reopen, settleMilestones, type Plan, type PlanTask } from "../domain/planner";
import type * as acts from "./activities";

const a = proxyActivities<typeof acts>({ startToCloseTimeout: "15 minutes", retry: { maximumAttempts: 3 } });
// Task có thể gọi render (tới 30 phút mỗi lần): heartbeat để phát hiện worker chết sớm.
const long = proxyActivities<typeof acts>({ startToCloseTimeout: "90 minutes", heartbeatTimeout: "2 minutes", retry: { maximumAttempts: 2 } });

// ---------------- AgentJob ----------------
export async function AgentJobWorkflow(req: EventData<"AgentJobRequested.v1">): Promise<void> {
  const r = await a.runAgentJob(req);
  await a.finishAgentJob(req, r);
}

// ---------------- Task ----------------
export async function AgentTaskWorkflow(projectId: string, task: PlanTask, feedback?: string): Promise<{ costUsd: number; criticScore: number | null }> {
  const r = await long.runTask(projectId, task.kind, task.assignee, task.model, feedback);
  const score = task.assignee === "critic" ? null : await a.critique(projectId, r.artifactId, task.assignee);
  return { costUsd: r.costUsd, criticScore: score };
}

// ---------------- Director ----------------
export const milestoneApproved = defineSignal<[{ milestone: MilestoneKey }]>("milestone_approved");
export const milestoneReturned = defineSignal<[{ milestone: MilestoneKey; feedback: string }]>("milestone_returned");
export const humanMessage = defineSignal<[{ text: string }]>("human_message");
export const productionCommand = defineSignal<[EventData<"ProductionCommand.v1">]>("production_command");
export const changeDecided = defineSignal<[{ changeId: string; accept: boolean; reopens: MilestoneKey[] }]>("change_decided");

interface DirectorState { plan: Plan; returns: Partial<Record<MilestoneKey, number>>; scores: Partial<Record<TaskKind, number>>; feedback: Partial<Record<TaskKind, string>> }

export async function DirectorWorkflow(start: EventData<"ProductionStarted.v1">, resumed?: DirectorState): Promise<void> {
  const pid = start.projectId;
  const st: DirectorState = resumed ?? { plan: defaultPlan(start.engines), returns: {}, scores: {}, feedback: {} };
  const inbox: string[] = [];
  let cancelled = false;
  let dirty = true;

  const setTask = (kind: TaskKind, patch: Partial<PlanTask>) => {
    st.plan = { ...st.plan, tasks: st.plan.tasks.map((t) => (t.kind === kind ? { ...t, ...patch } : t)) };
    return st.plan.tasks.find((t) => t.kind === kind)!;
  };

  setHandler(milestoneApproved, ({ milestone }) => { st.plan.milestones[milestone] = "locked"; dirty = true; });
  setHandler(milestoneReturned, ({ milestone, feedback }) => {
    st.plan.milestones[milestone] = "open";
    st.returns[milestone] = (st.returns[milestone] ?? 0) + 1;
    const ms = MILESTONE_TASKS[milestone];
    for (const k of ms) { setTask(k, { state: "returned" }); st.feedback[k] = feedback; }
    dirty = true;
  });
  setHandler(humanMessage, ({ text }) => { inbox.push(text); dirty = true; });
  setHandler(changeDecided, ({ accept, reopens }) => { if (accept) st.plan = reopen(st.plan, reopens); dirty = true; });
  setHandler(productionCommand, (cmd) => {
    if (cmd.command === "cancel") cancelled = true;
    if (cmd.command === "set_task") {
      const cur = st.plan.tasks.find((t) => t.kind === cmd.task);
      if (cur?.state === "todo") setTask(cmd.task, { engine: cmd.engine ?? cur.engine, model: cmd.model ?? cur.model });
    }
    if (cmd.command === "redo_shot") { setTask("shots", { state: "returned" }); st.feedback.shots = `Shot ${cmd.shotNo}: ${cmd.feedback}`; }
    // select_take: TODO ghi lựa chọn take vào artifact shots
    dirty = true;
  });

  if (!resumed) await a.initProduction(start, st.plan.tasks);

  const running = new Map<TaskKind, Promise<void>>();
  while (!cancelled && !isComplete(st.plan)) {
    while (inbox.length) await a.directorReply(pid, inbox.shift()!);

    for (const kind of readyTasks(st.plan)) {
      if (running.has(kind)) continue;
      const cur = st.plan.tasks.find((t) => t.kind === kind)!;
      const task = setTask(kind, { state: "running", attempts: cur.attempts + 1 });
      await a.saveTask(pid, task);
      const fb = st.feedback[kind];
      delete st.feedback[kind];
      running.set(kind, executeChild(AgentTaskWorkflow, { workflowId: `${pid}-${kind}-${task.attempts}`, taskQueue: "agents", args: [pid, task, fb] })
        .then(async (r) => {
          if (r.criticScore !== null) st.scores[kind] = r.criticScore;
          await a.saveTask(pid, setTask(kind, { state: "done", costUsd: cur.costUsd + r.costUsd }));
        })
        .catch(async () => { await a.saveTask(pid, setTask(kind, { state: "failed" })); })
        .finally(() => { running.delete(kind); dirty = true; }));
    }

    const spent = await a.spentUsd(pid);
    for (const act of settleMilestones(st.plan, start.autonomy, (m) => ({
      criticScore: minScore(st.scores, MILESTONE_TASKS[m]), spentUsd: spent, budgetUsd: start.budgetCapUsd, returns: st.returns[m] ?? 0,
    }))) {
      const score = minScore(st.scores, MILESTONE_TASKS[act.milestone]);
      if (act.type === "auto_lock") {
        st.plan.milestones[act.milestone] = "locked";
        await a.milestoneEvent(pid, "auto_locked", act.milestone, score);
      } else {
        st.plan.milestones[act.milestone] = "awaiting";
        if (act.type === "escalate") await a.directorSay(pid, `Mình cần bạn xem mốc ${act.milestone}: ${act.reason}.`);
        await a.milestoneEvent(pid, "ready", act.milestone, score);
      }
    }

    if (st.plan.tasks.some((t) => t.state === "failed") && running.size === 0) {
      await a.directorSay(pid, "Có bước bị lỗi sau nhiều lần thử. Bạn kiểm tra trang Runs của module AI.");
      await a.setProductionState(pid, "failed");
      throw ApplicationFailure.nonRetryable("task failed");
    }

    dirty = false;
    await condition(() => dirty || cancelled);
    if (workflowInfo().historyLength > 8000 && running.size === 0) await continueAsNew<typeof DirectorWorkflow>(start, st);
  }

  if (cancelled) { await a.setProductionState(pid, "cancelled"); return; }
  await a.completeProduction(pid);
  // TODO: viết bài học vào bộ nhớ (lessons) từ quyết định duyệt và điểm Critic
}

const MILESTONE_TASKS = Object.fromEntries(MILESTONES.map((m) => [m.key, m.tasks as readonly TaskKind[]])) as Record<MilestoneKey, readonly TaskKind[]>;
const minScore = (scores: Partial<Record<TaskKind, number>>, kinds: readonly TaskKind[]) => {
  const xs = kinds.map((k) => scores[k]).filter((x): x is number => x !== undefined);
  return xs.length ? Math.min(...xs) : null;
};
