import { describe, expect, it } from "vitest";
import { canDecide, defaultAutonomy, draftBrief, isNewer, pickToStart, slugify } from "../src/domain/project";

describe("project", () => {
  it("slug tiếng Việt", () => expect(slugify("Mèo đi học: tập 1!")).toBe("meo-di-hoc-tap-1"));
  it("brief nháp", () => expect(draftBrief({ title: "X", tags: ["mèo"] }).keyMessage).toBe("X"));
  it("autonomy mặc định", () => expect(defaultAutonomy().brief_lock).toBe("human"));
  it("xếp hàng song song", () => {
    const d = (n: number) => new Date(2026, 0, n);
    const all = [
      { id: "a", status: "producing", createdAt: d(1) },
      { id: "c", status: "queued", createdAt: d(3) },
      { id: "b", status: "queued", createdAt: d(2) },
    ];
    expect(pickToStart(all, 2)).toEqual(["b"]);
    expect(pickToStart(all, 1)).toEqual([]);
  });
  it("chỉ duyệt mốc đang chờ", () => {
    expect(canDecide("awaiting")).toBe(true);
    expect(canDecide("locked")).toBe(false);
  });
  it("version", () => {
    expect(isNewer(3, 2)).toBe(false);
    expect(isNewer(3, 4)).toBe(true);
    expect(isNewer(undefined, 1)).toBe(true);
  });
});
