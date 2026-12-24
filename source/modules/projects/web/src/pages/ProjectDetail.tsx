import { Empty, ErrorNote, StatusBadge, api, fmtTime, subscribe, useAction, useApi, usd } from "@studio/web";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { MILESTONES, PHASES, PROJECT_STATUS, taskLabel, type MilestoneKey, type Phase } from "../vocab";
import type { Detail, Milestone } from "../types";
import { ActivityTab, AudioTab, BriefTab, CostTab, DesignTab, OverviewTab, ReleaseTab, ScriptTab, ShotsTab } from "./Tabs";

const SSE_KINDS = ["PlanUpdated", "TaskUpdated", "ArtifactPublished", "MilestoneReady", "MilestoneAutoLocked", "DirectorMessagePosted",
  "ChangeRequestProposed", "CostRecorded", "ProductionCompleted", "milestone", "message"];

const DETAIL_TABS = [
  ["overview", "Tổng quan"], ["brief", "Brief"], ["script", "Kịch bản"], ["design", "Thiết kế"], ["shots", "Shot"],
  ["audio", "Âm thanh"], ["release", "Xuất bản"], ["activity", "Hoạt động"], ["cost", "Chi phí"],
] as const;
type TabKey = (typeof DETAIL_TABS)[number][0];
const TABS = { overview: OverviewTab, brief: BriefTab, script: ScriptTab, design: DesignTab, shots: ShotsTab, audio: AudioTab, release: ReleaseTab, activity: ActivityTab, cost: CostTab };

export interface TabProps { d: Detail; reload: () => Promise<void> }

const msState = (d: Detail, k: MilestoneKey) => d.milestones.find((m) => m.key === k)?.state ?? "open";

function phaseState(d: Detail, ph: Phase) {
  const ms = MILESTONES.filter((m) => m.phase === ph).map((m) => msState(d, m.key));
  if (ms.length && ms.every((s) => s === "locked")) return "done";
  if (ms.some((s) => s === "awaiting")) return "awaiting";
  const kinds = MILESTONES.filter((m) => m.phase === ph).flatMap((m) => m.tasks as readonly string[]);
  if (d.tasks.some((t) => kinds.includes(t.kind) && t.state !== "todo")) return "active";
  return "todo";
}

export function ProjectDetailPage() {
  const { id } = useParams();
  const detail = useApi<Detail>(`/projects/api/projects/${id}`);
  const [tab, setTab] = useState<TabKey>("overview");
  const act = useAction();
  const { reload } = detail;

  useEffect(() => {
    if (!id) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    // gộp nhiều sự kiện liên tiếp thành một lần tải lại
    return subscribe(`/projects/api/projects/${id}/stream`, () => { clearTimeout(t); t = setTimeout(() => void reload(), 300); }, SSE_KINDS);
  }, [id, reload]);

  const d = detail.data;
  if (!d) return detail.error ? <Empty title="Không tìm thấy dự án"><Link to="/">Về danh sách dự án</Link></Empty> : <Empty title="Đang tải…" />;

  const p = d.project;
  const cancelled = p.status === "cancelled";
  const waiting = d.milestones.find((m) => m.state === "awaiting");
  const st = PROJECT_STATUS[p.status] ?? { label: p.status, badge: "draft" as const };
  const pct = Math.min(100, (d.spentUsd / p.budgetCap) * 100);
  const Body = TABS[tab];

  const decide = (key: MilestoneKey, action: "approve" | "return", feedback = "") => act.run(async () => {
    await api(`/projects/api/projects/${p.id}/milestones/${key}/${action}`, { method: "POST", json: action === "return" ? { feedback } : {} });
    await reload();
  });
  const cancel = () => {
    if (!confirm("Huỷ project? Các việc đang chạy sẽ dừng.")) return;
    void act.run(async () => { await api(`/projects/api/projects/${p.id}/commands`, { method: "POST", json: { command: "cancel" } }); await reload(); });
  };

  return (
    <div className="page">
      <Link to="/" className="back">← Dự án</Link>
      <header className="page-head">
        <div>
          <span className="ds-mono ds-caption">{p.id} · {p.format.ratio} · {p.format.durationS} giây · {p.format.platforms.join(", ")} · {p.format.languages.join(", ")}</span>
          <h1 className="ds-h2">{p.title}</h1>
          {p.ideaId && <a className="ds-caption" href={`/ideas/${p.ideaId}`}>Từ ý tưởng {p.ideaId}</a>}
        </div>
        <div className="row" style={{ gap: 16 }}>
          <StatusBadge status={waiting && !cancelled ? "awaiting" : st.badge}>{waiting && !cancelled ? "Chờ bạn duyệt" : st.label}</StatusBadge>
          <div className="budget">
            <span className="ds-mono ds-caption">{usd(d.spentUsd)} đã dùng · trần ${p.budgetCap}</span>
            <div className="budget__bar" role="img" aria-label={`Đã dùng ${Math.round(pct)}% ngân sách`}>
              <span style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      </header>
      <ErrorNote error={act.error} />

      <PhaseBar d={d} />

      {cancelled && <Empty title="Project đã huỷ">Các việc đang chạy đã dừng. Lịch sử vẫn được giữ lại.</Empty>}
      {p.status === "queued" && <p className="notice">Dự án đang xếp hàng: Đạo diễn bắt đầu khi có chỗ trống (số dự án chạy song song có giới hạn). Bạn vẫn sửa được Brief.</p>}

      <div className="prj-layout">
        <div className="stack">
          {!cancelled && waiting && (
            <MilestoneGate key={waiting.key} d={d} m={waiting} busy={act.busy}
              onApprove={() => decide(waiting.key, "approve")}
              onReturn={(fb) => decide(waiting.key, "return", fb)}
              onCancel={cancel} />
          )}
          <div className="ds-tabs" role="tablist">
            {DETAIL_TABS.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>
          <Body d={d} reload={reload} />
          {!cancelled && p.status !== "done" && !waiting && (
            <div className="row"><span className="ds-spacer" /><button className="ds-btn ds-btn--danger ds-btn--sm" onClick={cancel}>Huỷ project</button></div>
          )}
        </div>
        <DirectorPanel d={d} reload={reload} />
      </div>
    </div>
  );
}

function PhaseBar({ d }: { d: Detail }) {
  const MS_ICON = { locked: "✓", awaiting: "●", open: "○" } as const;
  const MS_TEXT = { locked: "đã khoá", awaiting: "chờ duyệt", open: "chưa tới" } as const;
  const PH_TEXT = { done: "Xong", awaiting: "Chờ duyệt", active: "Đang làm", todo: "Chưa tới" } as const;
  return (
    <ol className="phasebar" aria-label="Giai đoạn sản xuất">
      {PHASES.map((ph) => {
        const s = phaseState(d, ph.key);
        return (
          <li key={ph.key} data-state={s}>
            <div className="phasebar__head"><b>{ph.label}</b><span className="ds-caption">{PH_TEXT[s]}</span></div>
            <div className="phasebar__ms">
              {MILESTONES.filter((m) => m.phase === ph.key).map((m) => {
                const ms = msState(d, m.key);
                return (
                  <span key={m.key} className="ms-chip" data-state={ms} title={`${m.label}: ${MS_TEXT[ms]}`}>
                    <span aria-hidden="true">{MS_ICON[ms]}</span> {m.label}<span className="sr-only"> ({MS_TEXT[ms]})</span>
                  </span>
                );
              })}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function MilestoneGate({ d, m, busy, onApprove, onReturn, onCancel }: { d: Detail; m: Milestone; busy: boolean; onApprove: () => void; onReturn: (fb: string) => void; onCancel: () => void }) {
  const [feedback, setFeedback] = useState("");
  const def = MILESTONES.find((x) => x.key === m.key)!;
  const animatic = d.artifacts.filter((a) => a.taskKind === "animatic" && a.mediaPath).sort((a, b) => b.version - a.version)[0];
  const total = d.shots.reduce((s, x) => s + (x.durationS ?? 0), 0);
  return (
    <section className="ds-gate">
      <div className="ds-gate__head">
        <span>Cần bạn duyệt · mốc khoá {def.label}</span>
        {m.criticScore != null && <span className="ds-mono">Critic {m.criticScore}/10</span>}
      </div>
      <div className="ds-gate__body">
        {m.key === "timing_lock" && (
          <>
            <p style={{ margin: 0 }}>
              Animatic: <b className="ds-mono">{total.toFixed(1)} giây</b> / mục tiêu {d.project.format.durationS} giây, {d.shots.length} shot ghép theo lời đọc.
              Sau khi khoá, thời lượng từng shot cố định và Đạo diễn bắt đầu giao việc Quay shot.
            </p>
            {animatic && <video controls src={animatic.mediaPath!} style={{ width: "100%", maxHeight: 420, background: "var(--ds-viewer)" }} aria-label="Animatic" />}
          </>
        )}
        {m.key !== "timing_lock" && (
          <p style={{ margin: 0 }}>
            Các việc của mốc <b>{def.label}</b> đã xong: {def.tasks.map(taskLabel).join(", ")}. Xem chi tiết ở tab tương ứng rồi duyệt để Đạo diễn mở giai đoạn tiếp theo.
          </p>
        )}
        {m.estimateNextUsd != null && <p className="ds-caption" style={{ margin: 0 }}>Chi phí dự kiến sau khi khoá ≈ <span className="ds-mono">{usd(m.estimateNextUsd)}</span></p>}
        <div className="ds-field">
          <label className="ds-label" htmlFor="gate-feedback">Góp ý khi trả lại</label>
          <textarea id="gate-feedback" className="ds-textarea" rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Ví dụ: shot 6 cắt còn 3 giây" />
        </div>
      </div>
      <div className="ds-gate__actions">
        <button className="ds-btn ds-btn--approve" disabled={busy} onClick={onApprove}>Duyệt và khoá {def.label.toLowerCase()}</button>
        <button className="ds-btn ds-btn--secondary" disabled={busy || !feedback.trim()} title={feedback.trim() ? undefined : "Nhập góp ý trước"} onClick={() => { onReturn(feedback.trim()); setFeedback(""); }}>Trả lại kèm góp ý</button>
        <span className="ds-spacer" />
        <button className="ds-btn ds-btn--danger" onClick={onCancel}>Huỷ project</button>
      </div>
    </section>
  );
}

function DirectorPanel({ d, reload }: TabProps) {
  const [text, setText] = useState("");
  const act = useAction();
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [d.messages.length, d.changes.length]);
  const p = d.project;
  const closed = p.status === "cancelled" || p.status === "done";
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    void act.run(async () => {
      await api(`/projects/api/projects/${p.id}/messages`, { method: "POST", json: { text: text.trim() } });
      setText("");
      await reload();
    });
  };
  const decideChange = (cid: string, accept: boolean) => act.run(async () => {
    await api(`/projects/api/projects/${p.id}/changes/${cid}/decide`, { method: "POST", json: { accept } });
    await reload();
  });
  const waiting = d.milestones.some((m) => m.state === "awaiting");
  return (
    <aside className="director" aria-label="Đạo diễn">
      <div className="director__head">
        <span className="director__avatar" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="7" width="15" height="12" rx="2" /><path d="M17 11l5-3v10l-5-3" /></svg>
        </span>
        <div>
          <b>Đạo diễn</b>
          <div className="ds-caption">{p.status === "cancelled" ? "đã dừng" : p.status === "queued" ? "chưa bắt đầu" : waiting ? "đang chờ bạn" : "đang điều phối"}</div>
        </div>
      </div>
      <div className="director__list" ref={listRef}>
        {d.messages.length === 0 && <p className="ds-caption">Chưa có tin nhắn. Nhắn Đạo diễn khi muốn đổi gì đó: Đạo diễn sẽ trả lời và đề xuất thay đổi nếu cần.</p>}
        {d.messages.map((c) => (
          <div key={c.id} className="msg" data-who={c.author}>
            <span className="msg__meta">{c.author === "human" ? (c.byUser ?? "Bạn") : "Đạo diễn"} · {fmtTime(c.at)}</span>
            {c.text}
          </div>
        ))}
        {d.changes.map((c) => {
          const state = c.decision === "accept" ? "accepted" : c.decision === "reject" ? "rejected" : "proposed";
          return (
            <div key={c.id} className="change" data-state={state}>
              <b>Đề xuất thay đổi</b>
              <span>{c.text}</span>
              <span className="ds-caption ds-mono">
                Ảnh hưởng: {c.affects.map(taskLabel).join(", ")} · ≈ {usd(c.estUsd)}
                {c.reopens.length ? ` · mở lại mốc ${c.reopens.map((k) => MILESTONES.find((m) => m.key === k)?.label ?? k).join(", ")}` : " · không mở lại mốc nào"}
              </span>
              {state === "proposed" ? (
                <div className="row">
                  <button className="ds-btn ds-btn--sm ds-btn--primary" disabled={act.busy} onClick={() => decideChange(c.id, true)}>Đồng ý</button>
                  <button className="ds-btn ds-btn--sm ds-btn--secondary" disabled={act.busy} onClick={() => decideChange(c.id, false)}>Bỏ</button>
                </div>
              ) : (
                <span className="ds-caption">{state === "accepted" ? "Đã đồng ý" : "Đã bỏ"}</span>
              )}
            </div>
          );
        })}
      </div>
      <ErrorNote error={act.error} />
      <form className="director__form" onSubmit={send}>
        <label className="ds-label" htmlFor="director-msg">Nhắn Đạo diễn</label>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input id="director-msg" className="ds-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ví dụ: làm thêm bản 16:9" disabled={closed} />
          <button className="ds-btn ds-btn--primary" type="submit" disabled={closed || act.busy || !text.trim()}>Gửi</button>
        </div>
      </form>
    </aside>
  );
}
