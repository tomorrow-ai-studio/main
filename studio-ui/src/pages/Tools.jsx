import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { StatusBadge, StepChip, Switch, Empty } from "../components.jsx";
import { RUNTIMES, TOOL_STATE, TOOL_TYPES, toolState } from "../tools.js";
import { useStore } from "../store.jsx";

export function ToolBadge({ tool }) {
  const s = TOOL_STATE[toolState(tool)];
  return <StatusBadge status={s.badge}>{s.label}</StatusBadge>;
}

const usedByTool = (defaults, projects, tid) => ({
  steps: Object.entries(defaults).filter(([, v]) => v.engine === "code" && v.tool === tid).map(([k]) => k),
  projects: projects.filter((p) => p.status !== "cancelled" && p.tasks.some((t) => t.engine === "code" && (t.tool ?? "remotion-k8s") === tid)).length,
});

// ---------------- Danh sách instance ----------------
export function ToolsPage() {
  const { tools } = useStore();
  const online = tools.filter((t) => ["online", "busy"].includes(toolState(t))).length;
  const running = tools.reduce((s, t) => s + (t.enabled ? t.running : 0), 0);
  const queued = tools.reduce((s, t) => s + (t.enabled ? t.queued : 0), 0);

  return (
    <div className="stack settings-body">
      <p className="ds-muted" style={{ margin: 0 }}>
        Nơi chạy code vẽ do agent viết (chế độ code của Nhân vật, Bối cảnh, Quay shot, Dựng). Code chỉ chạy trong các instance này: không có mạng, giới hạn CPU, RAM, thời gian, và chỉ import được thư viện cho phép.
      </p>
      <div className="metrics">
        <div className="ds-card metric"><span className="ds-caption">Instance sẵn sàng</span><b className="ds-mono">{online}/{tools.length}</b></div>
        <div className="ds-card metric"><span className="ds-caption">Đang render</span><b className="ds-mono">{running}</b></div>
        <div className="ds-card metric"><span className="ds-caption">Đang chờ</span><b className="ds-mono">{queued}</b></div>
      </div>
      <div className="toolbar">
        <span className="ds-caption">{tools.length} instance</span>
        <Link to="/settings/tools/new" className="ds-btn ds-btn--primary ds-btn--sm">Thêm instance</Link>
      </div>
      <div className="prov-list">
        {tools.map((t) => (
          <Link key={t.id} to={`/settings/tools/${t.id}`} className="ds-card ds-card--interactive prov" data-off={!t.enabled || undefined}>
            <span className="prov__logo">{TOOL_TYPES[t.type].slice(0, 2)}</span>
            <span className="prov__main">
              <span className="prov__name">{t.name}</span>
              <span className="ds-card__meta">
                <span>{TOOL_TYPES[t.type]}</span>
                <span>{RUNTIMES[t.runtime]}</span>
                <span className="ds-mono">{t.concurrency} song song · {t.cpu} CPU · {t.memory}{t.gpu ? " · GPU" : ""}</span>
              </span>
              {toolState(t) === "error" && t.lastError && <span className="prov__error">{t.lastError}</span>}
            </span>
            <span className="prov__side">
              <ToolBadge tool={t} />
              <span className="ds-mono ds-caption">{t.enabled ? `${t.running} chạy · ${t.queued} chờ` : "—"}</span>
            </span>
          </Link>
        ))}
      </div>
      <p className="ds-caption" style={{ margin: 0 }}>Dữ liệu trong bản mock chỉ để minh hoạ.</p>
    </div>
  );
}

// ---------------- Form dùng chung cho thêm/sửa ----------------
function ToolForm({ value, onChange }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.type === "number" ? Math.max(1, Number(e.target.value) || 1) : e.target.value });
  return (
    <div className="form-grid">
      <div className="ds-field">
        <label className="ds-label" htmlFor="t-name">Tên</label>
        <input id="t-name" className="ds-input" value={value.name} onChange={set("name")} placeholder="Ví dụ: Remotion · máy render 2" />
      </div>
      <div className="ds-field">
        <label className="ds-label" htmlFor="t-type">Công cụ</label>
        <select id="t-type" className="ds-select" value={value.type} onChange={set("type")}>
          {Object.entries(TOOL_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <div className="ds-field">
        <label className="ds-label" htmlFor="t-runtime">Chạy ở đâu</label>
        <select id="t-runtime" className="ds-select" value={value.runtime} onChange={set("runtime")}>
          {Object.entries(RUNTIMES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {value.runtime === "server" ? (
        <div className="ds-field">
          <label className="ds-label" htmlFor="t-endpoint">Endpoint</label>
          <input id="t-endpoint" className="ds-input ds-mono" value={value.endpoint} onChange={set("endpoint")} placeholder="http://render-2.studio-render:9000" />
        </div>
      ) : (
        <div className="ds-field">
          <label className="ds-label" htmlFor="t-node">Node selector (tuỳ chọn)</label>
          <input id="t-node" className="ds-input ds-mono" value={value.nodeSelector} onChange={set("nodeSelector")} placeholder="gpu=true" />
        </div>
      )}
      <div className="ds-field">
        <label className="ds-label" htmlFor="t-conc">Số job song song</label>
        <input id="t-conc" className="ds-input ds-mono" type="number" min="1" value={value.concurrency} onChange={set("concurrency")} />
      </div>
      <div className="ds-field">
        <label className="ds-label" htmlFor="t-timeout">Thời gian tối đa mỗi job (phút)</label>
        <input id="t-timeout" className="ds-input ds-mono" type="number" min="1" value={value.timeoutMin} onChange={set("timeoutMin")} />
      </div>
      <div className="ds-field">
        <label className="ds-label" htmlFor="t-cpu">CPU mỗi job</label>
        <input id="t-cpu" className="ds-input ds-mono" value={value.cpu} onChange={set("cpu")} />
      </div>
      <div className="ds-field">
        <label className="ds-label" htmlFor="t-mem">RAM mỗi job</label>
        <input id="t-mem" className="ds-input ds-mono" value={value.memory} onChange={set("memory")} />
      </div>
      <label className="switch-label">
        <Switch checked={value.gpu} onChange={(gpu) => onChange({ ...value, gpu })} label="Dùng GPU" />
        Dùng GPU
      </label>
      <div className="ds-field" style={{ gridColumn: "1 / -1" }}>
        <label className="ds-label" htmlFor="t-pkg">Thư viện được phép import</label>
        <textarea
          id="t-pkg"
          className="ds-textarea ds-mono"
          rows={2}
          value={value.packagesText}
          onChange={(e) => onChange({ ...value, packagesText: e.target.value })}
        />
        <span className="ds-help">Cách nhau bằng dấu phẩy. Code import thư viện ngoài danh sách sẽ bị chặn ở bước typecheck, trước khi render.</span>
      </div>
    </div>
  );
}

const toForm = (t) => ({ ...t, packagesText: t.packages.join(", ") });
const fromForm = (f) => {
  const { packagesText, ...rest } = f;
  return { ...rest, name: rest.name.trim(), endpoint: rest.endpoint.trim(), packages: packagesText.split(/[\s,]+/).filter(Boolean) };
};

const EMPTY = {
  name: "", type: "remotion", runtime: "k8s-job", endpoint: "", nodeSelector: "", gpu: false,
  concurrency: 2, cpu: "2", memory: "4Gi", timeoutMin: 20,
  packagesText: "react, remotion, @remotion/shapes, @remotion/paths, @remotion/noise, @studio/rig",
};

export function NewToolPage() {
  const { addTool } = useStore();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const valid = form.name.trim() && (form.runtime !== "server" || form.endpoint.trim());
  const submit = (e) => {
    e.preventDefault();
    if (valid) navigate(`/settings/tools/${addTool(fromForm(form))}`);
  };
  return (
    <form className="stack settings-body" onSubmit={submit}>
      <Link to="/settings/tools" className="back">← Công cụ vẽ</Link>
      <h2 className="ds-h2">Thêm instance</h2>
      <section className="ds-card panel">
        <ToolForm value={form} onChange={setForm} />
        <div className="row">
          <button className="ds-btn ds-btn--primary" type="submit" disabled={!valid}>Thêm instance</button>
          <Link to="/settings/tools" className="ds-btn ds-btn--ghost">Huỷ</Link>
        </div>
      </section>
    </form>
  );
}

// ---------------- Chi tiết instance ----------------
export function ToolDetailRoute() {
  const { tid } = useParams();
  return <ToolDetailPage key={tid} />;
}

function ToolDetailPage() {
  const { tid } = useParams();
  const navigate = useNavigate();
  const { tools, defaults, projects, patchTool, testTool, removeTool } = useStore();
  const t = tools.find((x) => x.id === tid);
  const [form, setForm] = useState(t ? toForm(t) : EMPTY);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);
  const [confirm, setConfirm] = useState(false);
  if (!t)
    return (
      <Empty title="Không tìm thấy instance">
        <Link to="/settings/tools">Về danh sách công cụ</Link>
      </Empty>
    );

  const used = usedByTool(defaults, projects, t.id);
  const dirty = JSON.stringify(fromForm(form)) !== JSON.stringify(fromForm(toForm(t)));
  const save = () => patchTool(t.id, { ...fromForm(form), status: "unchecked", lastError: null, simulateError: null });
  const test = async () => {
    setTesting(true);
    setResult(null);
    setResult(await testTool(t.id));
    setTesting(false);
  };

  return (
    <div className="stack settings-body">
      <Link to="/settings/tools" className="back">← Công cụ vẽ</Link>
      <header className="page-head">
        <div className="row" style={{ gap: 12 }}>
          <span className="prov__logo">{TOOL_TYPES[t.type].slice(0, 2)}</span>
          <div>
            <span className="ds-caption">{TOOL_TYPES[t.type]} · {RUNTIMES[t.runtime]}</span>
            <h2 className="ds-h2">{t.name}</h2>
          </div>
        </div>
        <div className="row">
          <ToolBadge tool={t} />
          <label className="switch-label">
            <Switch checked={t.enabled} onChange={(enabled) => patchTool(t.id, { enabled })} label={`Bật ${t.name}`} />
            {t.enabled ? "Đang bật" : "Đang tắt"}
          </label>
        </div>
      </header>

      {!t.enabled && (used.steps.length > 0 || used.projects > 0) && (
        <p className="notice">Instance đang tắt nhưng vẫn được chọn cho {used.steps.length} bước mặc định và {used.projects} dự án. Job mới sẽ chuyển sang instance khác cùng loại.</p>
      )}

      <div className="metrics">
        <div className="ds-card metric"><span className="ds-caption">Đang render</span><b className="ds-mono">{t.enabled ? t.running : 0}/{t.concurrency}</b></div>
        <div className="ds-card metric"><span className="ds-caption">Đang chờ</span><b className="ds-mono">{t.enabled ? t.queued : 0}</b></div>
        <div className="ds-card metric"><span className="ds-caption">Render thử gần nhất</span><b className="ds-mono">{t.renderMs ? `${(t.renderMs / 1000).toFixed(1)} s` : "—"}</b></div>
      </div>

      <section className="ds-card panel">
        <h3 className="ds-h3">Kiểm tra</h3>
        <div className="test-row">
          <button className="ds-btn ds-btn--secondary" onClick={test} disabled={testing}>{testing ? "Đang render thử…" : "Render thử 1 khung hình"}</button>
          <span className="ds-caption" role="status">
            {result
              ? result.ok
                ? <span className="test-ok">Render được · {(result.renderMs / 1000).toFixed(1)} s</span>
                : <span className="test-bad">{result.error}</span>
              : t.checkedAt
                ? <>Kiểm tra lần cuối lúc {t.checkedAt}{toolState(t) === "error" && t.lastError ? <span className="test-bad"> · {t.lastError}</span> : ""}</>
                : "Chưa kiểm tra lần nào"}
          </span>
        </div>
        <span className="ds-help">Chạy một composition mẫu có sẵn (không phải code của agent) để kiểm tra instance hoạt động.</span>
      </section>

      <section className="ds-card panel">
        <h3 className="ds-h3">Cấu hình</h3>
        <ToolForm value={form} onChange={setForm} />
        <div className="row">
          <button className="ds-btn ds-btn--primary" disabled={!dirty || !form.name.trim()} onClick={save}>Lưu cấu hình</button>
          {dirty && <button className="ds-btn ds-btn--ghost" onClick={() => setForm(toForm(t))}>Bỏ thay đổi</button>}
          {dirty && <span className="ds-caption">Sau khi lưu, instance cần được kiểm tra lại.</span>}
        </div>
      </section>

      <section className="ds-card panel">
        <h3 className="ds-h3">Đang dùng cho</h3>
        <div className="row">
          {used.steps.length ? used.steps.map((k) => <StepChip key={k} step={k} />) : <span className="ds-caption">Không bước mặc định nào</span>}
          <span className="ds-caption">· {used.projects} dự án đang chạy</span>
        </div>
        <Link to="/settings/defaults" className="ds-caption">Đổi trong Model mặc định</Link>
      </section>

      <section className="ds-card panel danger-zone">
        <h3 className="ds-h3">Xoá instance</h3>
        <p className="ds-muted" style={{ margin: 0 }}>Các bước mặc định đang dùng instance này sẽ phải chọn lại.</p>
        <div className="row">
          {confirm ? (
            <>
              <button className="ds-btn ds-btn--danger" onClick={() => { removeTool(t.id); navigate("/settings/tools"); }}>Xác nhận xoá {t.name}</button>
              <button className="ds-btn ds-btn--ghost" onClick={() => setConfirm(false)}>Huỷ</button>
            </>
          ) : (
            <button className="ds-btn ds-btn--danger" onClick={() => setConfirm(true)}>Xoá instance</button>
          )}
        </div>
      </section>
    </div>
  );
}
