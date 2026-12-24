import { useState } from "react";
import { Empty, ModelPicker, StatusBadge } from "../../components.jsx";
import { stepCap } from "../../data.js";
import {
  AGENTS, AUTONOMY_LABEL, CODE_ONLY, MILESTONES, PHASES, TASK_ENGINES, TASK_STATE, milestoneOfTask, phaseLabel, projectCost, taskKind,
} from "../../project.js";
import { useStore } from "../../store.jsx";
import { EngineSwitch, ToolSelect } from "../Settings.jsx";
import { ShotFrame, VideoPlayer, sequenceRender, shotsDuration } from "../../video.jsx";

const fmtS = (n) => `${n.toFixed(1).replace(".", ",")}s`;
const taskDone = (p, kind) => p.tasks.find((t) => t.kind === kind)?.state === "done";

export function ShotTile({ shot, vertical = true, onSelectTake, onRedo }) {
  const [fb, setFb] = useState("");
  const take = shot.selected != null ? shot.takes[shot.selected] : null;
  return (
    <article className="ds-shot">
      <div className="ds-shot__head">
        <span className="ds-shot__no">SHOT {shot.no}</span>
        {take?.score != null && <span className="ds-caption ds-mono">Critic {take.score}/10</span>}
      </div>
      {take ? (
        <VideoPlayer
          duration={shot.durationS}
          ratio={vertical ? "9:16" : "16:9"}
          label={`Shot ${shot.no}, take ${shot.selected + 1}`}
          render={(t, w, h) => <ShotFrame shot={shot} t={t} w={w} h={h} p={t / shot.durationS} take={shot.selected} />}
          compact
        />
      ) : (
        <div className="ds-frame" data-aspect={vertical ? "vertical" : undefined} style={{ background: shot.bg }}>
          <span className="ds-frame__tc">{fmtS(shot.durationS)}</span>
        </div>
      )}
      <p className="ds-shot__desc">{shot.desc}</p>
      {shot.state === "generating" && <StatusBadge status="running">Đang làm lại</StatusBadge>}
      {shot.state === "todo" && <span className="ds-caption">Chưa quay</span>}
      {onSelectTake && shot.takes.length > 0 && (
        <div className="ds-takes" role="group" aria-label={`Chọn take shot ${shot.no}`}>
          {shot.takes.map((t, i) => (
            <button key={t.id} aria-pressed={shot.selected === i} onClick={() => onSelectTake(i)}>T{i + 1}</button>
          ))}
        </div>
      )}
      {onRedo && shot.state === "approved" && (
        <form className="shot-redo" onSubmit={(e) => { e.preventDefault(); onRedo(fb.trim()); setFb(""); }}>
          <label className="sr-only" htmlFor={`redo-${shot.no}`}>Góp ý làm lại shot {shot.no}</label>
          <input id={`redo-${shot.no}`} className="ds-input" value={fb} onChange={(e) => setFb(e.target.value)} placeholder="Góp ý làm lại" />
          <button className="ds-btn ds-btn--sm ds-btn--secondary" type="submit">Làm lại</button>
        </form>
      )}
    </article>
  );
}

// ---------------- Tổng quan: bảng việc theo giai đoạn ----------------
export function OverviewTab({ p }) {
  const { tools, setTaskEngine, setTaskModel, setTaskTool } = useStore();
  const firstOpen = p.tasks.find((t) => t.state !== "done") ?? p.tasks[0];
  const [sel, setSel] = useState(firstOpen.kind);
  const task = p.tasks.find((t) => t.kind === sel);
  const k = taskKind(sel);
  const editable = task.state === "todo" && p.status !== "cancelled";
  const engines = TASK_ENGINES[sel];
  return (
    <div className="overview">
      <div className="stack">
        {PHASES.map((ph) => (
          <section key={ph.key} className="stack" style={{ gap: 8 }}>
            <h3 className="ds-h3">{ph.label}</h3>
            <div className="ds-table-wrap">
              <table className="ds-table">
                <thead>
                  <tr><th>Việc</th><th>Agent</th><th>Cách làm · model</th><th>Trạng thái</th><th className="num">Lần thử</th><th className="num">Chi phí</th></tr>
                </thead>
                <tbody>
                  {p.tasks.filter((t) => taskKind(t.kind).phase === ph.key).map((t) => {
                    const tk = taskKind(t.kind);
                    return (
                      <tr key={t.kind} className="task-row" aria-selected={sel === t.kind}>
                        <td><button className="link-btn" onClick={() => setSel(t.kind)}>{tk.label}</button></td>
                        <td><span className="ds-step" data-step={tk.stepKey}>{AGENTS[tk.agent]}</span></td>
                        <td className="ds-mono ds-caption">{t.engine === "code" ? "code · " : ""}{t.model ?? "—"}</td>
                        <td>
                          <StatusBadge status={TASK_STATE[t.state].badge}>{TASK_STATE[t.state].label}</StatusBadge>
                        </td>
                        <td className="num">{t.attempts}</td>
                        <td className="num">${t.cost.toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
      <aside className="stack task-config" aria-label={`Cấu hình ${k.label}`}>
        <h3 className="ds-h3">{k.label}</h3>
        <span className="ds-caption">
          {AGENTS[k.agent]} · {phaseLabel(k.phase)}
          {milestoneOfTask(sel) && ` · mốc ${milestoneOfTask(sel).label} (${AUTONOMY_LABEL[p.autonomy?.[milestoneOfTask(sel).key] ?? milestoneOfTask(sel).autonomy]})`}
        </span>
        {!editable && <p className="ds-caption" style={{ margin: 0 }}>Việc đã bắt đầu nên không đổi cách làm hay model được nữa. Muốn đổi, nhắn Đạo diễn để tạo đề xuất thay đổi.</p>}
        {engines && (
          <div className="ds-field">
            <span className="ds-label">Cách làm</span>
            {editable ? <EngineSwitch stepKey={k.stepKey} value={task.engine} onChange={(e) => setTaskEngine(p.id, sel, e)} label={`Cách làm của ${k.label}`} /> : <span>{task.engine === "code" ? "Code (Remotion)" : "Model AI"}</span>}
          </div>
        )}
        {task.engine === "code" && (CODE_ONLY.includes(sel) || engines) && (
          <div className="ds-field">
            <label className="ds-label" htmlFor="task-tool">Render ở</label>
            <ToolSelect id="task-tool" value={task.tool ?? "remotion-k8s"} tools={tools} onChange={(t) => editable && setTaskTool(p.id, sel, t)} />
          </div>
        )}
        <span className="ds-label">{task.engine === "code" ? "Model viết code" : "Model"}</span>
        {editable ? (
          <ModelPicker cap={stepCap(k.stepKey, task.engine)} value={task.model} onChange={(m) => setTaskModel(p.id, sel, m)} />
        ) : (
          <span className="ds-mono ds-caption">{task.model ?? "—"}</span>
        )}
        <span className="ds-caption">Ngân sách việc: ${task.budget.toFixed(2)} · đã dùng ${task.cost.toFixed(2)}</span>
      </aside>
    </div>
  );
}

// ---------------- Brief ----------------
const BRIEF_FIELDS = [
  ["audience", "Khán giả"],
  ["goal", "Mục tiêu"],
  ["keyMessage", "Thông điệp chính"],
  ["hook", "Hook 3 giây đầu"],
  ["cta", "Lời kêu gọi (CTA)"],
  ["tone", "Tông giọng"],
  ["mustAvoid", "Cần tránh"],
];
export function BriefTab({ p }) {
  const { setBrief } = useStore();
  const locked = p.milestones.brief_lock.state === "locked";
  return (
    <div className="stack">
      <p className="ds-caption" style={{ margin: 0 }}>
        {locked ? "Brief đã khoá. Muốn sửa, nhắn Đạo diễn để tạo đề xuất thay đổi." : "Brief là đầu vào cho mọi agent và là tiêu chí chấm của Critic."}
      </p>
      <div className="brief-grid">
        {BRIEF_FIELDS.map(([key, label]) => (
          <div key={key} className="ds-field">
            <label className="ds-label" htmlFor={`brief-${key}`}>{label}</label>
            <input id={`brief-${key}`} className="ds-input" value={p.brief[key] ?? ""} readOnly={locked} onChange={(e) => setBrief(p.id, { ...p.brief, [key]: e.target.value })} />
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------- Kịch bản ----------------
export function ScriptTab({ p }) {
  const t = p.tasks.find((x) => x.kind === "script");
  if (!taskDone(p, "script")) return <Empty title="Chưa có kịch bản">Biên kịch bắt đầu sau khi Brief được khoá.</Empty>;
  const lines = [
    ["0–3s", "HOOK", p.brief.hook || "Câu mở đầu gây tò mò"],
    ["3–15s", "THÂN", "Giới thiệu nhân vật và tình huống"],
    [`15–${p.format.durationS - 5}s`, "THÂN", "Diễn biến chính, cao trào"],
    [`${p.format.durationS - 5}–${p.format.durationS}s`, "KẾT", p.brief.cta || "Lời kêu gọi"],
  ];
  return (
    <div className="stack">
      <span className="ds-caption">Phiên bản v{t.attempts} · {p.milestones.script_lock.state === "locked" ? "đã khoá" : "chưa khoá"} · {t.model}</span>
      <div className="ds-table-wrap">
        <table className="ds-table">
          <thead><tr><th>Thời gian</th><th>Phần</th><th>Nội dung</th></tr></thead>
          <tbody>{lines.map(([tc, part, text]) => <tr key={tc}><td className="ds-mono">{tc}</td><td>{part}</td><td>{text}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------- Thiết kế ----------------
export function DesignTab({ p }) {
  const items = [["style", "Phong cách", ["Bảng màu", "Nét, bo góc", "Font"]], ["characters", "Nhân vật", ["Nhân vật chính", "Nhân vật phụ"]], ["scenes", "Bối cảnh", ["Bối cảnh 1", "Bối cảnh 2", "Bối cảnh 3"]]];
  if (!items.some(([k]) => taskDone(p, k))) return <Empty title="Chưa có thiết kế">Thiết kế bắt đầu sau khi Kịch bản được khoá.</Empty>;
  return (
    <div className="stack">
      {items.map(([kind, label, names]) => {
        const t = p.tasks.find((x) => x.kind === kind);
        return (
          <section key={kind} className="stack" style={{ gap: 8 }}>
            <h3 className="ds-h3">{label} <span className="ds-caption">· {t.engine === "code" ? "code (component)" : "ảnh AI"} · {TASK_STATE[t.state].label}</span></h3>
            {t.state === "done" ? (
              <div className="shots-grid">
                {names.map((n, i) => (
                  <div key={n} className="design-tile" style={{ "--h": (i * 70 + kind.length * 40) % 360 }}>
                    <span>{n}</span>
                    <span className="ds-caption ds-mono">{t.engine === "code" ? (kind === "characters" ? "Character.tsx" : "Scene.tsx") : "ref.png"}</span>
                  </div>
                ))}
              </div>
            ) : (
              <span className="ds-caption">Chưa xong.</span>
            )}
          </section>
        );
      })}
    </div>
  );
}

// ---------------- Shot ----------------
export function ShotsTab({ p }) {
  const { selectTake, redoShot } = useStore();
  if (p.shots.length === 0) return <Empty title="Chưa có shot">Các shot xuất hiện sau khi Storyboard xong.</Empty>;
  const total = p.shots.reduce((s, x) => s + x.durationS, 0);
  const canRedo = p.milestones.timing_lock.state === "locked" && p.status !== "cancelled";
  return (
    <div className="stack">
      <div className="gate-video">
        <VideoPlayer duration={total} render={sequenceRender(p.shots, { sketch: true })} ratio={p.format.ratio} label="Animatic" compact />
        <span className="ds-caption">Animatic · tổng {fmtS(total)} / mục tiêu {p.format.durationS}s. Mỗi thẻ bên dưới phát take đang chọn của shot.</span>
      </div>
      <div className="timeline" aria-hidden="true">
        {p.shots.map((s) => <span key={s.no} style={{ flexGrow: s.durationS, background: s.tint }}>{s.no}</span>)}
      </div>
      <div className="shots-grid">
        {p.shots.map((s) => (
          <ShotTile key={s.no} shot={s} vertical={p.format.ratio === "9:16"} onSelectTake={(t) => selectTake(p.id, s.no, t)} onRedo={canRedo ? (fb) => redoShot(p.id, s.no, fb) : undefined} />
        ))}
      </div>
    </div>
  );
}

// ---------------- Âm thanh ----------------
export function AudioTab({ p }) {
  if (!taskDone(p, "voice")) return <Empty title="Chưa có lời đọc">Lời đọc được thu ngay sau khi Kịch bản khoá, trước storyboard.</Empty>;
  const sound = p.tasks.find((t) => t.kind === "sound");
  return (
    <div className="stack">
      <section className="stack" style={{ gap: 8 }}>
        <h3 className="ds-h3">Lời đọc (VO)</h3>
        <div className="wave" aria-hidden="true">{Array.from({ length: 64 }, (_, i) => <span key={i} style={{ height: `${20 + ((i * 37) % 70)}%` }} />)}</div>
        <span className="ds-caption ds-mono">{p.format.languages[0]} · {p.tasks.find((t) => t.kind === "voice").model} · {p.format.durationS - 2}s</span>
      </section>
      <section className="stack" style={{ gap: 8 }}>
        <h3 className="ds-h3">Nhạc, sfx, mix</h3>
        {sound.state === "done" ? <span>Mix xong · <span className="ds-mono">-14 LUFS</span> · nhạc không bản quyền</span> : <span className="ds-caption">Làm sau picture lock.</span>}
      </section>
    </div>
  );
}

// ---------------- Xuất bản ----------------
const QC_ITEMS = ["Độ phân giải, fps", "Loudness -14 LUFS", "Không khung hình lỗi", "Chính tả phụ đề", "Bản quyền nhạc", "Nhãn nội dung AI", "Chính sách nền tảng", "Đúng thời lượng"];
export function ReleaseTab({ p }) {
  if (!taskDone(p, "qc")) return <Empty title="Chưa tới phần xuất bản">QC, bản xuất và đóng gói làm ở cuối Hậu kỳ.</Empty>;
  const ratios = [...new Set([p.format.ratio, "16:9", "1:1"])];
  return (
    <div className="stack">
      <h3 className="ds-h3">Bản dựng cuối</h3>
      <div className="gate-video">
        <VideoPlayer duration={shotsDuration(p.shots)} render={sequenceRender(p.shots, { subtitles: true })} ratio={p.format.ratio} label="Bản dựng cuối" compact />
        <span className="ds-caption">Các take đã chọn ghép theo timeline, có phụ đề. Đổi take ở tab Shot thì bản dựng đổi theo.</span>
      </div>
      <h3 className="ds-h3">QC</h3>
      <ul className="qc">
        {QC_ITEMS.map((q, i) => (
          <li key={q} data-ok={i !== 1 || p.id !== "prj_0121"}>{i !== 1 || p.id !== "prj_0121" ? "Đạt" : "Cần sửa"} · {q}</li>
        ))}
      </ul>
      <h3 className="ds-h3">Bản xuất</h3>
      <div className="ds-table-wrap">
        <table className="ds-table">
          <thead><tr><th>Tỉ lệ</th><th>Ngôn ngữ</th><th>Trạng thái</th></tr></thead>
          <tbody>
            {ratios.flatMap((r) => p.format.languages.map((l) => (
              <tr key={r + l}><td className="ds-mono">{r}</td><td>{l}</td><td>{taskDone(p, "renditions") ? "Đã xuất" : "Chờ duyệt cuối"}</td></tr>
            )))}
          </tbody>
        </table>
      </div>
      <h3 className="ds-h3">Gói đăng bài</h3>
      {taskDone(p, "packaging") ? <span>Tiêu đề, mô tả, hashtag, thumbnail và 2 biến thể hook đã sẵn sàng.</span> : <span className="ds-caption">Phát hành soạn sau khi duyệt cuối.</span>}
    </div>
  );
}

// ---------------- Hoạt động ----------------
export function ActivityTab({ p }) {
  const [agent, setAgent] = useState("all");
  const used = [...new Set(p.activity.map((a) => a.agent))];
  const list = p.activity.filter((a) => agent === "all" || a.agent === agent).slice().reverse();
  return (
    <div className="stack">
      <div className="ds-field" style={{ maxWidth: 260 }}>
        <label className="ds-label" htmlFor="act-agent">Lọc theo agent</label>
        <select id="act-agent" className="ds-select" value={agent} onChange={(e) => setAgent(e.target.value)}>
          <option value="all">Tất cả agent</option>
          {used.map((a) => <option key={a} value={a}>{AGENTS[a]}</option>)}
        </select>
      </div>
      <ul className="log">
        {list.map((l, i) => (
          <li key={i}><span className="ds-mono ds-caption">{l.t}</span> <b>{AGENTS[l.agent]}</b> · {l.text}</li>
        ))}
      </ul>
    </div>
  );
}

// ---------------- Chi phí ----------------
export function CostTab({ p }) {
  const total = projectCost(p);
  const byPhase = PHASES.map((ph) => [ph.label, p.tasks.filter((t) => taskKind(t.kind).phase === ph.key).reduce((s, t) => s + t.cost, 0)]);
  const agents = {};
  p.tasks.forEach((t) => { const a = taskKind(t.kind).agent; agents[a] = (agents[a] ?? 0) + t.cost; });
  const changes = p.changes.filter((c) => c.state === "accepted").reduce((s, c) => s + c.estUsd, 0);
  const Table = ({ title, rows }) => (
    <section className="stack" style={{ gap: 8 }}>
      <h3 className="ds-h3">{title}</h3>
      <div className="ds-table-wrap">
        <table className="ds-table">
          <tbody>
            {rows.map(([label, v]) => (
              <tr key={label}><td>{label}</td><td className="num">${v.toFixed(2)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
  return (
    <div className="stack">
      <span>Đã dùng <b className="ds-mono">${total.toFixed(2)}</b> trên trần <span className="ds-mono">${p.budget.capUsd}</span> · còn <span className="ds-mono">${Math.max(0, p.budget.capUsd - total).toFixed(2)}</span></span>
      <div className="cost-grid">
        <Table title="Theo giai đoạn" rows={[...byPhase, ...(changes ? [["Đề xuất thay đổi", changes]] : [])]} />
        <Table title="Theo agent" rows={Object.entries(agents).filter(([, v]) => v > 0).map(([a, v]) => [AGENTS[a], v])} />
      </div>
      <span className="ds-caption">Mốc khoá: {MILESTONES.filter((m) => p.milestones[m.key].state === "locked").length}/{MILESTONES.length}</span>
    </div>
  );
}
