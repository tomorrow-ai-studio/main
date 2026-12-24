import { Empty, ErrorNote, StatusBadge, fmtTime, useApi, usd, type Status } from "@studio/web";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { SettingsHead } from "../head";
import { TASK_KINDS, type JobRun, type TaskRun } from "../types";

const BADGE: Record<string, Status> = { todo: "draft", queued: "draft", running: "running", done: "approved", failed: "failed", returned: "awaiting" };

export function RunsPage() {
  const [params, setParams] = useSearchParams();
  const project = params.get("project") ?? "";
  const agent = params.get("agent") ?? "";
  const qs = new URLSearchParams({ ...(project ? { project } : {}), ...(agent ? { agent } : {}) });
  const runs = useApi<{ tasks: TaskRun[]; jobs: JobRun[] }>(`/ai/api/runs?${qs}`);
  const set = (k: string, v: string) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); setParams(n); };
  const tasks = runs.data?.tasks ?? [];
  const jobs = runs.data?.jobs ?? [];
  return (
    <div className="page">
      <SettingsHead title="Lần chạy">Việc của Đạo diễn trong từng dự án và các job một lần (Trinh sát, Phát hành).</SettingsHead>
      <ErrorNote error={runs.error} />
      <div className="toolbar">
        <div className="row">
          <input className="ds-input" placeholder="Lọc theo project id" defaultValue={project} onKeyDown={(e) => e.key === "Enter" && set("project", e.currentTarget.value.trim())} aria-label="Project" />
          <input className="ds-input" placeholder="Lọc theo agent" defaultValue={agent} onKeyDown={(e) => e.key === "Enter" && set("agent", e.currentTarget.value.trim())} aria-label="Agent" />
          {(project || agent) && <button className="ds-btn ds-btn--ghost ds-btn--sm" onClick={() => setParams({})}>Bỏ lọc</button>}
        </div>
      </div>
      <section className="stack settings-body">
        <h2 className="ds-h3">Việc trong dự án</h2>
        {tasks.length === 0 ? <Empty title="Không có việc nào" /> : (
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead><tr><th>Dự án</th><th>Việc</th><th>Agent</th><th>Model</th><th>Trạng thái</th><th className="num">Lần thử</th><th className="num">Chi phí</th></tr></thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.projectId + t.kind}>
                    <td><a className="ds-mono" href={`/projects/${t.projectId}`}>{t.projectId}</a></td>
                    <td title={t.report ?? undefined}>{TASK_KINDS.find(([k]) => k === t.kind)?.[1] ?? t.kind}</td>
                    <td className="ds-mono">{t.assignee}</td>
                    <td className="ds-mono ds-caption">{t.engine === "code" ? "code · " : ""}{t.model ?? "mặc định"}</td>
                    <td><StatusBadge status={BADGE[t.state] ?? "draft"}>{t.state}</StatusBadge></td>
                    <td className="num">{t.attempts}</td>
                    <td className="num">{usd(t.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!project && (
          <>
            <h2 className="ds-h3">Job một lần</h2>
            {jobs.length === 0 ? <Empty title="Chưa có job nào" /> : (
              <div className="ds-table-wrap">
                <table className="ds-table">
                  <thead><tr><th>Job</th><th>Agent</th><th>Yêu cầu từ</th><th>Lúc</th><th>Trạng thái</th><th className="num">Chi phí</th></tr></thead>
                  <tbody>
                    {jobs.map((j) => (
                      <tr key={j.jobId}>
                        <td><Link className="ds-mono" to={`/runs/${j.jobId}`}>{j.jobId}</Link></td>
                        <td className="ds-mono">{j.agent}</td>
                        <td>{j.replyTo}</td>
                        <td className="ds-mono">{fmtTime(j.createdAt)}</td>
                        <td><StatusBadge status={BADGE[j.state] ?? "draft"}>{j.state}</StatusBadge>{j.error && <div className="ds-caption test-bad">{j.error}</div>}</td>
                        <td className="num">{usd(j.costUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export function RunDetailPage() {
  const { rid } = useParams();
  const run = useApi<JobRun>(`/ai/api/runs/${rid}`);
  const j = run.data;
  if (!j) return run.error ? <Empty title="Không tìm thấy lần chạy"><Link to="/runs">Về danh sách</Link></Empty> : <Empty title="Đang tải…" />;
  return (
    <div className="page">
      <Link to="/runs" className="back">← Lần chạy</Link>
      <SettingsHead title={j.jobId}>{j.agent} · yêu cầu từ {j.replyTo} · {fmtTime(j.createdAt)} · {usd(j.costUsd)}</SettingsHead>
      <StatusBadge status={BADGE[j.state] ?? "draft"}>{j.state}</StatusBadge>
      {j.error && <p className="notice">{j.error}</p>}
      <h3 className="ds-h3">Đầu vào</h3>
      <pre className="ds-card" style={{ padding: 12, overflow: "auto", maxHeight: 320 }}>{JSON.stringify(j.input, null, 2)}</pre>
      <h3 className="ds-h3">Kết quả</h3>
      <pre className="ds-card" style={{ padding: 12, overflow: "auto", maxHeight: 480 }}>{JSON.stringify(j.output, null, 2) ?? "—"}</pre>
    </div>
  );
}
