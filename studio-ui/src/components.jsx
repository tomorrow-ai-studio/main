import { Link } from "react-router-dom";
import { STEPS } from "./data.js";
import { CAPABILITIES, PROVIDER_STATE, UNIT, findModel, providerState, usableModels } from "./providers.js";
import { useStore } from "./store.jsx";

const STATUS_LABEL = {
  draft: "Nháp",
  running: "Đang chạy",
  awaiting: "Chờ duyệt",
  approved: "Đã duyệt",
  rendering: "Đang render",
  failed: "Lỗi",
  cancelled: "Đã huỷ",
};

export function StatusBadge({ status, children }) {
  return (
    <span className="ds-badge" data-status={status}>
      {children ?? STATUS_LABEL[status]}
    </span>
  );
}

export function ProviderBadge({ provider }) {
  const s = PROVIDER_STATE[providerState(provider)];
  return <StatusBadge status={s.badge}>{s.label}</StatusBadge>;
}

export function StepChip({ step }) {
  const s = STEPS.find((x) => x.key === step);
  return (
    <span className="ds-step" data-step={step}>
      {s?.label ?? step}
    </span>
  );
}

export function Progress({ value }) {
  return (
    <div className="ds-progress" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

// Danh sách model chọn được lấy từ Cài đặt → AI model provider:
// chỉ model đang bật, đúng loại của bước, thuộc provider đang bật và đã có key.
export function ModelPicker({ cap, value, onChange }) {
  const { providers } = useStore();
  if (!cap) return <p className="ds-caption" style={{ margin: 0 }}>Bước này không gọi model AI.</p>;
  const models = usableModels(providers, cap);
  const current = value ? findModel(providers, value) : null;
  const currentMissing = value && !models.some((x) => x.id === value);
  return (
    <div className="ds-models" role="radiogroup" aria-label="Model">
      {currentMissing && (
        <p className="ds-caption model-warn">
          Model đang chọn <span className="ds-mono">{value}</span> không còn dùng được
          {current ? ` (${current.provider.name}: ${PROVIDER_STATE[providerState(current.provider)].label.toLowerCase()})` : ""}. Chọn model khác.
        </p>
      )}
      {models.map((x) => {
        const pick = () => onChange(x.id);
        return (
          <div
            key={x.id}
            className="ds-model"
            role="radio"
            tabIndex={0}
            aria-checked={value === x.id}
            onClick={pick}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                pick();
              }
            }}
          >
            <span className="ds-model__logo">{x.provider.logo}</span>
            <span style={{ minWidth: 0 }}>
              <div className="ds-model__name">{x.name}</div>
              <div className="ds-model__id">{x.id}</div>
            </span>
            <span className="ds-model__cost">
              {x.price}
              <br />
              {UNIT[x.cap]}
            </span>
          </div>
        );
      })}
      {models.length === 0 && (
        <p className="ds-caption" style={{ margin: 0 }}>
          Chưa có model {CAPABILITIES[cap].toLowerCase()} nào dùng được.
        </p>
      )}
      <Link to="/settings/providers" className="ds-caption">Quản lý provider và model</Link>
    </div>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="ds-empty">
      <span className="ds-h3">{title}</span>
      {children && <span>{children}</span>}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }) {
  return (
    <button type="button" role="switch" className="ds-switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} />
  );
}
