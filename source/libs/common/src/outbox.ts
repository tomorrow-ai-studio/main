// Outbox: ghi sự kiện vào bảng outbox cùng transaction với thay đổi nghiệp vụ, relay đẩy lên bus sau.
import { type EventType, type ModuleName, type StudioEvent, makeEvent, parseEventData, type EventData } from "@studio/contracts";
import type { EventBus } from "./bus";
import type { Logger } from "./log";

export interface OutboxRow { id: string; event: StudioEvent; attempts: number }

export interface OutboxStore {
  /** Lấy tối đa n sự kiện chưa gửi (FOR UPDATE SKIP LOCKED ở bản Postgres) */
  pending(n: number): Promise<OutboxRow[]>;
  markSent(id: string): Promise<void>;
  markFailed(id: string, error: string): Promise<void>;
}

/** Tạo sự kiện đã kiểm tra schema, sẵn sàng insert vào outbox trong transaction. */
export function outboxEvent<T extends EventType>(from: ModuleName, type: T, data: EventData<T>, opts?: { subject?: string; version?: number }) {
  return makeEvent(from, type, parseEventData(type, data), opts);
}

export async function relayOnce(from: ModuleName, store: OutboxStore, bus: EventBus, log?: Logger, batch = 100) {
  const rows = await store.pending(batch);
  for (const r of rows) {
    try {
      await bus.publish(from, r.event);
      await store.markSent(r.id);
    } catch (e) {
      log?.warn({ err: e, id: r.id }, "outbox publish failed");
      await store.markFailed(r.id, String(e));
    }
  }
  return rows.length;
}

export function startRelay(from: ModuleName, store: OutboxStore, bus: EventBus, log?: Logger, intervalMs = 500) {
  let stop = false;
  let errors = 0;
  const loop = async () => {
    while (!stop) {
      let n = 0;
      try {
        n = await relayOnce(from, store, bus, log);
        errors = 0;
      } catch (e) {
        if (errors++ % 20 === 0) log?.error({ err: e }, "relay");
      }
      // lỗi liên tiếp (DB/NATS chưa sẵn) → giãn dần tới 30s
      if (n === 0) await new Promise((r) => setTimeout(r, errors ? Math.min(30_000, intervalMs * 2 ** Math.min(errors, 6)) : intervalMs));
    }
  };
  void loop();
  return () => { stop = true; };
}

export class MemoryOutbox implements OutboxStore {
  rows: (OutboxRow & { sent: boolean })[] = [];
  add(event: StudioEvent) { this.rows.push({ id: event.id, event, attempts: 0, sent: false }); }
  async pending(n: number) { return this.rows.filter((r) => !r.sent).slice(0, n); }
  async markSent(id: string) { const r = this.rows.find((x) => x.id === id); if (r) r.sent = true; }
  async markFailed(id: string) { const r = this.rows.find((x) => x.id === id); if (r) r.attempts++; }
}
