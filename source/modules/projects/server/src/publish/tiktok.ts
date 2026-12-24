// TikTok Content Posting API v2 (không có SDK Node chính thức → gọi REST).
// Cấu hình: developers.tiktok.com → tạo app, thêm "Login Kit" + "Content Posting API" (bật Direct Post),
// scopes user.info.basic, video.publish, video.upload, video.list; Redirect URI = <PUBLIC_URL>/projects/api/oauth/tiktok/callback.
// App chưa qua audit: chỉ đăng được ở chế độ SELF_ONLY (riêng tư).
import type { Readable } from "node:stream";
import type { AppCreds, Publisher, Tokens } from "./types";

const API = "https://open.tiktokapis.com/v2";
const CHUNK = 10 * 1024 * 1024; // 10MB (TikTok: 5–64MB mỗi chunk, chunk cuối ≤128MB)

async function call<T>(path: string, accessToken: string, body?: unknown, method = "POST"): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method, headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json; charset=UTF-8" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = (await res.json()) as { data: T; error?: { code: string; message: string } };
  if (!res.ok || (j.error && j.error.code !== "ok")) throw new Error(`TikTok ${path}: ${j.error?.code} ${j.error?.message}`);
  return j.data;
}

async function token(app: AppCreds, params: Record<string, string>): Promise<Tokens> {
  const res = await fetch(`${API}/oauth/token/`, {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: app.clientId, client_secret: app.clientSecret, ...params }),
  });
  const j = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string };
  if (!j.access_token) throw new Error(`TikTok token: ${j.error} ${j.error_description}`);
  return { accessToken: j.access_token, refreshToken: j.refresh_token ?? null, expiresAt: new Date(Date.now() + (j.expires_in ?? 86400) * 1000), scopes: (j.scope ?? "").split(",").filter(Boolean) };
}

async function readAll(stream: Readable) {
  const parts: Buffer[] = [];
  for await (const c of stream) parts.push(Buffer.from(c));
  return Buffer.concat(parts);
}

export const tiktok: Publisher = {
  id: "tiktok",
  scopes: ["user.info.basic", "video.publish", "video.upload", "video.list"],

  authUrl(app, state) {
    const q = new URLSearchParams({ client_key: app.clientId, response_type: "code", scope: this.scopes.join(","), redirect_uri: app.redirectUri, state });
    return `https://www.tiktok.com/v2/auth/authorize/?${q}`;
  },
  exchange: (app, code) => token(app, { code, grant_type: "authorization_code", redirect_uri: app.redirectUri }),
  refresh: (app, refreshToken) => token(app, { grant_type: "refresh_token", refresh_token: refreshToken }),

  async profile(accessToken) {
    const d = await call<{ user: { open_id: string; display_name: string } }>("/user/info/?fields=open_id,display_name", accessToken, undefined, "GET");
    return { externalId: d.user.open_id, channelName: d.user.display_name };
  },

  async upload(accessToken, video, meta) {
    // 1. Hỏi quyền riêng tư được phép của tài khoản (bắt buộc trước Direct Post)
    const creator = await call<{ privacy_level_options: string[]; max_video_post_duration_sec: number }>("/post/publish/creator_info/query/", accessToken, {});
    const want = meta.privacy === "public" ? "PUBLIC_TO_EVERYONE" : meta.privacy === "unlisted" ? "MUTUAL_FOLLOW_FRIENDS" : "SELF_ONLY";
    const privacy = creator.privacy_level_options.includes(want) ? want : "SELF_ONLY";
    const caption = [meta.title, meta.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")].join(" ").slice(0, 2200);

    // 2. Khởi tạo upload file theo chunk
    const chunks = Math.max(1, Math.floor(video.size / CHUNK));
    const init = await call<{ publish_id: string; upload_url: string }>("/post/publish/video/init/", accessToken, {
      post_info: { title: caption, privacy_level: privacy, disable_comment: false, disable_duet: false, disable_stitch: false, is_aigc: true },
      source_info: { source: "FILE_UPLOAD", video_size: video.size, chunk_size: chunks === 1 ? video.size : CHUNK, total_chunk_count: chunks },
    });

    // 3. PUT từng chunk (chunk cuối gộp phần dư)
    const buf = await readAll(await video.stream());
    for (let i = 0; i < chunks; i++) {
      const start = i * CHUNK;
      const end = i === chunks - 1 ? buf.length : start + CHUNK;
      const res = await fetch(init.upload_url, {
        method: "PUT",
        headers: { "content-type": "video/mp4", "content-length": String(end - start), "content-range": `bytes ${start}-${end - 1}/${buf.length}` },
        body: buf.subarray(start, end),
      });
      if (!res.ok && res.status !== 206) throw new Error(`TikTok upload chunk ${i}: ${res.status}`);
    }
    return { externalId: init.publish_id, url: null, status: "processing" };
  },

  async status(accessToken, publishId) {
    const d = await call<{ status: string; publicaly_available_post_id?: string[]; fail_reason?: string }>("/post/publish/status/fetch/", accessToken, { publish_id: publishId });
    if (d.status === "FAILED") throw new Error(`TikTok xử lý lỗi: ${d.fail_reason}`);
    const postId = d.publicaly_available_post_id?.[0];
    return { externalId: postId ?? publishId, url: postId ? `https://www.tiktok.com/video/${postId}` : null, status: d.status === "PUBLISH_COMPLETE" ? "published" : "processing" };
  },

  async stats(accessToken, videoId) {
    const d = await call<{ videos: { view_count: number; like_count: number; comment_count: number; share_count: number }[] }>(
      "/video/query/?fields=id,view_count,like_count,comment_count,share_count", accessToken, { filters: { video_ids: [videoId] } });
    const v = d.videos[0];
    return { views: v?.view_count ?? 0, likes: v?.like_count, comments: v?.comment_count, shares: v?.share_count };
  },
};
