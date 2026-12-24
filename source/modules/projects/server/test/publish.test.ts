import { describe, expect, it, vi } from "vitest";

vi.stubEnv("ACCOUNTS_KEY", Buffer.alloc(32, 7).toString("base64"));

describe("publish", () => {
  it("mã hoá token khứ hồi, khác nhau mỗi lần", async () => {
    const { seal, open } = await import("../src/publish/crypto");
    const a = seal("ya29.secret"), b = seal("ya29.secret");
    expect(a).not.toBe(b);
    expect(a).not.toContain("secret");
    expect(open(a)).toBe("ya29.secret");
    expect(() => open(a.slice(0, -4) + "AAAA")).toThrow();
  });
  it("URL OAuth đúng tham số", async () => {
    const { youtube } = await import("../src/publish/youtube");
    const { tiktok } = await import("../src/publish/tiktok");
    const app = { clientId: "cid", clientSecret: "s", redirectUri: "https://virture-studio.vodka.bid/projects/api/oauth/x/callback" };
    const y = new URL(youtube.authUrl(app, "st"));
    expect(y.searchParams.get("access_type")).toBe("offline");
    expect(y.searchParams.get("scope")).toContain("youtube.upload");
    const t = new URL(tiktok.authUrl(app, "st"));
    expect(t.origin).toBe("https://www.tiktok.com");
    expect(t.searchParams.get("client_key")).toBe("cid");
    expect(t.searchParams.get("scope")).toContain("video.publish");
  });
});
