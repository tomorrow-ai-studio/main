import { Empty, ErrorNote, Metric, StatusBadge, Switch, api, useAction, useApi, usd } from "@studio/web";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { SettingsHead } from "../head";
import { CAPS, PROVIDER_KINDS, type Cap, type CostRow, type Model, type Provider, type StepDefault } from "../types";

const STATE = { ok: { label: "Đang kết nối", badge: "approved" }, error: { label: "Lỗi", badge: "failed" }, unknown: { label: "Chưa kiểm tra", badge: "draft" } } as const;

function ProviderBadge({ p }: { p: Provider }) {
  if (!p.enabled) return <StatusBadge status="cancelled">Đang tắt</StatusBadge>;
  if (!p.keyHint && p.kind !== "ollama") return <StatusBadge status="awaiting">Chưa có key</StatusBadge>;
  const s = STATE[p.status];
  return <StatusBadge status={s.badge}>{s.label}</StatusBadge>;
}

/** Thân body gửi lên server: chỉ các trường schema Provider nhận. */
const body = (p: Provider, patch: Partial<Provider> & { apiKey?: string } = {}) => {
  const x = { ...p, ...patch };
  return { name: x.name, kind: x.kind, baseUrl: x.baseUrl || null, secretRef: x.secretRef, enabled: x.enabled, spendLimitUsd: x.spendLimitUsd, ...(patch.apiKey ? { apiKey: patch.apiKey } : {}) };
};

export function ProvidersPage() {
  const providers = useApi<Provider[]>("/ai/api/providers");
  const models = useApi<Model[]>("/ai/api/models");
  const costs = useApi<CostRow[]>("/ai/api/costs?group_by=provider");
  const [cap, setCap] = useState<Cap | "all">("all");
  const list = (providers.data ?? []).filter((p) => cap === "all" || (models.data ?? []).some((m) => m.providerId === p.id && m.cap === cap));
  const spendOf = (id: string) => (costs.data ?? []).find((c) => c.key === id)?.usd ?? 0;
  const connected = (providers.data ?? []).filter((p) => p.enabled && p.status === "ok").length;
  const errors = (providers.data ?? []).filter((p) => p.enabled && p.status === "error").length;

  return (
    <div className="page">
      <SettingsHead title="AI model provider">Kết nối các nhà cung cấp model qua LiteLLM. Key nằm trong Secret của module AI, Studio chỉ hiện 4 ký tự cuối.</SettingsHead>
      <ErrorNote error={providers.error} />
      <div className="stack settings-body">
        <div className="metrics">
          <Metric label="Đang kết nối" value={`${connected}/${providers.data?.length ?? 0}`} />
          <Metric label="Chi phí (tổng)" value={usd((costs.data ?? []).reduce((s, c) => s + c.usd, 0))} />
          <Metric label="Provider lỗi" value={errors} bad={errors > 0} />
        </div>
        <div className="toolbar">
          <div className="ds-tabs" role="tablist" aria-label="Lọc theo loại model">
            {([["all", "Tất cả"], ...Object.entries(CAPS)] as [Cap | "all", string][]).map(([k, label]) => (
              <button key={k} role="tab" aria-selected={cap === k} onClick={() => setCap(k)}>{label}</button>
            ))}
          </div>
          <Link to="/providers/new" className="ds-btn ds-btn--primary ds-btn--sm">Thêm provider</Link>
        </div>
        {list.length === 0 ? <Empty title={providers.loading ? "Đang tải…" : "Chưa có provider nào"}>Thêm provider để agent gọi được model.</Empty> : (
          <div className="prov-list">
            {list.map((p) => {
              const ms = (models.data ?? []).filter((m) => m.providerId === p.id);
              const caps = [...new Set(ms.map((m) => m.cap))];
              return (
                <Link key={p.id} to={`/providers/${p.id}`} className="ds-card ds-card--interactive prov" data-off={!p.enabled || undefined}>
                  <span className="prov__logo">{p.name.slice(0, 2)}</span>
                  <span className="prov__main">
                    <span className="prov__name">{p.name}</span>
                    <span className="ds-card__meta">
                      <span>{caps.map((c) => CAPS[c]).join(" · ") || "chưa có model"}</span>
                      <span>{ms.filter((m) => m.enabled).length}/{ms.length} model bật</span>
                      <span className="ds-mono">{p.kind}</span>
                      {p.keyHint && <span className="ds-mono">key ••••{p.keyHint}</span>}
                    </span>
                    {p.status === "error" && p.lastError && <span className="prov__error">{p.lastError}</span>}
                  </span>
                  <span className="prov__side">
                    <ProviderBadge p={p} />
                    <span className="ds-mono ds-caption">{p.spendLimitUsd ? `${usd(spendOf(p.id))} / $${p.spendLimitUsd}` : "không giới hạn"}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function NewProviderPage({ onChange }: { onChange: () => Promise<void> }) {
  const navigate = useNavigate();
  const act = useAction();
  const [name, setName] = useState("");
  const [kind, setKind] = useState(PROVIDER_KINDS[0]!);
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const secretRef = `${kind}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`.replace(/-+$/, "");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void act.run(async () => {
      const row = await api<Provider>("/ai/api/providers", { method: "POST", json: { name: name.trim(), kind, baseUrl: baseUrl.trim() || null, secretRef, enabled: true, spendLimitUsd: null, ...(apiKey ? { apiKey } : {}) } });
      await onChange();
      navigate(`/providers/${row.id}`);
    });
  };
  return (
    <div className="page">
      <Link to="/providers" className="back">← AI model provider</Link>
      <SettingsHead title="Thêm provider" />
      <form className="ds-card panel" onSubmit={submit}>
        <div className="brief-grid">
          <div className="ds-field">
            <label className="ds-label" htmlFor="np-name">Tên hiển thị</label>
            <input id="np-name" className="ds-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Anthropic" autoFocus />
          </div>
          <div className="ds-field">
            <label className="ds-label" htmlFor="np-kind">Loại (tiền tố model trong LiteLLM)</label>
            <select id="np-kind" className="ds-select" value={kind} onChange={(e) => setKind(e.target.value)}>
              {PROVIDER_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </div>
          <div className="ds-field">
            <label className="ds-label" htmlFor="np-url">Base URL (tuỳ chọn)</label>
            <input id="np-url" className="ds-input ds-mono" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="Để trống: endpoint mặc định" />
          </div>
          <div className="ds-field">
            <label className="ds-label" htmlFor="np-key">API key</label>
            <input id="np-key" className="ds-input ds-mono" type="password" autoComplete="off" spellCheck={false} value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Dán API key" />
            <span className="ds-help">Gửi một lần, ghi vào Secret <span className="ds-mono">{secretRef || "…"}</span>; không đọc lại được.</span>
          </div>
        </div>
        <ErrorNote error={act.error} />
        <div className="row">
          <button className="ds-btn ds-btn--primary" type="submit" disabled={!name.trim() || act.busy}>Thêm provider</button>
          <Link className="ds-btn ds-btn--ghost" to="/providers">Huỷ</Link>
        </div>
      </form>
    </div>
  );
}

export function ProviderDetailPage({ onChange }: { onChange: () => Promise<void> }) {
  const { pid } = useParams();
  const providers = useApi<Provider[]>("/ai/api/providers");
  const models = useApi<Model[]>("/ai/api/models");
  const defaults = useApi<StepDefault[]>("/ai/api/defaults");
  const act = useAction();
  const [key, setKey] = useState("");
  const [editingKey, setEditingKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState("");
  const [limit, setLimit] = useState("");
  const [test, setTest] = useState<{ ok: boolean; latencyMs?: number; error?: string } | null>(null);
  const p = providers.data?.find((x) => x.id === pid);
  useEffect(() => { if (p) { setBaseUrl(p.baseUrl ?? ""); setLimit(p.spendLimitUsd?.toString() ?? ""); } }, [p?.id, p?.baseUrl, p?.spendLimitUsd]);
  if (!p) return providers.loading || !providers.data ? <Empty title="Đang tải…" /> : <Empty title="Không tìm thấy provider"><Link to="/providers">Về danh sách provider</Link></Empty>;

  const save = (patch: Partial<Provider> & { apiKey?: string }) => act.run(async () => {
    await api(`/ai/api/providers/${p.id}`, { method: "PUT", json: body(p, patch) });
    await Promise.all([providers.reload(), onChange()]);
  });
  const runTest = () => act.run(async () => {
    setTest(null);
    setTest(await api(`/ai/api/providers/${p.id}/test`, { method: "POST" }));
    await providers.reload();
  });
  const mine = (models.data ?? []).filter((m) => m.providerId === p.id);
  const usedBy = (id: string) => (defaults.data ?? []).filter((d) => d.model === id || d.fallback === id).map((d) => d.step);
  const toggleModel = (m: Model, enabled: boolean) => act.run(async () => {
    const { id, providerId, name, cap, priceIn, priceOut } = m;
    await api(`/ai/api/models/${encodeURIComponent(m.id)}`, { method: "PUT", json: { id, providerId, name, cap, priceIn, priceOut, enabled } });
    await models.reload();
  });

  return (
    <div className="page">
      <Link to="/providers" className="back">← AI model provider</Link>
      <header className="page-head">
        <div className="row" style={{ gap: 12 }}>
          <span className="prov__logo">{p.name.slice(0, 2)}</span>
          <div><span className="ds-caption ds-mono">{p.kind} · Secret {p.secretRef}</span><h2 className="ds-h2">{p.name}</h2></div>
        </div>
        <div className="row">
          <ProviderBadge p={p} />
          <label className="switch-label"><Switch checked={p.enabled} onChange={(on) => save({ enabled: on })} label={`Bật ${p.name}`} />{p.enabled ? "Đang bật" : "Đang tắt"}</label>
        </div>
      </header>
      <ErrorNote error={act.error} />
      {!p.enabled && <p className="notice">Provider đang tắt: model của nó không xuất hiện khi chọn model, và các bước dùng nó chuyển sang model dự phòng.</p>}

      <div className="stack settings-body">
        <section className="ds-card panel">
          <h3 className="ds-h3">Kết nối</h3>
          <div className="ds-field">
            <span className="ds-label">API key</span>
            {editingKey || !p.keyHint ? (
              <form className="key-form" onSubmit={(e) => { e.preventDefault(); if (key.trim()) void save({ apiKey: key.trim() }).then(() => { setKey(""); setEditingKey(false); }); }}>
                <input className="ds-input ds-mono" type="password" autoComplete="off" spellCheck={false} placeholder="Dán API key mới" aria-label={`API key của ${p.name}`} value={key} onChange={(e) => setKey(e.target.value)} />
                <button className="ds-btn ds-btn--primary" type="submit" disabled={!key.trim() || act.busy}>Lưu key</button>
                {p.keyHint && <button className="ds-btn ds-btn--ghost" type="button" onClick={() => { setEditingKey(false); setKey(""); }}>Huỷ</button>}
              </form>
            ) : (
              <div className="key-current">
                <span className="ds-mono">••••••••••••{p.keyHint}</span>
                <button className="ds-btn ds-btn--secondary ds-btn--sm" onClick={() => setEditingKey(true)}>Thay key</button>
              </div>
            )}
            <span className="ds-help">Key ghi vào Secret của module AI và nạp vào LiteLLM; agent chỉ dùng virtual key, không thấy key gốc.</span>
          </div>
          <div className="ds-field">
            <label className="ds-label" htmlFor="base-url">Base URL (tuỳ chọn)</label>
            <div className="key-form">
              <input id="base-url" className="ds-input ds-mono" placeholder="Để trống để dùng endpoint mặc định" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
              <button className="ds-btn ds-btn--secondary" disabled={baseUrl === (p.baseUrl ?? "") || act.busy} onClick={() => save({ baseUrl: baseUrl.trim() || null })}>Lưu</button>
            </div>
          </div>
          <div className="ds-field">
            <label className="ds-label" htmlFor="limit">Giới hạn chi phí (USD, để trống: không giới hạn)</label>
            <div className="key-form">
              <input id="limit" type="number" min={0} className="ds-input ds-mono" value={limit} onChange={(e) => setLimit(e.target.value)} />
              <button className="ds-btn ds-btn--secondary" disabled={limit === (p.spendLimitUsd?.toString() ?? "") || act.busy} onClick={() => save({ spendLimitUsd: limit ? Number(limit) : null })}>Lưu</button>
            </div>
          </div>
          <div className="test-row">
            <button className="ds-btn ds-btn--secondary" onClick={runTest} disabled={act.busy}>{act.busy ? "Đang kiểm tra…" : "Kiểm tra kết nối"}</button>
            <span className="ds-caption" role="status">
              {test ? (test.ok ? <span className="test-ok">Kết nối được{test.latencyMs ? ` · ${test.latencyMs} ms` : ""}</span> : <span className="test-bad">{test.error ?? "Lỗi"}</span>)
                : p.lastError ? <span className="test-bad">{p.lastError}</span> : "Bấm để gọi thử một model của provider qua LiteLLM."}
            </span>
          </div>
        </section>

        <section className="ds-card panel">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h3 className="ds-h3">Model</h3>
            <span className="ds-caption">Chỉ model đang bật mới chọn được trong dự án và Model mặc định</span>
          </div>
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead><tr><th>Model</th><th>Loại</th><th className="num">Giá vào / ra</th><th>Đang dùng cho</th><th>Bật</th></tr></thead>
              <tbody>
                {mine.map((m) => (
                  <tr key={m.id}>
                    <td><b>{m.name}</b><div className="ds-caption ds-mono">{m.id}</div></td>
                    <td>{CAPS[m.cap]}</td>
                    <td className="num ds-mono">{m.priceIn ?? "—"} / {m.priceOut ?? "—"}</td>
                    <td className="ds-caption">{usedBy(m.id).join(", ") || "—"}</td>
                    <td><Switch checked={m.enabled} onChange={(v) => toggleModel(m, v)} label={`Bật ${m.name}`} /></td>
                  </tr>
                ))}
                {mine.length === 0 && <tr><td colSpan={5} className="ds-caption">Chưa có model nào.</td></tr>}
              </tbody>
            </table>
          </div>
          <AddModelForm providerId={p.id} kind={p.kind} onAdded={models.reload} />
        </section>
      </div>
    </div>
  );
}

function AddModelForm({ providerId, kind, onAdded }: { providerId: string; kind: string; onAdded: () => Promise<void> }) {
  const act = useAction();
  const [id, setId] = useState(`${kind}/`);
  const [name, setName] = useState("");
  const [cap, setCap] = useState<Cap>("text");
  const [priceIn, setPriceIn] = useState("");
  const [priceOut, setPriceOut] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void act.run(async () => {
      await api("/ai/api/models", { method: "POST", json: { id: id.trim(), providerId, name: name.trim() || id.trim(), cap, priceIn: priceIn ? Number(priceIn) : null, priceOut: priceOut ? Number(priceOut) : null, enabled: true } });
      setId(`${kind}/`); setName(""); setPriceIn(""); setPriceOut("");
      await onAdded();
    });
  };
  return (
    <form className="scout-grid" onSubmit={submit} aria-label="Thêm model">
      <div className="ds-field"><label className="ds-label" htmlFor="m-id">Model ID</label><input id="m-id" className="ds-input ds-mono" value={id} onChange={(e) => setId(e.target.value)} placeholder="anthropic/claude-sonnet-5-5" /></div>
      <div className="ds-field"><label className="ds-label" htmlFor="m-name">Tên</label><input id="m-name" className="ds-input" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="ds-field">
        <label className="ds-label" htmlFor="m-cap">Loại</label>
        <select id="m-cap" className="ds-select" value={cap} onChange={(e) => setCap(e.target.value as Cap)}>{Object.entries(CAPS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
      <div className="ds-field"><label className="ds-label" htmlFor="m-pin">Giá vào ($/1M token)</label><input id="m-pin" type="number" step="any" className="ds-input" value={priceIn} onChange={(e) => setPriceIn(e.target.value)} /></div>
      <div className="ds-field"><label className="ds-label" htmlFor="m-pout">Giá ra</label><input id="m-pout" type="number" step="any" className="ds-input" value={priceOut} onChange={(e) => setPriceOut(e.target.value)} /></div>
      <div className="ds-field" style={{ alignSelf: "end" }}><button className="ds-btn ds-btn--secondary" type="submit" disabled={id.trim().length < 3 || act.busy}>Thêm model</button></div>
      <ErrorNote error={act.error} />
    </form>
  );
}
