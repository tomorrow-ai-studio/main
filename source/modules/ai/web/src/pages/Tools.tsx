import { Empty, ErrorNote, StatusBadge, Switch, api, fmtTime, useAction, useApi, type Status } from "@studio/web";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { SettingsHead } from "../head";
import type { RenderJob, RenderTool } from "../types";

const JOB_BADGE: Record<string, Status> = { queued: "draft", running: "rendering", done: "approved", failed: "failed", typecheck_error: "awaiting" };
const KINDS = [["remotion", "Remotion (React → video)"], ["ffmpeg", "FFmpeg (ghép, xuất bản)"], ["comfyui", "ComfyUI (ảnh/video AI tự host)"]];

type ToolForm = Omit<RenderTool, "id" | "status">;
const EMPTY: ToolForm = {
  kind: "remotion", runtime: "k8s-job", endpoint: null, image: null, concurrency: 2, cpu: "2", memory: "4Gi", gpu: 0, timeoutS: 900,
  allowedImports: ["remotion", "@remotion/*", "react"], enabled: true,
};
const toForm = (t: RenderTool): ToolForm => { const { id: _id, status: _s, ...rest } = t; return rest; };

export function ToolsPage() {
  const tools = useApi<RenderTool[]>("/ai/api/tools");
  const jobs = useApi<RenderJob[]>("/ai/api/render-jobs");
  const running = (id: string) => (jobs.data ?? []).filter((j) => j.toolId === id && j.state === "running").length;
  return (
    <div className="page">
      <SettingsHead title="Công cụ vẽ" actions={<Link className="ds-btn ds-btn--primary ds-btn--sm" to="/tools/new">Thêm công cụ</Link>}>
        Nơi render khi bước chạy bằng code: Job Kubernetes trong sandbox, chỉ ghi kết quả vào MinIO. Dispatcher chọn công cụ còn chỗ trống.
      </SettingsHead>
      <ErrorNote error={tools.error} />
      <div className="stack settings-body">
        {(tools.data ?? []).length === 0 ? <Empty title="Chưa có công cụ nào">Thêm một công cụ Remotion để các bước code render được.</Empty> : (
          <div className="prov-list">
            {tools.data!.map((t) => (
              <Link key={t.id} to={`/tools/${t.id}`} className="ds-card ds-card--interactive prov" data-off={!t.enabled || undefined}>
                <span className="prov__logo">{t.kind.slice(0, 2)}</span>
                <span className="prov__main">
                  <span className="prov__name">{t.kind} <span className="ds-caption ds-mono">{t.id}</span></span>
                  <span className="ds-card__meta">
                    <span>{t.runtime}</span><span className="ds-mono">{t.cpu} CPU · {t.memory}{t.gpu ? ` · ${t.gpu} GPU` : ""}</span>
                    <span>{running(t.id)}/{t.concurrency} đang chạy</span>
                  </span>
                </span>
                <span className="prov__side"><StatusBadge status={!t.enabled ? "cancelled" : t.status === "error" ? "failed" : "approved"}>{!t.enabled ? "Đang tắt" : t.status}</StatusBadge></span>
              </Link>
            ))}
          </div>
        )}
        <h2 className="ds-h3">Job render gần đây</h2>
        <div className="ds-table-wrap">
          <table className="ds-table">
            <thead><tr><th>Job</th><th>Dự án · việc</th><th>Công cụ</th><th>Lúc</th><th>Trạng thái</th><th className="num">Lần thử</th><th className="num">CPU (s)</th></tr></thead>
            <tbody>
              {(jobs.data ?? []).map((j) => (
                <tr key={j.id}>
                  <td className="ds-mono">{j.id}</td>
                  <td><a className="ds-mono" href={`/projects/${j.projectId}`}>{j.projectId}</a> · {j.taskKind}</td>
                  <td className="ds-mono">{j.toolId ?? "—"}</td>
                  <td className="ds-mono">{fmtTime(j.createdAt)}</td>
                  <td><StatusBadge status={JOB_BADGE[j.state] ?? "draft"}>{j.state}</StatusBadge>{j.error && <div className="ds-caption test-bad" title={j.error}>{j.error.slice(0, 120)}</div>}</td>
                  <td className="num">{j.attempts}</td>
                  <td className="num">{j.cpuS?.toFixed(0) ?? "—"}</td>
                </tr>
              ))}
              {(jobs.data ?? []).length === 0 && <tr><td colSpan={7} className="ds-caption">Chưa có job nào.</td></tr>}
            </tbody>
          </table>
        </div>
        <button className="ds-btn ds-btn--ghost ds-btn--sm" onClick={() => void jobs.reload()}>Tải lại</button>
      </div>
    </div>
  );
}

export function ToolDetailPage() {
  const { tid } = useParams();
  const isNew = tid === "new";
  const tools = useApi<RenderTool[]>(isNew ? null : "/ai/api/tools");
  const navigate = useNavigate();
  const act = useAction();
  const [f, setF] = useState<ToolForm>(EMPTY);
  const [imports, setImports] = useState(EMPTY.allowedImports.join(", "));
  const [test, setTest] = useState<unknown>(null);
  const t = tools.data?.find((x) => x.id === tid);
  useEffect(() => { if (t) { setF(toForm(t)); setImports(t.allowedImports.join(", ")); } }, [t?.id]);
  if (!isNew && !t) return tools.data ? <Empty title="Không tìm thấy công cụ"><Link to="/tools">Về danh sách</Link></Empty> : <Empty title="Đang tải…" />;

  const set = (patch: Partial<ToolForm>) => setF({ ...f, ...patch });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void act.run(async () => {
      const json = { ...f, allowedImports: imports.split(",").map((s) => s.trim()).filter(Boolean), endpoint: f.endpoint || null, image: f.image || null };
      if (isNew) {
        const row = await api<RenderTool>("/ai/api/tools", { method: "POST", json });
        navigate(`/tools/${row.id}`, { replace: true });
      } else {
        await api(`/ai/api/tools/${tid}`, { method: "PUT", json });
        await tools.reload();
      }
    });
  };
  const runTest = () => act.run(async () => setTest(await api(`/ai/api/tools/${tid}/test`, { method: "POST" })));

  return (
    <div className="page">
      <Link to="/tools" className="back">← Công cụ vẽ</Link>
      <SettingsHead title={isNew ? "Thêm công cụ vẽ" : `${f.kind} · ${tid}`} />
      <form className="ds-card panel" onSubmit={submit}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h3 className="ds-h3">Cấu hình</h3>
          <label className="switch-label"><Switch checked={f.enabled} onChange={(v) => set({ enabled: v })} label="Bật công cụ" />{f.enabled ? "Đang bật" : "Đang tắt"}</label>
        </div>
        <div className="brief-grid">
          <div className="ds-field">
            <label className="ds-label" htmlFor="t-kind">Loại</label>
            <select id="t-kind" className="ds-select" value={f.kind} onChange={(e) => set({ kind: e.target.value })}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </div>
          <div className="ds-field">
            <label className="ds-label" htmlFor="t-runtime">Chạy bằng</label>
            <select id="t-runtime" className="ds-select" value={f.runtime} onChange={(e) => set({ runtime: e.target.value as ToolForm["runtime"] })}>
              <option value="k8s-job">Job Kubernetes (sandbox)</option><option value="http">Dịch vụ HTTP có sẵn</option>
            </select>
          </div>
          {f.runtime === "k8s-job" ? (
            <div className="ds-field">
              <label className="ds-label" htmlFor="t-image">Image (để trống: image render mặc định)</label>
              <input id="t-image" className="ds-input ds-mono" value={f.image ?? ""} onChange={(e) => set({ image: e.target.value })} placeholder="ghcr.io/…/studio-render-runner:0.1.0" />
            </div>
          ) : (
            <div className="ds-field">
              <label className="ds-label" htmlFor="t-endpoint">Endpoint</label>
              <input id="t-endpoint" className="ds-input ds-mono" value={f.endpoint ?? ""} onChange={(e) => set({ endpoint: e.target.value })} placeholder="http://comfyui:8188" />
            </div>
          )}
          <div className="ds-field"><label className="ds-label" htmlFor="t-conc">Số job song song</label><input id="t-conc" type="number" min={1} className="ds-input" value={f.concurrency} onChange={(e) => set({ concurrency: Math.max(1, Number(e.target.value) || 1) })} /></div>
          <div className="ds-field"><label className="ds-label" htmlFor="t-cpu">CPU mỗi job</label><input id="t-cpu" className="ds-input ds-mono" value={f.cpu} onChange={(e) => set({ cpu: e.target.value })} /></div>
          <div className="ds-field"><label className="ds-label" htmlFor="t-mem">RAM mỗi job</label><input id="t-mem" className="ds-input ds-mono" value={f.memory} onChange={(e) => set({ memory: e.target.value })} /></div>
          <div className="ds-field"><label className="ds-label" htmlFor="t-gpu">GPU</label><input id="t-gpu" type="number" min={0} className="ds-input" value={f.gpu} onChange={(e) => set({ gpu: Math.max(0, Number(e.target.value) || 0) })} /></div>
          <div className="ds-field"><label className="ds-label" htmlFor="t-timeout">Giới hạn thời gian (giây)</label><input id="t-timeout" type="number" min={30} className="ds-input" value={f.timeoutS} onChange={(e) => set({ timeoutS: Math.max(30, Number(e.target.value) || 30) })} /></div>
        </div>
        {f.kind === "remotion" && (
          <div className="ds-field">
            <label className="ds-label" htmlFor="t-imports">Import được phép trong mã agent viết</label>
            <input id="t-imports" className="ds-input ds-mono" value={imports} onChange={(e) => setImports(e.target.value)} />
            <span className="ds-help">Mã import gói khác bị từ chối ở bước kiểm tra trước khi render.</span>
          </div>
        )}
        <ErrorNote error={act.error} />
        <div className="row">
          <button className="ds-btn ds-btn--primary" type="submit" disabled={act.busy}>{isNew ? "Thêm công cụ" : "Lưu"}</button>
          {!isNew && <button className="ds-btn ds-btn--secondary" type="button" disabled={act.busy} onClick={runTest}>Render thử</button>}
        </div>
        {test != null && <pre className="ds-caption" style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(test, null, 2)}</pre>}
      </form>
    </div>
  );
}
