import { Empty, ErrorNote, StatusBadge, api, fmtTime, useAction, useApi, usd } from "@studio/web";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Media } from "../media";
import { AGENTS, MILESTONES, PHASES, TASKS, TASK_STATE, taskLabel } from "../vocab";
import type { Account, Artifact, Brief, Detail, Package, Release, Shot } from "../types";
import type { TabProps } from "./ProjectDetail";

const latest = (d: Detail, taskKind: string) => d.artifacts.filter((a) => a.taskKind === taskKind).sort((a, b) => b.version - a.version);
const taskDone = (d: Detail, kind: string) => d.tasks.find((t) => t.kind === kind)?.state === "done";
const text = (a: Artifact | undefined) => {
  const m = a?.meta ?? {};
  for (const k of ["text", "summary", "preview"]) if (typeof m[k] === "string") return m[k] as string;
  return null;
};
const command = (d: Detail, json: Record<string, unknown>) => api(`/projects/api/projects/${d.project.id}/commands`, { method: "POST", json });

// ---------------- Tổng quan ----------------
interface Catalog { models: { id: string; name: string; cap: string; provider: string }[] }

export function OverviewTab({ d, reload }: TabProps) {
  const first = d.tasks.find((t) => t.state !== "done") ?? d.tasks[0];
  const [sel, setSel] = useState(first?.kind ?? "brief");
  const catalog = useApi<Catalog>("/projects/api/models");
  const act = useAction();
  const task = d.tasks.find((t) => t.kind === sel);
  const [engine, setEngine] = useState<"ai" | "code">(task?.engine ?? "ai");
  const [model, setModel] = useState(task?.model ?? "");
  useEffect(() => { setEngine(task?.engine ?? "ai"); setModel(task?.model ?? ""); }, [sel, task?.engine, task?.model]);

  if (d.tasks.length === 0) return <Empty title="Chưa có kế hoạch">Đạo diễn lập kế hoạch ngay khi dự án bắt đầu sản xuất.</Empty>;
  const editable = task?.state === "todo" && d.project.status !== "cancelled";
  const save = () => act.run(async () => {
    await command(d, { command: "set_task", task: sel, engine, model: model || undefined });
    await reload();
  });

  return (
    <div className="overview">
      <div className="stack">
        {PHASES.map((ph) => {
          const rows = d.tasks.filter((t) => TASKS[t.kind]?.phase === ph.key);
          if (!rows.length) return null;
          return (
            <section key={ph.key} className="stack" style={{ gap: 8 }}>
              <h3 className="ds-h3">{ph.label}</h3>
              <div className="ds-table-wrap">
                <table className="ds-table">
                  <thead><tr><th>Việc</th><th>Agent</th><th>Cách làm · model</th><th>Trạng thái</th><th className="num">Lần thử</th><th className="num">Chi phí</th></tr></thead>
                  <tbody>
                    {rows.map((t) => {
                      const s = TASK_STATE[t.state] ?? { label: t.state, badge: "draft" as const };
                      return (
                        <tr key={t.kind} className="task-row" aria-selected={sel === t.kind}>
                          <td><button className="link-btn" onClick={() => setSel(t.kind)}>{taskLabel(t.kind)}</button></td>
                          <td><span className="ds-step" data-step={TASKS[t.kind]?.step}>{AGENTS[t.assignee] ?? t.assignee}</span></td>
                          <td className="ds-mono ds-caption">{t.engine === "code" ? "code · " : ""}{t.model ?? "mặc định"}</td>
                          <td><StatusBadge status={s.badge}>{s.label}</StatusBadge></td>
                          <td className="num">{t.attempts}</td>
                          <td className="num">{usd(t.costUsd)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>
      {task && (
        <aside className="stack task-config" aria-label={`Cấu hình ${taskLabel(sel)}`}>
          <h3 className="ds-h3">{taskLabel(sel)}</h3>
          <span className="ds-caption">{AGENTS[task.assignee] ?? task.assignee} · đã dùng {usd(task.costUsd)}</span>
          {!editable && <p className="ds-caption" style={{ margin: 0 }}>Việc đã bắt đầu nên không đổi cách làm hay model được nữa. Muốn đổi, nhắn Đạo diễn để tạo đề xuất thay đổi.</p>}
          <div className="ds-field">
            <span className="ds-label">Cách làm</span>
            <div className="ds-segmented" role="group" aria-label="Cách làm">
              {(["ai", "code"] as const).map((e) => (
                <button key={e} type="button" aria-pressed={engine === e} disabled={!editable} onClick={() => setEngine(e)}>{e === "ai" ? "Model AI" : "Code (Remotion)"}</button>
              ))}
            </div>
          </div>
          <div className="ds-field">
            <label className="ds-label" htmlFor="task-model">{engine === "code" ? "Model viết code" : "Model"}</label>
            <input id="task-model" className="ds-input ds-mono" list="model-list" value={model} disabled={!editable} onChange={(e) => setModel(e.target.value)} placeholder="Để trống: dùng mặc định của bước" />
            <datalist id="model-list">{catalog.data?.models.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.provider}</option>)}</datalist>
            <span className="ds-help">Danh sách model lấy từ <a href="/ai/providers">AI → Provider</a>.</span>
          </div>
          {editable && <button className="ds-btn ds-btn--secondary" disabled={act.busy} onClick={save}>Lưu cho việc này</button>}
          <ErrorNote error={act.error} />
          <a className="ds-caption" href={`/ai/runs?project=${d.project.id}`}>Xem các lần chạy ở module AI</a>
        </aside>
      )}
    </div>
  );
}

// ---------------- Brief ----------------
const BRIEF_FIELDS: [keyof Brief, string][] = [
  ["audience", "Khán giả"], ["goal", "Mục tiêu"], ["keyMessage", "Thông điệp chính"], ["hook", "Hook 3 giây đầu"],
  ["cta", "Lời kêu gọi (CTA)"], ["tone", "Tông giọng"], ["mustAvoid", "Cần tránh"],
];
const EMPTY_BRIEF: Brief = { audience: "", goal: "", keyMessage: "", hook: "", cta: "", tone: "", mustAvoid: "" };

export function BriefTab({ d, reload }: TabProps) {
  const locked = !!d.brief?.locked || d.milestones.find((m) => m.key === "brief_lock")?.state === "locked";
  const [b, setB] = useState<Brief>({ ...EMPTY_BRIEF, ...d.brief });
  const [dirty, setDirty] = useState(false);
  const act = useAction();
  useEffect(() => { if (!dirty) setB({ ...EMPTY_BRIEF, ...d.brief }); }, [d.brief, dirty]);
  const save = (e: FormEvent) => {
    e.preventDefault();
    void act.run(async () => {
      const { audience, goal, keyMessage, hook, cta, tone, mustAvoid } = b;
      await api(`/projects/api/projects/${d.project.id}/brief`, { method: "PUT", json: { audience, goal, keyMessage, hook, cta, tone, mustAvoid } });
      setDirty(false);
      await reload();
    });
  };
  return (
    <form className="stack" onSubmit={save}>
      <p className="ds-caption" style={{ margin: 0 }}>
        {locked ? "Brief đã khoá. Muốn sửa, nhắn Đạo diễn để tạo đề xuất thay đổi." : "Brief là đầu vào cho mọi agent và là tiêu chí chấm của Critic."}
        {d.brief?.version != null && ` · phiên bản v${d.brief.version}`}
      </p>
      <div className="brief-grid">
        {BRIEF_FIELDS.map(([key, label]) => (
          <div key={key} className="ds-field">
            <label className="ds-label" htmlFor={`brief-${key}`}>{label}</label>
            <input id={`brief-${key}`} className="ds-input" value={String(b[key] ?? "")} readOnly={locked}
              onChange={(e) => { setB({ ...b, [key]: e.target.value }); setDirty(true); }} />
          </div>
        ))}
      </div>
      <ErrorNote error={act.error} />
      {!locked && <div className="row"><button className="ds-btn ds-btn--primary" type="submit" disabled={!dirty || act.busy}>Lưu brief</button></div>}
    </form>
  );
}

// ---------------- Kịch bản ----------------
export function ScriptTab({ d }: TabProps) {
  const versions = latest(d, "script");
  const [v, setV] = useState(0);
  if (!versions.length) return <Empty title="Chưa có kịch bản">Biên kịch bắt đầu sau khi Brief được khoá.</Empty>;
  const a = versions[Math.min(v, versions.length - 1)]!;
  const body = text(a);
  return (
    <div className="stack">
      <div className="row">
        <span className="ds-caption">
          {d.milestones.find((m) => m.key === "script_lock")?.state === "locked" ? "đã khoá" : "chưa khoá"}
          {a.criticScore != null && ` · Critic ${a.criticScore}/10`}
        </span>
        {versions.length > 1 && (
          <select className="ds-select" value={v} onChange={(e) => setV(Number(e.target.value))} aria-label="Phiên bản">
            {versions.map((x, i) => <option key={x.artifactId} value={i}>v{x.version}</option>)}
          </select>
        )}
      </div>
      {body ? <pre className="ds-card" style={{ whiteSpace: "pre-wrap", padding: 16, margin: 0, fontFamily: "inherit" }}>{body}</pre>
        : <p className="ds-caption">Nội dung đầy đủ nằm ở module AI. {a.mediaPath && <a href={a.mediaPath} target="_blank" rel="noreferrer">Mở bản kịch bản</a>}</p>}
    </div>
  );
}

// ---------------- Thiết kế ----------------
export function DesignTab({ d }: TabProps) {
  const groups: [string, string][] = [["style", "Phong cách"], ["characters", "Nhân vật"], ["scenes", "Bối cảnh"]];
  if (!groups.some(([k]) => latest(d, k).length)) return <Empty title="Chưa có thiết kế">Thiết kế bắt đầu sau khi Kịch bản được khoá.</Empty>;
  const vertical = d.project.format.ratio === "9:16";
  return (
    <div className="stack">
      {groups.map(([kind, label]) => {
        const items = latest(d, kind);
        const t = d.tasks.find((x) => x.kind === kind);
        return (
          <section key={kind} className="stack" style={{ gap: 8 }}>
            <h3 className="ds-h3">{label} <span className="ds-caption">· {t?.engine === "code" ? "code (component)" : "ảnh AI"} · {TASK_STATE[t?.state ?? "todo"]?.label}</span></h3>
            {items.length ? (
              <div className="shots-grid">
                {items.map((a) => (
                  <figure key={a.artifactId} className="stack" style={{ gap: 4, margin: 0 }}>
                    <Media path={a.mediaPath} kind={a.kind} mime={a.meta.mime} label={`${label} v${a.version}`} ratio={vertical ? "9:16" : "1:1"} />
                    <figcaption className="ds-caption">{text(a) ?? a.kind} · v{a.version}{a.criticScore != null && ` · Critic ${a.criticScore}/10`}</figcaption>
                  </figure>
                ))}
              </div>
            ) : <span className="ds-caption">Chưa xong.</span>}
          </section>
        );
      })}
    </div>
  );
}

// ---------------- Shot ----------------
function ShotTile({ shot, ratio, onSelectTake, onRedo }: { shot: Shot; ratio: string; onSelectTake: (take: number) => void; onRedo?: (fb: string) => void }) {
  const [fb, setFb] = useState("");
  const sel = shot.takes.find((t) => t.take === shot.selectedTake) ?? shot.takes[shot.takes.length - 1];
  return (
    <article className="ds-shot">
      <div className="ds-shot__head">
        <span className="ds-shot__no">SHOT {shot.shotNo}</span>
        {shot.durationS != null && <span className="ds-caption ds-mono">{shot.durationS.toFixed(1)}s</span>}
      </div>
      <Media path={sel?.mediaPath ?? null} kind="take" label={`Shot ${shot.shotNo}, take ${sel?.take ?? "-"}`} ratio={ratio} />
      {shot.takes.length === 0 && <span className="ds-caption">Chưa quay</span>}
      {shot.takes.length > 0 && (
        <div className="ds-takes" role="group" aria-label={`Chọn take shot ${shot.shotNo}`}>
          {shot.takes.map((t) => (
            <button key={t.artifactId} aria-pressed={shot.selectedTake === t.take} onClick={() => onSelectTake(t.take)}>T{t.take}</button>
          ))}
        </div>
      )}
      {onRedo && shot.takes.length > 0 && (
        <form className="shot-redo" onSubmit={(e) => { e.preventDefault(); if (fb.trim()) { onRedo(fb.trim()); setFb(""); } }}>
          <label className="sr-only" htmlFor={`redo-${shot.shotNo}`}>Góp ý làm lại shot {shot.shotNo}</label>
          <input id={`redo-${shot.shotNo}`} className="ds-input" value={fb} onChange={(e) => setFb(e.target.value)} placeholder="Góp ý làm lại" />
          <button className="ds-btn ds-btn--sm ds-btn--secondary" type="submit" disabled={!fb.trim()}>Làm lại</button>
        </form>
      )}
    </article>
  );
}

export function ShotsTab({ d, reload }: TabProps) {
  const act = useAction();
  if (d.shots.length === 0) return <Empty title="Chưa có shot">Các shot xuất hiện sau khi Storyboard xong.</Empty>;
  const total = d.shots.reduce((s, x) => s + (x.durationS ?? 0), 0);
  const canRedo = d.milestones.find((m) => m.key === "timing_lock")?.state === "locked" && d.project.status !== "cancelled";
  const animatic = latest(d, "animatic").find((a) => a.mediaPath);
  const run = (json: Record<string, unknown>) => act.run(async () => { await command(d, json); await reload(); });
  return (
    <div className="stack">
      {animatic && (
        <div className="gate-video">
          <Media path={animatic.mediaPath} kind="animatic" label="Animatic" ratio={d.project.format.ratio} />
          <span className="ds-caption">Animatic · tổng {total.toFixed(1)}s / mục tiêu {d.project.format.durationS}s. Mỗi thẻ bên dưới phát take đang chọn của shot.</span>
        </div>
      )}
      <div className="timeline" aria-hidden="true">
        {d.shots.map((s, i) => <span key={s.shotNo} style={{ flexGrow: s.durationS ?? 1, background: `hsl(${(i * 47) % 360} 45% 35%)` }}>{s.shotNo}</span>)}
      </div>
      <ErrorNote error={act.error} />
      <div className="shots-grid">
        {d.shots.map((s) => (
          <ShotTile key={s.shotNo} shot={s} ratio={d.project.format.ratio}
            onSelectTake={(take) => run({ command: "select_take", shotNo: s.shotNo, take })}
            onRedo={canRedo ? (feedback) => run({ command: "redo_shot", shotNo: s.shotNo, feedback }) : undefined} />
        ))}
      </div>
    </div>
  );
}

// ---------------- Âm thanh ----------------
export function AudioTab({ d }: TabProps) {
  const voice = latest(d, "voice");
  const sound = latest(d, "sound");
  if (!voice.length && !taskDone(d, "voice")) return <Empty title="Chưa có lời đọc">Lời đọc được thu ngay sau khi Kịch bản khoá, trước storyboard.</Empty>;
  const Section = ({ title, items, empty }: { title: string; items: Artifact[]; empty: string }) => (
    <section className="stack" style={{ gap: 8 }}>
      <h3 className="ds-h3">{title}</h3>
      {items.length ? items.map((a) => (
        <div key={a.artifactId} className="stack" style={{ gap: 4 }}>
          <Media path={a.mediaPath} kind="audio" mime={a.meta.mime} label={`${title} v${a.version}`} />
          <span className="ds-caption ds-mono">v{a.version}{typeof a.meta.language === "string" ? ` · ${a.meta.language}` : ""}{text(a) ? ` · ${text(a)}` : ""}</span>
        </div>
      )) : <span className="ds-caption">{empty}</span>}
    </section>
  );
  return (
    <div className="stack">
      <Section title="Lời đọc (VO)" items={voice} empty="Chưa có file lời đọc." />
      <Section title="Nhạc, sfx, mix" items={sound} empty="Làm sau picture lock." />
    </div>
  );
}

// ---------------- Xuất bản ----------------
const PRIVACY: [string, string][] = [["private", "Riêng tư"], ["unlisted", "Không công khai"], ["public", "Công khai"]];

export function ReleaseTab({ d, reload }: TabProps) {
  const rel = useApi<Release>(`/projects/api/projects/${d.project.id}/release`);
  const accounts = useApi<Account[]>("/projects/api/accounts");
  const act = useAction();
  const [pkg, setPkg] = useState<Package>({ title: d.project.title, description: "", hashtags: [], hookVariants: [] });
  const [pkgDirty, setPkgDirty] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [when, setWhen] = useState("");
  const [privacy, setPrivacy] = useState("private");
  useEffect(() => { if (rel.data?.package && !pkgDirty) setPkg(rel.data.package); }, [rel.data?.package, pkgDirty]);
  const qc = latest(d, "qc")[0];
  const finalCut = latest(d, "edit").find((a) => a.mediaPath);
  const r = rel.data;
  const metricsByPost = useMemo(() => {
    const m = new Map<string, Release["metrics"]>();
    for (const x of r?.metrics ?? []) m.set(x.postId, [...(m.get(x.postId) ?? []), x]);
    return m;
  }, [r?.metrics]);

  if (!taskDone(d, "qc") && !r?.release && !finalCut) return <Empty title="Chưa tới phần xuất bản">QC, bản xuất và đóng gói làm ở cuối Hậu kỳ.</Empty>;

  const savePkg = () => act.run(async () => {
    await api(`/projects/api/projects/${d.project.id}/release/package`, { method: "PUT", json: { title: pkg.title, description: pkg.description, hashtags: pkg.hashtags, hookVariants: pkg.hookVariants } });
    setPkgDirty(false);
    await rel.reload();
  });
  const publish = () => act.run(async () => {
    if (pkgDirty) await savePkg();
    await api(`/projects/api/projects/${d.project.id}/release/publish`, {
      method: "POST",
      json: { accountIds: picked, privacy, ...(when ? { scheduledAt: new Date(when).toISOString() } : {}) },
    });
    await Promise.all([rel.reload(), reload()]);
  });
  const setP = (patch: Partial<Package>) => { setPkg({ ...pkg, ...patch }); setPkgDirty(true); };
  const canPublish = d.project.status === "releasing" && !!r?.release;

  return (
    <div className="stack">
      <ErrorNote error={act.error ?? rel.error} />
      {finalCut && (
        <>
          <h3 className="ds-h3">Bản dựng cuối</h3>
          <div className="gate-video">
            <Media path={finalCut.mediaPath} kind="edit" label="Bản dựng cuối" ratio={d.project.format.ratio} />
            <span className="ds-caption">v{finalCut.version}{finalCut.criticScore != null && ` · Critic ${finalCut.criticScore}/10`}. Đổi take ở tab Shot rồi nhắn Đạo diễn dựng lại.</span>
          </div>
        </>
      )}
      <h3 className="ds-h3">QC</h3>
      {qc ? <p style={{ margin: 0 }}>{text(qc) ?? "Đã chạy QC."}{qc.criticScore != null && <span className="ds-mono"> · {qc.criticScore}/10</span>}</p> : <span className="ds-caption">Chưa có báo cáo QC.</span>}

      <h3 className="ds-h3">Bản xuất</h3>
      <div className="ds-table-wrap">
        <table className="ds-table">
          <thead><tr><th>Tỉ lệ</th><th>Ngôn ngữ</th><th>File</th></tr></thead>
          <tbody>
            {(r?.release?.renditions ?? []).map((x) => (
              <tr key={x.ratio + x.language}>
                <td className="ds-mono">{x.ratio}</td><td>{x.language}</td>
                <td>{x.url ? <a href={x.url}>Tải</a> : <span className="ds-caption ds-mono">{x.s3Key}</span>}</td>
              </tr>
            ))}
            {!r?.release && <tr><td colSpan={3} className="ds-caption">Chờ duyệt cuối.</td></tr>}
          </tbody>
        </table>
      </div>

      <h3 className="ds-h3">Gói đăng bài</h3>
      <span className="ds-caption">{r?.package ? (r.package.approvedBy ? `Đã duyệt bởi ${r.package.approvedBy}` : "Phát hành đã soạn, bạn xem và sửa") : "Phát hành soạn sau khi có bản xuất; bạn cũng có thể tự viết."}</span>
      <div className="brief-grid">
        <div className="ds-field">
          <label className="ds-label" htmlFor="pkg-title">Tiêu đề</label>
          <input id="pkg-title" className="ds-input" value={pkg.title} maxLength={100} onChange={(e) => setP({ title: e.target.value })} />
        </div>
        <div className="ds-field">
          <label className="ds-label" htmlFor="pkg-tags">Hashtag</label>
          <input id="pkg-tags" className="ds-input" value={pkg.hashtags.join(" ")} onChange={(e) => setP({ hashtags: e.target.value.split(/[\s,]+/).filter(Boolean) })} placeholder="#meo #tet" />
        </div>
      </div>
      <div className="ds-field">
        <label className="ds-label" htmlFor="pkg-desc">Mô tả</label>
        <textarea id="pkg-desc" className="ds-textarea" rows={4} value={pkg.description} onChange={(e) => setP({ description: e.target.value })} />
      </div>
      {pkg.hookVariants.length > 0 && <span className="ds-caption">Biến thể hook: {pkg.hookVariants.join(" · ")}</span>}
      <div className="row"><button className="ds-btn ds-btn--secondary" disabled={!pkgDirty || act.busy} onClick={savePkg}>Lưu gói đăng</button></div>

      <h3 className="ds-h3">Đăng bài</h3>
      {(accounts.data ?? []).length === 0 ? (
        <p className="ds-caption">Chưa kết nối tài khoản nào. <a href="/projects/settings/accounts">Kết nối YouTube hoặc TikTok</a>.</p>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          <div className="row" role="group" aria-label="Tài khoản đăng">
            {accounts.data!.map((a) => (
              <label key={a.id} className="check">
                <input type="checkbox" checked={picked.includes(a.id)} onChange={() => setPicked(picked.includes(a.id) ? picked.filter((x) => x !== a.id) : [...picked, a.id])} />
                {a.platform} · {a.channelName}
              </label>
            ))}
          </div>
          <div className="scout-grid">
            <div className="ds-field">
              <label className="ds-label" htmlFor="pub-when">Hẹn giờ (để trống: đăng ngay)</label>
              <input id="pub-when" type="datetime-local" className="ds-input" value={when} onChange={(e) => setWhen(e.target.value)} />
            </div>
            <div className="ds-field">
              <label className="ds-label" htmlFor="pub-privacy">Chế độ hiển thị</label>
              <select id="pub-privacy" className="ds-select" value={privacy} onChange={(e) => setPrivacy(e.target.value)}>
                {PRIVACY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>
          <div className="row">
            <button className="ds-btn ds-btn--approve" disabled={!canPublish || picked.length === 0 || act.busy} onClick={publish}>{when ? "Hẹn đăng" : "Đăng ngay"}</button>
            {!canPublish && <span className="ds-caption">Chỉ đăng được khi dự án ở bước Phát hành và đã có bản xuất.</span>}
          </div>
        </div>
      )}

      {r && r.posts.length > 0 && (
        <>
          <h3 className="ds-h3">Bài đã đăng và số liệu</h3>
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead><tr><th>Nền tảng</th><th>Bài</th><th>Đăng lúc</th><th className="num">Xem 24h</th><th className="num">Xem 7 ngày</th><th className="num">Thích</th><th className="num">Bình luận</th></tr></thead>
              <tbody>
                {r.posts.map((p) => {
                  const ms = metricsByPost.get(p.id) ?? [];
                  const at = (k: "24h" | "7d") => ms.find((x) => x.at === k);
                  const lastM = at("7d") ?? at("24h");
                  return (
                    <tr key={p.id}>
                      <td>{p.platform}</td>
                      <td>{p.url ? <a href={p.url} target="_blank" rel="noreferrer">Mở</a> : <span className="ds-caption">{p.publishedAt ? "đang xử lý" : `hẹn ${fmtTime(p.scheduledAt)}`}</span>}</td>
                      <td className="ds-mono">{fmtTime(p.publishedAt)}</td>
                      <td className="num">{at("24h")?.views.toLocaleString("vi-VN") ?? "—"}</td>
                      <td className="num">{at("7d")?.views.toLocaleString("vi-VN") ?? "—"}</td>
                      <td className="num">{lastM?.likes ?? "—"}</td>
                      <td className="num">{lastM?.comments ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

// ---------------- Hoạt động ----------------
export function ActivityTab({ d }: TabProps) {
  const [kind, setKind] = useState("all");
  const used = [...new Set(d.artifacts.map((a) => a.taskKind))];
  const list = d.artifacts.filter((a) => kind === "all" || a.taskKind === kind).slice().reverse();
  const decided = d.milestones.filter((m) => m.decidedAt).sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));
  return (
    <div className="stack">
      <section className="stack" style={{ gap: 8 }}>
        <h3 className="ds-h3">Mốc đã khoá</h3>
        <ul className="log">
          {decided.map((m) => (
            <li key={m.key}><span className="ds-mono ds-caption">{fmtTime(m.decidedAt)}</span> <b>{m.decidedBy === "human" ? "Bạn" : "Đạo diễn"}</b> · khoá {MILESTONES.find((x) => x.key === m.key)?.label}{m.criticScore != null && ` (Critic ${m.criticScore}/10)`}</li>
          ))}
          {decided.length === 0 && <li className="ds-caption">Chưa khoá mốc nào.</li>}
        </ul>
      </section>
      <section className="stack" style={{ gap: 8 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h3 className="ds-h3">Sản phẩm của agent</h3>
          <select className="ds-select" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Lọc theo việc">
            <option value="all">Tất cả việc</option>
            {used.map((k) => <option key={k} value={k}>{taskLabel(k)}</option>)}
          </select>
        </div>
        <ul className="log">
          {list.map((a) => (
            <li key={a.artifactId}>
              <b>{taskLabel(a.taskKind)}</b> · {a.kind} v{a.version}{a.criticScore != null && ` · Critic ${a.criticScore}/10`}
              {a.mediaPath && <> · <a href={a.mediaPath} target="_blank" rel="noreferrer">xem</a></>}
            </li>
          ))}
          {list.length === 0 && <li className="ds-caption">Chưa có sản phẩm nào.</li>}
        </ul>
        <a className="ds-caption" href={`/ai/runs?project=${d.project.id}`}>Nhật ký chi tiết từng lần chạy ở module AI</a>
      </section>
    </div>
  );
}

// ---------------- Chi phí ----------------
export function CostTab({ d }: TabProps) {
  const cap = d.project.budgetCap;
  const byPhase = PHASES.map((ph) => [ph.label, d.tasks.filter((t) => TASKS[t.kind]?.phase === ph.key).reduce((s, t) => s + t.costUsd, 0)] as const);
  const agents = new Map<string, number>();
  for (const t of d.tasks) agents.set(t.assignee, (agents.get(t.assignee) ?? 0) + t.costUsd);
  const accepted = d.changes.filter((c) => c.decision === "accept").reduce((s, c) => s + c.estUsd, 0);
  const Table = ({ title, rows }: { title: string; rows: readonly (readonly [string, number])[] }) => (
    <section className="stack" style={{ gap: 8 }}>
      <h3 className="ds-h3">{title}</h3>
      <div className="ds-table-wrap">
        <table className="ds-table"><tbody>{rows.map(([label, v]) => <tr key={label}><td>{label}</td><td className="num">{usd(v)}</td></tr>)}</tbody></table>
      </div>
    </section>
  );
  return (
    <div className="stack">
      <span>Đã dùng <b className="ds-mono">{usd(d.spentUsd)}</b> trên trần <span className="ds-mono">${cap}</span> · còn <span className="ds-mono">{usd(Math.max(0, cap - d.spentUsd))}</span></span>
      <div className="cost-grid">
        <Table title="Theo giai đoạn" rows={[...byPhase, ...(accepted ? [["Đề xuất thay đổi (ước tính)", accepted] as const] : [])]} />
        <Table title="Theo agent" rows={[...agents].filter(([, v]) => v > 0).map(([a, v]) => [AGENTS[a] ?? a, v] as const)} />
      </div>
      <span className="ds-caption">Mốc khoá: {d.milestones.filter((m) => m.state === "locked").length}/{MILESTONES.length}. Chi phí chi tiết theo provider ở <a href="/ai/costs">AI → Chi phí</a>.</span>
    </div>
  );
}
