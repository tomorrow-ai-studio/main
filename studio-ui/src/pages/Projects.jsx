import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Empty, Progress, StatusBadge } from "../components.jsx";
import {
  MILESTONES, PHASES, currentPhase, milestone, nextPhaseEstimate, phaseLabel, phaseState, projectCost, projectStatus, reservedCost,
} from "../project.js";
import { useStore } from "../store.jsx";
import { guideForPhase } from "../guides.js";
import { VideoPlayer, sequenceRender, shotsDuration } from "../video.jsx";
import { ActivityTab, AudioTab, BriefTab, CostTab, DesignTab, OverviewTab, ReleaseTab, ScriptTab, ShotsTab } from "./project/Tabs.jsx";

const FILTERS = [
  ["mine", "Chờ tôi"],
  ["running", "Đang chạy"],
  ["approved", "Xong"],
  ["cancelled", "Đã huỷ"],
  ["all", "Tất cả"],
];

const awaitingMilestone = (p) => MILESTONES.find((m) => p.milestones[m.key].state === "awaiting");

export function ProjectsPage() {
  const { projects } = useStore();
  const [filter, setFilter] = useState("all");
  const shown = projects.filter((p) => {
    const s = projectStatus(p);
    if (filter === "all") return true;
    if (filter === "mine") return s === "awaiting";
    if (filter === "running") return s === "running" || s === "draft";
    return s === filter;
  });
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="ds-h2">Dự án</h1>
          <p className="ds-muted">Mỗi dự án đi qua 5 giai đoạn. Đạo diễn tự giao việc, bạn duyệt ở các mốc khoá.</p>
        </div>
      </header>
      <div className="ds-segmented" role="group" aria-label="Lọc dự án">
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {label}
            {k === "mine" && ` (${projects.filter((p) => projectStatus(p) === "awaiting").length})`}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <Empty title={projects.length === 0 ? "Chưa có dự án nào" : "Không có dự án nào ở mục này"}>
          {projects.length === 0 ? "Duyệt một ý tưởng để tạo dự án." : "Chọn mục lọc khác."}
        </Empty>
      ) : (
        <div className="grid-cards">
          {shown.map((p) => {
            const cost = projectCost(p);
            const waiting = awaitingMilestone(p);
            const lockedCount = MILESTONES.filter((m) => p.milestones[m.key].state === "locked").length;
            return (
              <Link key={p.id} to={`/projects/${p.id}`} className="ds-card ds-card--interactive">
                <div className="ds-card__body">
                  <div className="idea-card__top">
                    <span className="ds-mono ds-caption">{p.id}</span>
                    <StatusBadge status={projectStatus(p)} />
                  </div>
                  <p className="ds-card__title">{p.title}</p>
                  <span className="ds-caption">
                    {p.status === "cancelled" ? "Đã huỷ" : `Giai đoạn: ${phaseLabel(currentPhase(p))}`}
                    {waiting && p.status !== "cancelled" && <b className="prj-wait"> · Chờ bạn duyệt {waiting.label}</b>}
                  </span>
                  <Progress value={(lockedCount / MILESTONES.length) * 100} />
                  <div className="ds-card__meta">
                    <span>{lockedCount}/{MILESTONES.length} mốc · {p.format.ratio} · {p.format.durationS} giây</span>
                    <span className="ds-mono">${cost.toFixed(2)} / ${p.budget.capUsd}</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PhaseBar({ p }) {
  const MS_ICON = { locked: "✓", awaiting: "●", open: "○" };
  const MS_TEXT = { locked: "đã khoá", awaiting: "chờ duyệt", open: "chưa tới" };
  const PH_TEXT = { done: "Xong", awaiting: "Chờ duyệt", active: "Đang làm", todo: "Chưa tới" };
  return (
    <ol className="phasebar" aria-label="Giai đoạn sản xuất">
      {PHASES.map((ph) => {
        const st = phaseState(p, ph.key);
        return (
          <li key={ph.key} data-state={st}>
            <div className="phasebar__head">
              <b>{ph.label}</b>
              <span className="ds-caption">{PH_TEXT[st]}</span>
            </div>
            <div className="phasebar__ms">
              {MILESTONES.filter((m) => m.phase === ph.key).map((m) => {
                const s = p.milestones[m.key].state;
                return (
                  <span key={m.key} className="ms-chip" data-state={s} title={`${m.label}: ${MS_TEXT[s]}`}>
                    <span aria-hidden="true">{MS_ICON[s]}</span> {m.label}
                    <span className="sr-only"> ({MS_TEXT[s]})</span>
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

function MilestoneGate({ p, msKey, onApprove, onReturn, onCancel }) {
  const [feedback, setFeedback] = useState("");
  const m = milestone(msKey);
  const st = p.milestones[msKey];
  const est = nextPhaseEstimate(p, msKey);
  const animaticLen = p.shots.reduce((s, x) => s + x.durationS, 0);
  return (
    <section className="ds-gate">
      <div className="ds-gate__head">
        <span>Cần bạn duyệt · mốc khoá {m.label}</span>
        {st.critic != null && <span className="ds-mono">Critic {st.critic}/10</span>}
      </div>
      <div className="ds-gate__body">
        {msKey === "timing_lock" && (
          <>
            <p style={{ margin: 0 }}>
              Animatic: <b className="ds-mono">{animaticLen.toFixed(1)} giây</b> / mục tiêu {p.format.durationS} giây, {p.shots.length} shot ghép theo lời đọc.
              Sau khi khoá, thời lượng từng shot cố định và Đạo diễn bắt đầu giao việc Quay shot.
            </p>
            <div className="gate-video">
              <VideoPlayer duration={shotsDuration(p.shots)} render={sequenceRender(p.shots, { sketch: true })} ratio={p.format.ratio} label="Animatic" compact />
              <p className="ds-caption" style={{ margin: 0 }}>Bấm phát để xem animatic: khung storyboard nét chì ghép theo lời đọc, đúng thời lượng từng shot. Đây là bản xem nhịp, chưa tốn tiền quay.</p>
            </div>
          </>
        )}
        {msKey !== "timing_lock" && (
          <p style={{ margin: 0 }}>
            Các việc của mốc <b>{m.label}</b> đã xong: {m.tasks.length} việc. Xem chi tiết ở tab tương ứng rồi duyệt để Đạo diễn mở giai đoạn tiếp theo.
          </p>
        )}
        {est && (
          <p className="ds-caption" style={{ margin: 0 }}>
            Chi phí dự kiến sau khi khoá: {est.label} ≈ <span className="ds-mono">${est.usd.toFixed(2)}</span>
          </p>
        )}
        <div className="ds-field">
          <label className="ds-label" htmlFor="gate-feedback">Góp ý khi trả lại</label>
          <textarea id="gate-feedback" className="ds-textarea" rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Ví dụ: shot 6 cắt còn 3 giây" />
        </div>
      </div>
      <div className="ds-gate__actions">
        <button className="ds-btn ds-btn--approve" onClick={onApprove}>Duyệt và khoá {m.label.toLowerCase()}</button>
        <button className="ds-btn ds-btn--secondary" onClick={() => { onReturn(feedback.trim()); setFeedback(""); }}>Trả lại kèm góp ý</button>
        <span className="ds-spacer" />
        <button className="ds-btn ds-btn--danger" onClick={onCancel}>Huỷ project</button>
      </div>
    </section>
  );
}

function DirectorPanel({ p }) {
  const { sendMessage, resolveChange } = useStore();
  const [text, setText] = useState("");
  const listRef = useRef(null);
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [p.chat.length, p.changes.length]);
  const send = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    sendMessage(p.id, text.trim());
    setText("");
  };
  const waiting = awaitingMilestone(p);
  return (
    <aside className="director" aria-label="Đạo diễn">
      <div className="director__head">
        <span className="director__avatar" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="7" width="15" height="12" rx="2" /><path d="M17 11l5-3v10l-5-3" /></svg>
        </span>
        <div>
          <b>Đạo diễn</b>
          <div className="ds-caption ds-mono">claude-opus-5-5 · {p.status === "cancelled" ? "đã dừng" : waiting ? "đang chờ bạn" : "đang điều phối"}</div>
        </div>
      </div>
      <div className="director__list" ref={listRef}>
        {p.chat.map((c, i) => (
          <div key={i} className="msg" data-who={c.who}>
            <span className="msg__meta">{c.who === "human" ? "Bạn" : "Đạo diễn"} · {c.t}</span>
            {c.text}
          </div>
        ))}
        {p.changes.map((c) => (
          <div key={c.id} className="change" data-state={c.state}>
            <b>Đề xuất thay đổi</b>
            <span>{c.text}</span>
            <span className="ds-caption ds-mono">
              Ảnh hưởng: {c.affects.join(", ")} · ≈ ${c.estUsd.toFixed(2)}
              {c.reopens.length ? ` · mở lại mốc ${milestone(c.reopens[0]).label}` : " · không mở lại mốc nào"}
            </span>
            {c.state === "proposed" ? (
              <div className="row">
                <button className="ds-btn ds-btn--sm ds-btn--primary" onClick={() => resolveChange(p.id, c.id, true)}>Đồng ý</button>
                <button className="ds-btn ds-btn--sm ds-btn--secondary" onClick={() => resolveChange(p.id, c.id, false)}>Bỏ</button>
              </div>
            ) : (
              <span className="ds-caption">{c.state === "accepted" ? "Đã đồng ý" : "Đã bỏ"}</span>
            )}
          </div>
        ))}
      </div>
      <form className="director__form" onSubmit={send}>
        <label className="ds-label" htmlFor="director-msg">Nhắn Đạo diễn</label>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input id="director-msg" className="ds-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ví dụ: làm thêm bản 16:9" disabled={p.status === "cancelled"} />
          <button className="ds-btn ds-btn--primary" type="submit" disabled={p.status === "cancelled" || !text.trim()}>Gửi</button>
        </div>
      </form>
    </aside>
  );
}

const DETAIL_TABS = [
  ["overview", "Tổng quan"],
  ["brief", "Brief"],
  ["script", "Kịch bản"],
  ["design", "Thiết kế"],
  ["shots", "Shot"],
  ["audio", "Âm thanh"],
  ["release", "Xuất bản"],
  ["activity", "Hoạt động"],
  ["cost", "Chi phí"],
];

export function ProjectDetailPage() {
  const { id } = useParams();
  const { projects, approveMilestone, returnMilestone, cancelProject } = useStore();
  const [tab, setTab] = useState("overview");
  const p = projects.find((x) => x.id === id);
  if (!p)
    return (
      <Empty title="Không tìm thấy dự án">
        <Link to="/projects">Về danh sách dự án</Link>
      </Empty>
    );

  const cancelled = p.status === "cancelled";
  const cost = projectCost(p);
  const reserved = reservedCost(p);
  const waiting = awaitingMilestone(p);
  const TabBody = { overview: OverviewTab, brief: BriefTab, script: ScriptTab, design: DesignTab, shots: ShotsTab, audio: AudioTab, release: ReleaseTab, activity: ActivityTab, cost: CostTab }[tab];

  return (
    <div className="page">
      <Link to="/projects" className="back">← Dự án</Link>
      <header className="page-head">
        <div>
          <span className="ds-mono ds-caption">
            {p.id} · {p.format.ratio} · {p.format.durationS} giây · {p.format.platforms.join(", ")} · {p.format.languages.join(", ")}
          </span>
          <h1 className="ds-h2">{p.title}</h1>
        </div>
        <div className="row" style={{ gap: 16 }}>
          <StatusBadge status={projectStatus(p)}>{waiting && !cancelled ? "Chờ bạn duyệt" : undefined}</StatusBadge>
          <div className="budget">
            <span className="ds-mono ds-caption">${cost.toFixed(2)} đã dùng · ${reserved.toFixed(2)} đã chia · trần ${p.budget.capUsd}</span>
            <div className="budget__bar" role="img" aria-label={`Đã dùng ${Math.round((cost / p.budget.capUsd) * 100)}% ngân sách`}>
              <span style={{ width: `${Math.min(100, (cost / p.budget.capUsd) * 100)}%` }} />
              <span className="budget__reserved" style={{ width: `${Math.min(100, (reserved / p.budget.capUsd) * 100)}%` }} />
            </div>
          </div>
        </div>
      </header>

      <PhaseBar p={p} />

      {cancelled && <Empty title="Project đã huỷ">Các việc đang chạy đã dừng. Lịch sử vẫn được giữ lại.</Empty>}

      <div className="prj-layout">
        <div className="stack">
          {!cancelled && waiting && (
            <MilestoneGate
              key={waiting.key}
              p={p}
              msKey={waiting.key}
              onApprove={() => approveMilestone(p.id, waiting.key)}
              onReturn={(fb) => returnMilestone(p.id, waiting.key, fb)}
              onCancel={() => cancelProject(p.id)}
            />
          )}
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="ds-caption">Giai đoạn hiện tại: {phaseLabel(currentPhase(p))}</span>
            <Link className="how-link" to={`/guide/${guideForPhase(currentPhase(p)).id}`}>Xem video: giai đoạn này hoạt động thế nào</Link>
          </div>
          <div className="ds-tabs" role="tablist">
            {DETAIL_TABS.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>
          <TabBody p={p} />
        </div>
        <DirectorPanel p={p} />
      </div>
    </div>
  );
}

