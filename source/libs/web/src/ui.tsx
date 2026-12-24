// Thành phần UI dùng chung (chuyển từ studio-ui/src/components.jsx).
import type { ReactNode } from "react";

export type Status = "draft" | "running" | "awaiting" | "approved" | "rendering" | "failed" | "cancelled";

const STATUS_LABEL: Record<Status, string> = {
  draft: "Nháp", running: "Đang chạy", awaiting: "Chờ duyệt", approved: "Đã duyệt", rendering: "Đang render", failed: "Lỗi", cancelled: "Đã huỷ",
};

export function StatusBadge({ status, children }: { status: Status; children?: ReactNode }) {
  return <span className="ds-badge" data-status={status}>{children ?? STATUS_LABEL[status]}</span>;
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="ds-progress" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="ds-empty">
      <span className="ds-h3">{title}</span>
      {children && <span>{children}</span>}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" className="ds-switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} />;
}

export function Metric({ label, value, bad }: { label: string; value: ReactNode; bad?: boolean }) {
  return (
    <div className="ds-card metric">
      <span className="ds-caption">{label}</span>
      <b className="ds-mono" data-bad={bad || undefined}>{value}</b>
    </div>
  );
}

/** Hiện lỗi API ngắn gọn. */
export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return <p className="notice" role="alert">{error instanceof Error ? error.message : String(error)}</p>;
}

export const fmtTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }) : "—";
export const usd = (n: number | null | undefined) => `$${(n ?? 0).toFixed(2)}`;
