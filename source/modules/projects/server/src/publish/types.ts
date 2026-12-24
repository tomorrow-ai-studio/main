import type { Readable } from "node:stream";

export type PlatformId = "youtube" | "tiktok";

export interface AppCreds { clientId: string; clientSecret: string; redirectUri: string }
export interface Tokens { accessToken: string; refreshToken: string | null; expiresAt: Date | null; scopes: string[] }
export interface Profile { externalId: string; channelName: string }

export interface UploadMeta {
  title: string; description: string; hashtags: string[];
  privacy: "public" | "unlisted" | "private";
  /** YouTube: lên lịch công khai (video private tới thời điểm này) */
  publishAt?: Date;
}
export interface UploadResult { externalId: string; url: string | null; status: "published" | "processing" }
export interface Stats { views: number; likes?: number; comments?: number; shares?: number; watchTimeS?: number }

export interface Publisher {
  id: PlatformId;
  scopes: string[];
  authUrl(app: AppCreds, state: string): string;
  exchange(app: AppCreds, code: string): Promise<Tokens>;
  refresh(app: AppCreds, refreshToken: string): Promise<Tokens>;
  profile(accessToken: string): Promise<Profile>;
  upload(accessToken: string, video: { stream: () => Promise<Readable>; size: number }, meta: UploadMeta): Promise<UploadResult>;
  /** Trạng thái sau khi upload (TikTok xử lý bất đồng bộ) */
  status?(accessToken: string, externalId: string): Promise<UploadResult>;
  stats(accessToken: string, externalId: string): Promise<Stats>;
}
