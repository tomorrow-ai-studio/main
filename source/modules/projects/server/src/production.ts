// Bắt đầu sản xuất khi còn chỗ: queued → producing, phát ProductionStarted.
import { enqueue, outboxEvent } from "@studio/common";
import { and, desc, eq, inArray } from "drizzle-orm";
import { config } from "./config";
import { db } from "./deps";
import { briefs, projects } from "./db/schema";
import { pickToStart } from "./domain/project";

export async function startQueued() {
  const all = await db.select({ id: projects.id, status: projects.status, createdAt: projects.createdAt }).from(projects)
    .where(inArray(projects.status, ["queued", "producing"]));
  const ids = pickToStart(all, config.MAX_PARALLEL);
  for (const id of ids) {
    await db.transaction(async (tx) => {
      const [p] = await tx.update(projects).set({ status: "producing", startedAt: new Date() })
        .where(and(eq(projects.id, id), eq(projects.status, "queued"))).returning();
      if (!p) return;
      const [b] = await tx.select().from(briefs).where(eq(briefs.projectId, id)).orderBy(desc(briefs.version)).limit(1);
      await enqueue(tx, outboxEvent("projects", "ProductionStarted.v1", {
        projectId: id, title: p.title, format: p.format, budgetCapUsd: p.budgetCap, autonomy: p.autonomy, engines: p.engines,
        brief: {
          audience: b?.audience ?? "", goal: b?.goal ?? "", keyMessage: b?.keyMessage ?? "", hook: b?.hook ?? "",
          cta: b?.cta ?? "", tone: b?.tone ?? "", mustAvoid: b?.mustAvoid ?? "",
        },
      }, { subject: id }));
    });
  }
  return ids;
}
