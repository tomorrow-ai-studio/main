// Quản lý app OAuth, kết nối tài khoản, token (tự làm mới) cho YouTube và TikTok.
import { randomBytes, randomUUID } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import { config } from "../config";
import { db } from "../deps";
import { accounts, oauthStates, platformApps } from "../db/schema";
import { open, seal } from "./crypto";
import { tiktok } from "./tiktok";
import type { AppCreds, PlatformId, Publisher } from "./types";
import { youtube } from "./youtube";

export const PUBLISHERS: Record<PlatformId, Publisher> = { youtube, tiktok };
export const PLATFORMS = Object.keys(PUBLISHERS) as PlatformId[];

export const redirectUri = (p: PlatformId) => `${config.PUBLIC_URL.replace(/\/$/, "")}/projects/api/oauth/${p}/callback`;

export async function appCreds(p: PlatformId): Promise<AppCreds> {
  const [a] = await db.select().from(platformApps).where(eq(platformApps.platform, p));
  if (!a || !a.enabled || !a.clientSecretEnc) throw new Error(`chưa cấu hình app ${p} (Cài đặt → Tài khoản đăng bài)`);
  return { clientId: a.clientId, clientSecret: open(a.clientSecretEnc), redirectUri: redirectUri(p) };
}

export async function listPlatforms() {
  const rows = await db.select().from(platformApps);
  return PLATFORMS.map((p) => {
    const r = rows.find((x) => x.platform === p);
    return { platform: p, clientId: r?.clientId ?? "", hasSecret: !!r?.clientSecretEnc, redirectUri: redirectUri(p), enabled: r?.enabled ?? false, scopes: PUBLISHERS[p].scopes };
  });
}

export async function savePlatform(p: PlatformId, v: { clientId: string; clientSecret?: string; enabled: boolean }) {
  const set = { clientId: v.clientId, enabled: v.enabled, updatedAt: new Date(), ...(v.clientSecret ? { clientSecretEnc: seal(v.clientSecret) } : {}) };
  await db.insert(platformApps).values({ platform: p, ...set }).onConflictDoUpdate({ target: platformApps.platform, set });
}

export async function startConnect(p: PlatformId, byUser: string) {
  const app = await appCreds(p);
  const state = randomBytes(24).toString("base64url");
  await db.delete(oauthStates).where(lt(oauthStates.createdAt, new Date(Date.now() - 3_600_000)));
  await db.insert(oauthStates).values({ state, platform: p, byUser });
  return PUBLISHERS[p].authUrl(app, state);
}

export async function finishConnect(p: PlatformId, code: string, state: string) {
  const [s] = await db.delete(oauthStates).where(and(eq(oauthStates.state, state), eq(oauthStates.platform, p))).returning();
  if (!s || Date.now() - s.createdAt.getTime() > 3_600_000) throw new Error("state OAuth không hợp lệ hoặc đã hết hạn");
  const app = await appCreds(p);
  const pub = PUBLISHERS[p];
  const tk = await pub.exchange(app, code);
  const prof = await pub.profile(tk.accessToken);
  const values = {
    channelName: prof.channelName, accessTokenEnc: seal(tk.accessToken), refreshTokenEnc: tk.refreshToken ? seal(tk.refreshToken) : null,
    expiresAt: tk.expiresAt, scopes: tk.scopes, connectedBy: s.byUser, connectedAt: new Date(),
  };
  await db.insert(accounts).values({ id: `acc_${randomUUID().slice(0, 8)}`, platform: p, externalId: prof.externalId, ...values })
    .onConflictDoUpdate({ target: [accounts.platform, accounts.externalId], set: values });
  return prof;
}

/** Access token còn hạn (làm mới khi còn < 5 phút). */
export async function accessToken(accountId: string) {
  const [a] = await db.select().from(accounts).where(eq(accounts.id, accountId));
  if (!a?.accessTokenEnc) throw new Error("tài khoản chưa kết nối");
  if (!a.expiresAt || a.expiresAt.getTime() - Date.now() > 300_000) return { account: a, token: open(a.accessTokenEnc) };
  if (!a.refreshTokenEnc) throw new Error("token hết hạn, cần kết nối lại tài khoản");
  const tk = await PUBLISHERS[a.platform].refresh(await appCreds(a.platform), open(a.refreshTokenEnc));
  await db.update(accounts).set({
    accessTokenEnc: seal(tk.accessToken), refreshTokenEnc: tk.refreshToken ? seal(tk.refreshToken) : a.refreshTokenEnc, expiresAt: tk.expiresAt,
  }).where(eq(accounts.id, a.id));
  return { account: a, token: tk.accessToken };
}
