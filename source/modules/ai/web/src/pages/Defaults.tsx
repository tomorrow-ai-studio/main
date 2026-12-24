import { ErrorNote, api, useAction, useApi } from "@studio/web";
import { useEffect, useState } from "react";
import { SettingsHead } from "../head";
import { CODE_ONLY, STEP_CAP, TASK_KINDS, type Model, type Provider, type RenderTool, type StepDefault } from "../types";

const blank = (step: string): StepDefault => ({ step, engine: CODE_ONLY.includes(step) ? "code" : "ai", model: null, fallback: null, tool: null });

export function DefaultsPage() {
  const remote = useApi<StepDefault[]>("/ai/api/defaults");
  const models = useApi<Model[]>("/ai/api/models");
  const providers = useApi<Provider[]>("/ai/api/providers");
  const tools = useApi<RenderTool[]>("/ai/api/tools");
  const act = useAction();
  const [rows, setRows] = useState<StepDefault[]>([]);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!remote.data || dirty) return;
    setRows(TASK_KINDS.map(([k]) => remote.data!.find((d) => d.step === k) ?? blank(k)));
  }, [remote.data, dirty]);

  const usable = (cap: string) => (models.data ?? []).filter((m) => m.enabled && m.cap === cap && providers.data?.find((p) => p.id === m.providerId)?.enabled);
  const set = (step: string, patch: Partial<StepDefault>) => { setRows(rows.map((r) => (r.step === step ? { ...r, ...patch } : r))); setDirty(true); };
  const save = () => act.run(async () => { await api("/ai/api/defaults", { method: "PUT", json: rows }); setDirty(false); await remote.reload(); });

  return (
    <div className="page">
      <SettingsHead title="Model mặc định" actions={<button className="ds-btn ds-btn--primary" disabled={!dirty || act.busy} onClick={save}>Lưu</button>}>
        Model dùng cho từng bước khi dự án không chọn riêng. Model dự phòng được dùng khi provider của model chính lỗi hoặc bị tắt.
      </SettingsHead>
      <ErrorNote error={act.error ?? remote.error} />
      <div className="ds-table-wrap settings-body">
        <table className="ds-table">
          <thead><tr><th>Bước</th><th>Cách làm</th><th>Model</th><th>Dự phòng</th><th>Render ở</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const label = TASK_KINDS.find(([k]) => k === r.step)?.[1] ?? r.step;
              const cap = r.engine === "code" ? "text" : (STEP_CAP[r.step] ?? "text");
              const opts = usable(cap);
              const Select = ({ value, onChange, aria }: { value: string | null; onChange: (v: string | null) => void; aria: string }) => (
                <select className="ds-select" aria-label={aria} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
                  <option value="">— không chọn —</option>
                  {value && !opts.some((m) => m.id === value) && <option value={value}>{value} (không dùng được)</option>}
                  {opts.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              );
              return (
                <tr key={r.step}>
                  <td><b>{label}</b></td>
                  <td>
                    {CODE_ONLY.includes(r.step) ? <span className="ds-caption">Code</span> : (
                      <select className="ds-select" aria-label={`Cách làm ${label}`} value={r.engine} onChange={(e) => set(r.step, { engine: e.target.value as "ai" | "code" })}>
                        <option value="ai">Model AI</option><option value="code">Code (Remotion)</option>
                      </select>
                    )}
                  </td>
                  <td><Select value={r.model} onChange={(v) => set(r.step, { model: v })} aria={`Model ${label}`} /></td>
                  <td><Select value={r.fallback} onChange={(v) => set(r.step, { fallback: v })} aria={`Dự phòng ${label}`} /></td>
                  <td>
                    {r.engine === "code" ? (
                      <select className="ds-select" aria-label={`Render ${label}`} value={r.tool ?? ""} onChange={(e) => set(r.step, { tool: e.target.value || null })}>
                        <option value="">Tự chọn</option>
                        {(tools.data ?? []).filter((t) => t.enabled).map((t) => <option key={t.id} value={t.id}>{t.kind} · {t.id}</option>)}
                      </select>
                    ) : <span className="ds-caption">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
