// Bus sự kiện giữa module. Production: NATS JetStream (stream STUDIO, subject studio.>).
// Test/local: MemoryBus. Module chỉ phát qua outbox, chỉ nhận qua inbox.
import { EVENT_OWNERS, type EventType, type ModuleName, type StudioEvent, natsSubject } from "@studio/contracts";
import { type JetStreamClient, type NatsConnection, AckPolicy, DeliverPolicy, StringCodec, connect } from "nats";

export type Handler = (ev: StudioEvent) => Promise<void>;

export interface EventBus {
  publish(from: ModuleName, ev: StudioEvent): Promise<void>;
  /** Đăng ký durable consumer tên `<consumer>` cho các loại sự kiện. Lỗi handler → nak và giao lại. */
  subscribe(consumer: string, types: EventType[], handler: Handler): Promise<void>;
  close(): Promise<void>;
}

export function assertOwner(from: ModuleName, type: string) {
  const owners = EVENT_OWNERS[type as EventType];
  if (!owners) throw new Error(`Sự kiện lạ: ${type}`);
  if (!owners.includes(from)) throw new Error(`${from} không được phát ${type}`);
}

/** Tìm module phát duy nhất cho subject (dùng khi subscribe). */
const ownersOf = (type: EventType) => EVENT_OWNERS[type];

export class MemoryBus implements EventBus {
  private subs: { types: Set<string>; handler: Handler }[] = [];
  readonly published: StudioEvent[] = [];
  async publish(from: ModuleName, ev: StudioEvent) {
    assertOwner(from, ev.type);
    this.published.push(ev);
    for (const s of this.subs) if (s.types.has(ev.type)) await s.handler(ev);
  }
  async subscribe(_consumer: string, types: EventType[], handler: Handler) {
    this.subs.push({ types: new Set(types), handler });
  }
  async close() {}
}

const sc = StringCodec();

export class NatsBus implements EventBus {
  private constructor(private nc: NatsConnection, private js: JetStreamClient) {}

  static async connect(url: string, stream = "STUDIO") {
    const nc = await connect({ servers: url });
    const jsm = await nc.jetstreamManager();
    try {
      await jsm.streams.info(stream);
    } catch {
      await jsm.streams.add({ name: stream, subjects: ["studio.>"] });
    }
    return new NatsBus(nc, nc.jetstream());
  }

  async publish(from: ModuleName, ev: StudioEvent) {
    assertOwner(from, ev.type);
    // msgID = event id → JetStream khử trùng trong cửa sổ duplicate_window
    await this.js.publish(natsSubject(from, ev.type), sc.encode(JSON.stringify(ev)), { msgID: ev.id });
  }

  async subscribe(consumer: string, types: EventType[], handler: Handler) {
    const jsm = await this.nc.jetstreamManager();
    const filter_subjects = types.flatMap((t) => ownersOf(t).map((m) => natsSubject(m, t)));
    await jsm.consumers.add("STUDIO", { durable_name: consumer, ack_policy: AckPolicy.Explicit, deliver_policy: DeliverPolicy.All, filter_subjects, max_deliver: 10 });
    const c = await this.js.consumers.get("STUDIO", consumer);
    const msgs = await c.consume();
    void (async () => {
      for await (const m of msgs) {
        try {
          await handler(JSON.parse(sc.decode(m.data)));
          m.ack();
        } catch {
          m.nak(5000);
        }
      }
    })();
  }

  async close() {
    await this.nc.drain();
  }
}

export async function makeBus(url: string): Promise<EventBus> {
  return url === "memory" ? new MemoryBus() : NatsBus.connect(url);
}
