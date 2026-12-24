// YouTube Data API v3 qua SDK chính thức googleapis.
// Cấu hình: Google Cloud Console → bật "YouTube Data API v3" → OAuth client loại "Web application",
// Authorized redirect URI = <PUBLIC_URL>/projects/api/oauth/youtube/callback. App chưa verify: video bị khoá private.
import { google } from "googleapis";
import type { AppCreds, Publisher, Tokens } from "./types";

const oauth = (app: AppCreds) => new google.auth.OAuth2(app.clientId, app.clientSecret, app.redirectUri);

const toTokens = (t: { access_token?: string | null; refresh_token?: string | null; expiry_date?: number | null; scope?: string | null }, prevRefresh?: string): Tokens => ({
  accessToken: t.access_token ?? "",
  refreshToken: t.refresh_token ?? prevRefresh ?? null,
  expiresAt: t.expiry_date ? new Date(t.expiry_date) : null,
  scopes: (t.scope ?? "").split(" ").filter(Boolean),
});

const authed = (accessToken: string) => {
  const c = new google.auth.OAuth2();
  c.setCredentials({ access_token: accessToken });
  return google.youtube({ version: "v3", auth: c });
};

export const youtube: Publisher = {
  id: "youtube",
  scopes: ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.readonly"],

  authUrl(app, state) {
    // access_type=offline + prompt=consent để luôn nhận refresh_token
    return oauth(app).generateAuthUrl({ access_type: "offline", prompt: "consent", scope: this.scopes, state, include_granted_scopes: true });
  },
  async exchange(app, code) {
    const { tokens } = await oauth(app).getToken(code);
    return toTokens(tokens);
  },
  async refresh(app, refreshToken) {
    const c = oauth(app);
    c.setCredentials({ refresh_token: refreshToken });
    const { credentials } = await c.refreshAccessToken();
    return toTokens(credentials, refreshToken);
  },
  async profile(accessToken) {
    const r = await authed(accessToken).channels.list({ part: ["snippet"], mine: true });
    const ch = r.data.items?.[0];
    if (!ch?.id) throw new Error("tài khoản Google này chưa có kênh YouTube");
    return { externalId: ch.id, channelName: ch.snippet?.title ?? ch.id };
  },
  async upload(accessToken, video, meta) {
    const tags = meta.hashtags.map((h) => h.replace(/^#/, ""));
    const description = [meta.description, meta.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")].filter(Boolean).join("\n\n");
    const r = await authed(accessToken).videos.insert({
      part: ["snippet", "status"],
      notifySubscribers: true,
      requestBody: {
        snippet: { title: meta.title.slice(0, 100), description: description.slice(0, 5000), tags, categoryId: "22" },
        status: {
          privacyStatus: meta.publishAt ? "private" : meta.privacy,
          publishAt: meta.publishAt?.toISOString(),
          selfDeclaredMadeForKids: false,
          containsSyntheticMedia: true, // nội dung do AI tạo: khai báo theo chính sách YouTube
        },
      },
      media: { mimeType: "video/mp4", body: await video.stream() }, // SDK tự dùng resumable upload
    });
    const id = r.data.id!;
    return { externalId: id, url: `https://youtu.be/${id}`, status: "published" };
  },
  async stats(accessToken, externalId) {
    const r = await authed(accessToken).videos.list({ part: ["statistics"], id: [externalId] });
    const s = r.data.items?.[0]?.statistics;
    return { views: Number(s?.viewCount ?? 0), likes: Number(s?.likeCount ?? 0), comments: Number(s?.commentCount ?? 0) };
    // Watch time/retention cần YouTube Analytics API (scope yt-analytics.readonly): TODO khi bật scope.
  },
};
