import { describe, expect, it } from "vitest";
import { MemoryBus, MemoryInbox, MemoryOutbox, idempotent, outboxEvent, relayOnce } from "../src";

describe("outbox → bus → inbox", () => {
  it("giao đúng một lần dù phát lại", async () => {
    const bus = new MemoryBus();
    const inbox = new MemoryInbox();
    const got: string[] = [];
    await bus.subscribe("projects-ideas", ["IdeaApproved.v1"], idempotent(inbox, async (e) => { got.push(e.id); }));
    const out = new MemoryOutbox();
    const ev = outboxEvent("ideas", "IdeaApproved.v1", { ideaId: "i1", title: "t", platform: "TikTok", tags: [], note: "", score: 70, refs: [] });
    out.add(ev);
    expect(await relayOnce("ideas", out, bus)).toBe(1);
    await bus.publish("ideas", ev); // giao lại
    expect(got).toEqual([ev.id]);
    expect(await relayOnce("ideas", out, bus)).toBe(0);
  });

  it("chặn phát sai chủ", async () => {
    const bus = new MemoryBus();
    const ev = outboxEvent("ideas", "IdeaApproved.v1", { ideaId: "i1", title: "t", platform: "x", tags: [], note: "", score: null, refs: [] });
    await expect(bus.publish("projects", ev)).rejects.toThrow();
  });
});
