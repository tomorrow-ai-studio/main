import { describe, expect, it } from "vitest";
import { EVENT_OWNERS, EVENT_SCHEMAS, MILESTONES, TASK_KINDS, makeEvent, natsSubject, parseEventData } from "../src";

describe("contracts", () => {
  it("mọi sự kiện có chủ phát", () => {
    expect(Object.keys(EVENT_OWNERS).sort()).toEqual(Object.keys(EVENT_SCHEMAS).sort());
  });

  it("mốc khoá chỉ tham chiếu loại task có thật", () => {
    for (const m of MILESTONES) for (const t of m.tasks) expect(TASK_KINDS).toContain(t);
  });

  it("subject NATS bỏ phiên bản", () => {
    expect(natsSubject("ideas", "IdeaApproved.v1")).toBe("studio.ideas.IdeaApproved");
  });

  it("kiểm tra payload", () => {
    const ok = parseEventData("IdeaApproved.v1", { ideaId: "i1", title: "Mèo", platform: "TikTok", tags: [], score: 80, refs: [] });
    expect(ok.note).toBe("");
    expect(() => parseEventData("ProjectLinked.v1", { ideaId: "i1" })).toThrow();
    expect(makeEvent("ideas", "IdeaApproved.v1", ok).source).toBe("studio/ideas");
  });
});
