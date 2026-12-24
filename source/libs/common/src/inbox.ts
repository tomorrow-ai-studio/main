// Inbox: bên nhận ghi event id trước khi xử lý; trùng id → bỏ qua (giao lại an toàn).
import type { StudioEvent } from "@studio/contracts";
import type { Handler } from "./bus";

export interface InboxStore {
  /** true nếu id chưa từng xử lý và vừa được ghi nhận (INSERT … ON CONFLICT DO NOTHING) */
  tryClaim(eventId: string, type: string): Promise<boolean>;
}

export class MemoryInbox implements InboxStore {
  seen = new Set<string>();
  async tryClaim(id: string) { if (this.seen.has(id)) return false; this.seen.add(id); return true; }
}

/** Bọc handler để idempotent. Ở bản Postgres nên claim + xử lý chung một transaction. */
export function idempotent(inbox: InboxStore, handler: Handler): Handler {
  return async (ev: StudioEvent) => {
    if (await inbox.tryClaim(ev.id, ev.type)) await handler(ev);
  };
}
