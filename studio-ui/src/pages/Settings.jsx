import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate, useParams } from "react-router-dom";
import { ENGINE_LABEL, STEPS, STEP_ENGINES, defaultEngine, stepCap } from "../data.js";
import { TOOL_TYPES, isToolUsable } from "../tools.js";
import { CAPABILITIES, GATEWAY, PROVIDER_STATE, UNIT, findModel, isUsable, providerState, usableModels } from "../providers.js";
import { Empty, Progress, ProviderBadge, StepChip, Switch } from "../components.jsx";
import { useStore } from "../store.jsx";

const SECTIONS = [
  ["/settings/providers", "AI model provider"],
  ["/settings/tools", "Công cụ vẽ"],
  ["/settings/defaults", "Model mặc định"],
  ["/settings/scout", "Trinh sát"],
];

export function SettingsLayout() {
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="ds-h2">Cài đặt</h1>
          <p className="ds-muted">Kết nối các nhà cung cấp model AI và chọn model dùng cho từng bước sản xuất.</p>
        </div>
      </header>
      <nav className="ds-tabs settings-nav" aria-label="Mục cài đặt">
        {SECTIONS.map(([to, label]) => (
          <NavLink key={to} to={to}>{label}</NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}

// Các bước đang dùng model này làm mặc định hoặc dự phòng
const usedBy = (defaults, modelId) =>
  Object.entries(defaults)
    .filter(([, v]) => v.model === modelId || v.fallback === modelId)
    .map(([k]) => k);

// ---------------- Danh sách provider ----------------
export function ProvidersPage() {
  const { providers } = useStore();
  const [cap, setCap] = useState("all");
  const connected = providers.filter((p) => providerState(p) === "connected").length;
  const errors = providers.filter((p) => providerState(p) === "error").length;
  const spend = providers.reduce((s, p) => s + p.spend, 0);
  const list = providers.filter((p) => cap === "all" || p.models.some((x) => x.cap === cap));

  return (
    <div className="stack settings-body">
      <div className="metrics">
        <div className="ds-card metric">
          <span className="ds-caption">Đang kết nối</span>
          <b className="ds-mono">{connected}/{providers.length}</b>
        </div>
        <div className="ds-card metric">
          <span className="ds-caption">Chi phí tháng này</span>
          <b className="ds-mono">${spend.toFixed(2)}</b>
        </div>
        <div className="ds-card metric">
          <span className="ds-caption">Provider lỗi</span>
          <b className="ds-mono" data-bad={errors > 0 || undefined}>{errors}</b>
        </div>
      </div>

      <div className="toolbar">
        <div className="ds-tabs" role="tablist" aria-label="Lọc theo loại model">
          {[["all", "Tất cả"], ...Object.entries(CAPABILITIES)].map(([k, label]) => (
            <button key={k} role="tab" aria-selected={cap === k} onClick={() => setCap(k)}>{label}</button>
          ))}
        </div>
        <Link to="/settings/providers/new" className="ds-btn ds-btn--primary ds-btn--sm">Thêm provider</Link>
      </div>

      <div className="prov-list">
        {list.map((p) => {
          const caps = [...new Set(p.models.map((x) => x.cap))];
          const enabled = p.models.filter((x) => x.enabled).length;
          return (
            <Link key={p.id} to={`/settings/providers/${p.id}`} className="ds-card ds-card--interactive prov" data-off={!p.enabled || undefined}>
              <span className="prov__logo">{p.logo}</span>
              <span className="prov__main">
                <span className="prov__name">{p.name}</span>
                <span className="ds-card__meta">
                  <span>{caps.map((c) => CAPABILITIES[c]).join(" · ")}</span>
                  <span>{enabled}/{p.models.length} model bật</span>
                  <span>{GATEWAY[p.gateway]}</span>
                  {p.keyHint && <span className="ds-mono">key ••••{p.keyHint}</span>}
                </span>
                {providerState(p) === "error" && p.lastError && <span className="prov__error">{p.lastError}</span>}
              </span>
              <span className="prov__side">
                <ProviderBadge provider={p} />
                <span className="ds-mono ds-caption">{p.limit > 0 ? `$${p.spend.toFixed(2)} / $${p.limit}` : "không giới hạn"}</span>
              </span>
            </Link>
          );
        })}
      </div>
      <p className="ds-caption" style={{ margin: 0 }}>Dữ liệu và giá trong bản mock chỉ để minh hoạ.</p>
    </div>
  );
}

// ---------------- Chi tiết một provider ----------------
// key theo pid để form (key, base URL, kết quả kiểm tra) reset khi chuyển provider
export function ProviderDetailRoute() {
  const { pid } = useParams();
  return <ProviderDetailPage key={pid} />;
}

function ProviderDetailPage() {
  const { pid } = useParams();
  const navigate = useNavigate();
  const store = useStore();
  const { providers, defaults } = store;
  const p = providers.find((x) => x.id === pid);
  const [editingKey, setEditingKey] = useState(false);
  const [key, setKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(p?.baseUrl ?? "");
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  if (!p)
    return (
      <Empty title="Không tìm thấy provider">
        <Link to="/settings/providers">Về danh sách provider</Link>
      </Empty>
    );

  const state = providerState(p);
  const showKeyInput = editingKey || (p.needsKey && !p.keyHint);
  const saveKey = (e) => {
    e.preventDefault();
    if (!key.trim()) return;
    store.saveKey(p.id, key.trim());
    setKey("");
    setEditingKey(false);
    setResult(null);
  };
  const test = async () => {
    setTesting(true);
    setResult(null);
    setResult(await store.testConnection(p.id));
    setTesting(false);
  };
  const spendPct = p.limit > 0 ? (p.spend / p.limit) * 100 : 0;

  return (
    <div className="stack settings-body">
      <Link to="/settings/providers" className="back">← AI model provider</Link>
      <header className="page-head">
        <div className="row" style={{ gap: 12 }}>
          <span className="prov__logo">{p.logo}</span>
          <div>
            <span className="ds-caption">{GATEWAY[p.gateway]}{p.custom ? " · tự thêm" : ""}</span>
            <h2 className="ds-h2">{p.name}</h2>
          </div>
        </div>
        <div className="row">
          <ProviderBadge provider={p} />
          <label className="switch-label">
            <Switch checked={p.enabled} onChange={(on) => store.setProviderEnabled(p.id, on)} label={`Bật ${p.name}`} />
            {p.enabled ? "Đang bật" : "Đang tắt"}
          </label>
        </div>
      </header>

      {!p.enabled && (
        <p className="notice">Provider đang tắt: model của nó không xuất hiện khi chọn model cho dự án, và các bước dùng nó sẽ chuyển sang model dự phòng.</p>
      )}

      <section className="ds-card panel">
        <h3 className="ds-h3">Kết nối</h3>

        {p.needsKey && (
          <div className="ds-field">
            <span className="ds-label">API key</span>
            {showKeyInput ? (
              <form className="key-form" onSubmit={saveKey}>
                <input
                  id="api-key"
                  className="ds-input ds-mono"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Dán API key mới"
                  aria-label={`API key của ${p.name}`}
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                />
                <button className="ds-btn ds-btn--primary" type="submit" disabled={!key.trim()}>Lưu key</button>
                {p.keyHint && (
                  <button className="ds-btn ds-btn--ghost" type="button" onClick={() => { setEditingKey(false); setKey(""); }}>Huỷ</button>
                )}
              </form>
            ) : (
              <div className="key-current">
                <span className="ds-mono">••••••••••••{p.keyHint}</span>
                <span className="row">
                  <button className="ds-btn ds-btn--secondary ds-btn--sm" onClick={() => setEditingKey(true)}>Thay key</button>
                  <button className="ds-btn ds-btn--danger ds-btn--sm" onClick={() => { store.removeKey(p.id); setResult(null); }}>Xoá key</button>
                </span>
              </div>
            )}
            <span className="ds-help">
              {p.gateway === "litellm"
                ? "Key được lưu trong LiteLLM; worker chỉ dùng virtual key, không thấy key gốc."
                : "Key được lưu trong Secret studio-llm-keys, chỉ worker-media đọc được."}{" "}
              Sau khi lưu, Studio chỉ hiện 4 ký tự cuối. Bản mock không lưu và không gửi key đi đâu.
            </span>
          </div>
        )}

        <div className="ds-field">
          <label className="ds-label" htmlFor="base-url">Base URL {p.custom ? "" : "(tuỳ chọn)"}</label>
          <div className="key-form">
            <input
              id="base-url"
              className="ds-input ds-mono"
              placeholder={p.custom ? "http://..." : "Để trống để dùng endpoint mặc định"}
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            />
            <button className="ds-btn ds-btn--secondary" disabled={baseUrl === p.baseUrl} onClick={() => store.setBaseUrl(p.id, baseUrl.trim())}>Lưu</button>
          </div>
          <span className="ds-help">Dùng khi đi qua proxy, hoặc khi provider tự host trong cluster.</span>
        </div>

        <div className="test-row">
          <button className="ds-btn ds-btn--secondary" onClick={test} disabled={testing}>
            {testing ? "Đang kiểm tra…" : "Kiểm tra kết nối"}
          </button>
          <span className="ds-caption" role="status">
            {result
              ? result.ok
                ? <span className="test-ok">Kết nối được · {result.latency} ms</span>
                : <span className="test-bad">{result.error}</span>
              : p.checkedAt
                ? <>Kiểm tra lần cuối lúc {p.checkedAt}{p.latency ? ` · ${p.latency} ms` : ""}{state === "error" && p.lastError ? <span className="test-bad"> · {p.lastError}</span> : ""}</>
                : "Chưa kiểm tra lần nào"}
          </span>
        </div>
      </section>

      <section className="ds-card panel">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h3 className="ds-h3">Model</h3>
          <span className="ds-caption">Chỉ model đang bật mới chọn được trong dự án và trong Model mặc định</span>
        </div>
        <div className="ds-table-wrap">
          <table className="ds-table">
            <thead>
              <tr>
                <th>Model</th>
                <th>Loại</th>
                <th className="num">Giá</th>
                <th>Đang dùng cho</th>
                <th>Bật</th>
              </tr>
            </thead>
            <tbody>
              {p.models.map((x) => {
                const steps = usedBy(defaults, x.id);
                return (
                  <tr key={x.id}>
                    <td>
                      <div className="ds-model__name">{x.name}</div>
                      <div className="ds-model__id">{x.id}</div>
                    </td>
                    <td className="ds-caption">{CAPABILITIES[x.cap]}</td>
                    <td className="num ds-caption">{x.price} {UNIT[x.cap]}</td>
                    <td>
                      <span className="row">
                        {steps.length ? steps.map((k) => <StepChip key={k} step={k} />) : <span className="ds-caption">—</span>}
                      </span>
                      {!x.enabled && steps.length > 0 && <span className="test-bad ds-caption">Model đã tắt nhưng vẫn là mặc định</span>}
                    </td>
                    <td>
                      <Switch checked={x.enabled} onChange={(on) => store.setModelEnabled(p.id, x.id, on)} label={`Bật ${x.name}`} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="ds-card panel">
        <h3 className="ds-h3">Giới hạn chi phí</h3>
        <div className="limit-row">
          <div className="ds-field">
            <label className="ds-label" htmlFor="limit">Tối đa mỗi tháng (USD)</label>
            <input
              id="limit"
              className="ds-input ds-mono"
              type="number"
              min="0"
              step="5"
              value={p.limit}
              onChange={(e) => store.setLimit(p.id, Math.max(0, Number(e.target.value) || 0))}
            />
            <span className="ds-help">0 = không giới hạn. Khi chạm giới hạn, LiteLLM chặn lệnh gọi và Studio chuyển sang model dự phòng.</span>
          </div>
          <div className="stack" style={{ gap: 8 }}>
            <span className="ds-caption">Đã dùng tháng này</span>
            <b className="ds-mono spend">${p.spend.toFixed(2)}{p.limit > 0 ? ` / $${p.limit}` : ""}</b>
            {p.limit > 0 && <Progress value={spendPct} />}
          </div>
        </div>
      </section>

      {p.custom && (
        <section className="ds-card panel danger-zone">
          <h3 className="ds-h3">Xoá provider</h3>
          <p className="ds-muted" style={{ margin: 0 }}>Các bước đang dùng model của provider này sẽ mất model mặc định.</p>
          <div className="row">
            {confirmRemove ? (
              <>
                <button className="ds-btn ds-btn--danger" onClick={() => { store.removeProvider(p.id); navigate("/settings/providers"); }}>Xác nhận xoá {p.name}</button>
                <button className="ds-btn ds-btn--ghost" onClick={() => setConfirmRemove(false)}>Huỷ</button>
              </>
            ) : (
              <button className="ds-btn ds-btn--danger" onClick={() => setConfirmRemove(true)}>Xoá provider</button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

// ---------------- Thêm provider tự cấu hình ----------------
export function NewProviderPage() {
  const { addProvider } = useStore();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [cap, setCap] = useState("text");
  const [baseUrl, setBaseUrl] = useState("");
  const [key, setKey] = useState("");
  const [models, setModels] = useState("");
  const modelIds = models.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
  const valid = name.trim() && baseUrl.trim() && modelIds.length > 0;

  const submit = (e) => {
    e.preventDefault();
    if (!valid) return;
    const id = addProvider({ name: name.trim(), cap, baseUrl: baseUrl.trim(), key: key.trim(), modelIds });
    navigate(`/settings/providers/${id}`);
  };

  return (
    <form className="stack settings-body" onSubmit={submit}>
      <Link to="/settings/providers" className="back">← AI model provider</Link>
      <h2 className="ds-h2">Thêm provider</h2>
      <p className="ds-muted" style={{ margin: 0 }}>
        Cho endpoint tương thích OpenAI (vLLM, Ollama, một cổng LiteLLM khác) hoặc dịch vụ ảnh/video tự host như ComfyUI.
      </p>
      <section className="ds-card panel">
        <div className="form-grid">
          <div className="ds-field">
            <label className="ds-label" htmlFor="np-name">Tên</label>
            <input id="np-name" className="ds-input" placeholder="Ví dụ: vLLM nội bộ" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="ds-field">
            <label className="ds-label" htmlFor="np-cap">Loại model</label>
            <select id="np-cap" className="ds-select" value={cap} onChange={(e) => setCap(e.target.value)}>
              {Object.entries(CAPABILITIES).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
          </div>
          <div className="ds-field">
            <label className="ds-label" htmlFor="np-url">Base URL</label>
            <input id="np-url" className="ds-input ds-mono" placeholder="http://vllm.studio-infra:8000/v1" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
          </div>
          <div className="ds-field">
            <label className="ds-label" htmlFor="np-key">API key (nếu có)</label>
            <input id="np-key" className="ds-input ds-mono" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
          </div>
        </div>
        <div className="ds-field">
          <label className="ds-label" htmlFor="np-models">Model</label>
          <textarea id="np-models" className="ds-textarea ds-mono" rows={2} placeholder="qwen3-32b, llama-4-scout" value={models} onChange={(e) => setModels(e.target.value)} />
          <span className="ds-help">Cách nhau bằng dấu phẩy hoặc xuống dòng. {modelIds.length > 0 && `${modelIds.length} model.`}</span>
        </div>
        <div className="row">
          <button className="ds-btn ds-btn--primary" type="submit" disabled={!valid}>Thêm provider</button>
          <Link to="/settings/providers" className="ds-btn ds-btn--ghost">Huỷ</Link>
        </div>
      </section>
    </form>
  );
}

// ---------------- Model mặc định theo bước ----------------
function ModelSelect({ id, cap, value, onChange, allowEmpty, providers }) {
  const models = usableModels(providers, cap);
  const groups = [...new Set(models.map((x) => x.provider.name))];
  const current = value ? findModel(providers, value) : null;
  const unusable = value && !models.some((x) => x.id === value);
  return (
    <select id={id} className="ds-select" value={value || ""} onChange={(e) => onChange(e.target.value)} data-bad={unusable || undefined}>
      <option value="">{allowEmpty ? "Không dùng" : "Chọn model"}</option>
      {unusable && <option value={value}>{current?.name ?? value} (không dùng được)</option>}
      {groups.map((g) => (
        <optgroup key={g} label={g}>
          {models.filter((x) => x.provider.name === g).map((x) => (
            <option key={x.id} value={x.id}>{x.name}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

function modelProblem(providers, id) {
  if (!id) return null;
  const m = findModel(providers, id);
  if (!m) return "Model không còn tồn tại";
  if (!isUsable(m.provider)) return `${m.provider.name}: ${PROVIDER_STATE[providerState(m.provider)].label.toLowerCase()}`;
  if (!m.enabled) return "Model đang tắt";
  return null;
}

export function EngineSwitch({ stepKey, value, onChange, label }) {
  const engines = STEP_ENGINES[stepKey];
  if (!engines || engines.length < 2) return <span className="ds-caption">{ENGINE_LABEL[engines?.[0] ?? "ai"]}</span>;
  return (
    <div className="ds-segmented" role="group" aria-label={label}>
      {engines.map((e) => (
        <button key={e} type="button" aria-pressed={value === e} onClick={() => value !== e && onChange(e)}>{ENGINE_LABEL[e]}</button>
      ))}
    </div>
  );
}

export function ToolSelect({ id, value, onChange, tools }) {
  const current = tools.find((t) => t.id === value);
  const bad = value && (!current || !isToolUsable(current));
  return (
    <select id={id} className="ds-select" value={value || ""} onChange={(e) => onChange(e.target.value)} data-bad={bad || undefined} aria-label="Instance công cụ vẽ">
      <option value="">Chọn instance</option>
      {tools.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name} · {TOOL_TYPES[t.type]}{isToolUsable(t) ? "" : " (không dùng được)"}
        </option>
      ))}
    </select>
  );
}

export function DefaultsPage() {
  const { providers, defaults, setDefault, tools } = useStore();
  return (
    <div className="stack settings-body">
      <p className="ds-muted" style={{ margin: 0 }}>
        Cách làm và model được gán cho bước khi tạo dự án mới. Ở chế độ Code (Remotion), model là LLM viết component React/SVG và instance là nơi render.
        Khi model chính lỗi hoặc vượt giới hạn chi phí, Studio chuyển sang model dự phòng. Từng dự án vẫn đổi được riêng.
      </p>
      <div className="ds-table-wrap">
        <table className="ds-table defaults-table">
          <thead>
            <tr>
              <th>Bước</th>
              <th>Cách làm</th>
              <th>Model chính</th>
              <th>Dự phòng</th>
            </tr>
          </thead>
          <tbody>
            {STEPS.map(({ key }) => {
              const d = defaults[key] ?? { engine: defaultEngine(key), model: "", fallback: "" };
              const engine = d.engine ?? defaultEngine(key);
              const cap = stepCap(key, engine);
              const tool = tools.find((t) => t.id === d.tool);
              const problems = [
                ["Model chính", modelProblem(providers, d.model)],
                ["Dự phòng", modelProblem(providers, d.fallback)],
              ].filter(([, v]) => v);
              return (
                <tr key={key}>
                  <td><StepChip step={key} /></td>
                  <td>
                    <div className="engine-cell">
                      <EngineSwitch stepKey={key} value={engine} onChange={(v) => setDefault(key, "engine", v)} label={`Cách làm của ${key}`} />
                      {engine === "code" ? (
                        <>
                          <ToolSelect id={`tool-${key}`} value={d.tool} tools={tools} onChange={(v) => setDefault(key, "tool", v)} />
                          {!d.tool && <span className="test-bad ds-caption">Chưa chọn instance</span>}
                          {tool && !isToolUsable(tool) && <span className="test-bad ds-caption">Instance {tool.enabled ? "đang lỗi" : "đang tắt"}</span>}
                        </>
                      ) : (
                        <span className="ds-caption">{CAPABILITIES[cap]}</span>
                      )}
                    </div>
                  </td>
                  {cap ? (
                    <>
                      <td>
                        <ModelSelect id={`def-${key}`} cap={cap} value={d.model} providers={providers} onChange={(v) => setDefault(key, "model", v)} />
                        {!d.model && <span className="test-bad ds-caption">Chưa chọn model</span>}
                      </td>
                      <td>
                        <ModelSelect id={`fb-${key}`} cap={cap} value={d.fallback} providers={providers} allowEmpty onChange={(v) => setDefault(key, "fallback", v)} />
                        {problems.map(([label, msg]) => (
                          <span key={label} className="test-bad ds-caption">{label}: {msg}</span>
                        ))}
                      </td>
                    </>
                  ) : (
                    <td colSpan={2} className="ds-caption">Không gọi model AI (dựng bằng Remotion/FFmpeg)</td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="ds-caption" style={{ margin: 0 }}>
        Danh sách chỉ gồm model đang bật của provider đang bật và đã có key. <Link to="/settings/providers">Quản lý provider</Link>
      </p>
    </div>
  );
}

export const settingsErrorCount = (providers) => providers.filter((p) => providerState(p) === "error").length;
