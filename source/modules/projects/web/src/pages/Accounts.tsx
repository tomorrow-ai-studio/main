import { Empty, ErrorNote, Switch, api, fmtTime, useAction, useApi } from "@studio/web";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { Account, PlatformCfg } from "../types";

const INFO: Record<PlatformCfg["platform"], { name: string; console: string; steps: string[] }> = {
  youtube: {
    name: "YouTube",
    console: "https://console.cloud.google.com/apis/credentials",
    steps: [
      "Vào Google Cloud Console, tạo project (hoặc dùng project có sẵn) và bật YouTube Data API v3.",
      "OAuth consent screen: loại External, thêm scope youtube.upload và youtube.readonly, thêm email của bạn vào Test users.",
      "Credentials → Create credentials → OAuth client ID → Web application.",
      "Dán Redirect URI bên dưới vào Authorized redirect URIs, lưu lại.",
      "Chép Client ID và Client secret vào form bên dưới, bật nền tảng rồi bấm Kết nối tài khoản.",
    ],
  },
  tiktok: {
    name: "TikTok",
    console: "https://developers.tiktok.com/apps",
    steps: [
      "Vào TikTok for Developers, tạo app, thêm sản phẩm Login Kit và Content Posting API.",
      "Scope cần: user.info.basic, video.upload, video.publish (video.publish cần TikTok duyệt app; trước đó video lên dạng nháp/riêng tư).",
      "Dán Redirect URI bên dưới vào phần Login Kit → Redirect URI.",
      "Chép Client key và Client secret vào form bên dưới, bật nền tảng rồi bấm Kết nối tài khoản.",
    ],
  },
};

export function AccountsPage() {
  const platforms = useApi<PlatformCfg[]>("/projects/api/platforms");
  const accounts = useApi<Account[]>("/projects/api/accounts");
  const act = useAction();
  const [params] = useSearchParams();
  const connected = params.get("connected");
  const oauthError = params.get("error");

  const connect = (platform: string) => act.run(async () => {
    const { authUrl } = await api<{ authUrl: string }>(`/projects/api/accounts/connect/${platform}`, { method: "POST" });
    window.location.href = authUrl;
  });
  const remove = (a: Account) => {
    if (!confirm(`Ngắt kết nối ${a.platform} · ${a.channelName}?`)) return;
    void act.run(async () => { await api(`/projects/api/accounts/${a.id}`, { method: "DELETE" }); await accounts.reload(); });
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="ds-h2">Tài khoản đăng bài</h1>
          <p className="ds-muted">Kết nối kênh YouTube và tài khoản TikTok để Studio đăng video đã duyệt. Token được mã hoá trong DB của module Dự án, không bao giờ trả về trình duyệt.</p>
        </div>
      </header>
      {connected && <p className="notice" role="status">Đã kết nối {connected}.</p>}
      {oauthError && <p className="notice" role="alert">Kết nối không thành công: {oauthError}</p>}
      <ErrorNote error={act.error ?? platforms.error ?? accounts.error} />

      <section className="stack settings-body">
        <h2 className="ds-h3">Tài khoản đã kết nối</h2>
        {(accounts.data ?? []).length === 0 ? (
          <Empty title="Chưa kết nối tài khoản nào">Cấu hình nền tảng bên dưới rồi bấm Kết nối tài khoản.</Empty>
        ) : (
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead><tr><th>Nền tảng</th><th>Kênh</th><th>Quyền</th><th>Kết nối lúc</th><th>Token hết hạn</th><th /></tr></thead>
              <tbody>
                {accounts.data!.map((a) => (
                  <tr key={a.id}>
                    <td>{INFO[a.platform as PlatformCfg["platform"]]?.name ?? a.platform}</td>
                    <td><b>{a.channelName}</b></td>
                    <td className="ds-caption ds-mono">{a.scopes.join(", ") || "—"}</td>
                    <td className="ds-mono">{fmtTime(a.connectedAt)}</td>
                    <td className="ds-mono">{a.expiresAt ? fmtTime(a.expiresAt) : "tự làm mới"}</td>
                    <td><button className="ds-btn ds-btn--sm ds-btn--danger" disabled={act.busy} onClick={() => remove(a)}>Ngắt</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(platforms.data ?? []).map((p) => (
          <PlatformCard key={p.platform} cfg={p} busy={act.busy} onSaved={platforms.reload} onConnect={() => connect(p.platform)} />
        ))}
        {platforms.loading && !platforms.data && <span className="ds-caption">Đang tải…</span>}
      </section>
    </div>
  );
}

function PlatformCard({ cfg, busy, onSaved, onConnect }: { cfg: PlatformCfg; busy: boolean; onSaved: () => Promise<void>; onConnect: () => void }) {
  const info = INFO[cfg.platform];
  const act = useAction();
  const [clientId, setClientId] = useState(cfg.clientId);
  const [secret, setSecret] = useState("");
  const [enabled, setEnabled] = useState(cfg.enabled);
  const [copied, setCopied] = useState(false);
  useEffect(() => { setClientId(cfg.clientId); setEnabled(cfg.enabled); }, [cfg.clientId, cfg.enabled]);
  const dirty = clientId !== cfg.clientId || enabled !== cfg.enabled || !!secret;
  const save = () => act.run(async () => {
    await api(`/projects/api/platforms/${cfg.platform}`, { method: "PUT", json: { clientId: clientId.trim(), enabled, ...(secret ? { clientSecret: secret } : {}) } });
    setSecret("");
    await onSaved();
  });
  const ready = cfg.enabled && !!cfg.clientId && cfg.hasSecret;
  return (
    <section className="ds-card panel">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h3 className="ds-h3">{info.name}</h3>
        <label className="switch-label">
          <Switch checked={enabled} onChange={setEnabled} label={`Bật ${info.name}`} />
          {enabled ? "Đang bật" : "Đang tắt"}
        </label>
      </div>
      <details>
        <summary className="ds-caption">Cách lấy Client ID / Secret</summary>
        <ol className="ds-caption">{info.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        <a className="ds-caption" href={info.console} target="_blank" rel="noreferrer noopener">Mở trang quản lý app của {info.name}</a>
      </details>
      <div className="ds-field">
        <span className="ds-label">Redirect URI (dán vào console của {info.name})</span>
        <div className="key-form">
          <input className="ds-input ds-mono" readOnly value={cfg.redirectUri} onFocus={(e) => e.currentTarget.select()} />
          <button className="ds-btn ds-btn--secondary" type="button" onClick={() => { void navigator.clipboard?.writeText(cfg.redirectUri); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Đã chép" : "Chép"}</button>
        </div>
      </div>
      <div className="brief-grid">
        <div className="ds-field">
          <label className="ds-label" htmlFor={`cid-${cfg.platform}`}>{cfg.platform === "tiktok" ? "Client key" : "Client ID"}</label>
          <input id={`cid-${cfg.platform}`} className="ds-input ds-mono" autoComplete="off" value={clientId} onChange={(e) => setClientId(e.target.value)} />
        </div>
        <div className="ds-field">
          <label className="ds-label" htmlFor={`sec-${cfg.platform}`}>Client secret</label>
          <input id={`sec-${cfg.platform}`} className="ds-input ds-mono" type="password" autoComplete="off" spellCheck={false} value={secret}
            onChange={(e) => setSecret(e.target.value)} placeholder={cfg.hasSecret ? "Đã lưu · nhập để thay" : "Dán client secret"} />
          <span className="ds-help">Chỉ ghi, không đọc lại được. Lưu mã hoá trong DB.</span>
        </div>
      </div>
      <ErrorNote error={act.error} />
      <div className="row">
        <button className="ds-btn ds-btn--secondary" disabled={!dirty || act.busy} onClick={save}>Lưu cấu hình</button>
        <button className="ds-btn ds-btn--primary" disabled={!ready || dirty || busy} onClick={onConnect} title={ready ? undefined : "Lưu Client ID, secret và bật nền tảng trước"}>Kết nối tài khoản {info.name}</button>
      </div>
    </section>
  );
}
