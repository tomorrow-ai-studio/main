// Phong bì CloudEvents 1.0 cho mọi sự kiện giữa module.
import { randomUUID } from "node:crypto";

export type ModuleName = "ideas" | "projects" | "ai";

export interface StudioEvent<T = unknown> {
  specversion: "1.0";
  id: string;
  /** Module phát, ví dụ "studio/ideas" */
  source: string;
  /** Tên sự kiện kèm phiên bản, ví dụ "IdeaApproved.v1" */
  type: string;
  time: string;
  /** Khoá thực thể chính (idea_id, project_id, job_id…) để sắp thứ tự và tra cứu */
  subject?: string;
  /** Tăng dần theo subject; bên nhận bỏ qua sự kiện có version nhỏ hơn bản đã áp dụng */
  version?: number;
  traceparent?: string;
  data: T;
}

/** Subject NATS: studio.<module>.<Tên sự kiện không có phiên bản> */
export const natsSubject = (from: ModuleName, type: string) => `studio.${from}.${type.split(".v")[0]}`;

export function makeEvent<T>(from: ModuleName, type: string, data: T, opts: { subject?: string; version?: number; id?: string } = {}): StudioEvent<T> {
  return {
    specversion: "1.0",
    id: opts.id ?? randomUUID(),
    source: `studio/${from}`,
    type,
    time: new Date().toISOString(),
    subject: opts.subject,
    version: opts.version,
    data,
  };
}
