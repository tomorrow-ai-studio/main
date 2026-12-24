// Bảng outbox/inbox dùng chung cấu trúc; mỗi module đặt chúng trong DB riêng của mình.
import { and, asc, eq, isNull, lt, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { StudioEvent } from "@studio/contracts";
import type { OutboxRow, OutboxStore } from "./outbox";
import type { InboxStore } from "./inbox";

export const outbox = pgTable("outbox", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  event: jsonb("event").$type<StudioEvent>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  attempts: integer("attempts").default(0).notNull(),
  lastError: text("last_error"),
});

export const inbox = pgTable("inbox", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = NodePgDatabase<any>;

/** Ghi sự kiện vào outbox; gọi trong cùng transaction với thay đổi nghiệp vụ. */
export async function enqueue(tx: Db, ev: StudioEvent) {
  await tx.insert(outbox).values({ id: ev.id, type: ev.type, event: ev });
}

export class PgOutbox implements OutboxStore {
  constructor(private db: Db, private maxAttempts = 20) {}
  async pending(n: number): Promise<OutboxRow[]> {
    // TODO: FOR UPDATE SKIP LOCKED khi chạy nhiều replica relay
    const rows = await this.db.select().from(outbox)
      .where(and(isNull(outbox.sentAt), lt(outbox.attempts, this.maxAttempts)))
      .orderBy(asc(outbox.createdAt)).limit(n);
    return rows.map((r) => ({ id: r.id, event: r.event, attempts: r.attempts }));
  }
  async markSent(id: string) { await this.db.update(outbox).set({ sentAt: new Date() }).where(eq(outbox.id, id)); }
  async markFailed(id: string, error: string) {
    await this.db.update(outbox).set({ attempts: sql`${outbox.attempts} + 1`, lastError: error }).where(eq(outbox.id, id));
  }
}

export class PgInbox implements InboxStore {
  constructor(private db: Db) {}
  async tryClaim(id: string, type: string) {
    const r = await this.db.insert(inbox).values({ id, type }).onConflictDoNothing().returning({ id: inbox.id });
    return r.length > 0;
  }
}
