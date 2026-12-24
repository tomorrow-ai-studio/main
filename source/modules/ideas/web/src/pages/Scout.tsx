import { ErrorNote, Metric, Switch, api, fmtTime, useAction, useApi } from "@studio/web";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { FREQ, PLATFORMS, WEEKDAYS, type Niche, type Scans, type Settings } from "../types";

const pick = (s: Settings & Record<string, unknown>): Settings => ({
  enabled: s.enabled, frequency: s.frequency, time: s.time, weekday: s.weekday, platforms: s.platforms,
  tiktokMode: s.tiktokMode, minScore: s.minScore, maxPerScan: s.maxPerScan, expireDays: s.expireDays,
});

export function ScoutPage() {
  const remote = useApi<Settings & Record<string, unknown>>("/ideas/api/settings");
  const niches = useApi<Niche[]>("/ideas/api/niches");
  const scans = useApi<Scans>("/ideas/api/scans?limit=5");
  const act = useAction();
  const [s, setS] = useState<Settings | null>(null);
  const [dirty, setDirty] = useState(false);
  const [niche, setNiche] = useState("");
  const [kw, setKw] = useState("");

  useEffect(() => { if (remote.data && !dirty) setS(pick(remote.data)); }, [remote.data, dirty]);
  if (!s) return <div className="page"><ErrorNote error={remote.error} />Đang tải…</div>;

  const set = (patch: Partial<Settings>) => { setS({ ...s, ...patch }); setDirty(true); };
  const save = () => act.run(async () => {
    await api("/ideas/api/settings", { method: "PUT", json: s });
    setDirty(false);
    await Promise.all([remote.reload(), scans.reload()]);
  });
  const scanNow = () => act.run(async () => { await api("/ideas/api/scans", { method: "POST" }); await scans.reload(); });
  const togglePlatform = (p: string) => set({ platforms: s.platforms.includes(p) ? s.platforms.filter((x) => x !== p) : [...s.platforms, p] });
  const addNiche = (e: FormEvent) => {
    e.preventDefault();
    if (!niche.trim()) return;
    void act.run(async () => {
      await api("/ideas/api/niches", { method: "POST", json: { name: niche.trim(), keywords: kw.split(",").map((k) => k.trim()).filter(Boolean) } });
      setNiche(""); setKw("");
      await niches.reload();
    });
  };
  const updateNiche = (n: Niche, patch: Partial<Niche>) => act.run(async () => {
    await api(`/ideas/api/niches/${n.id}`, { method: "PUT", json: { name: n.name, keywords: n.keywords, enabled: n.enabled, ...patch } });
    await niches.reload();
  });
  const removeNiche = (n: Niche) => act.run(async () => { await api(`/ideas/api/niches/${n.id}`, { method: "DELETE" }); await niches.reload(); });

  const list = niches.data ?? [];
  const active = list.filter((n) => n.enabled).length;
  const last = scans.data?.scans[0];
  const problems = [s.platforms.length === 0 && "Chưa chọn nền tảng nào", active === 0 && "Chưa bật niche nào"].filter(Boolean);
  const off = !s.enabled || s.frequency === "manual";

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="ds-h2">Cài đặt Trinh sát</h1>
          <p className="ds-muted" style={{ margin: 0 }}>
            Trinh sát quét trend theo lịch, chấm điểm, gom cụm thành ý tưởng rồi đưa vào <Link to="/">Hàng chờ ý tưởng</Link>.
            Ý tưởng không bao giờ tự thành dự án: bạn luôn là người duyệt.
          </p>
        </div>
        <div className="row">
          {dirty && <span className="ds-caption">Có thay đổi chưa lưu</span>}
          <button className="ds-btn ds-btn--primary" onClick={save} disabled={!dirty || act.busy}>Lưu cài đặt</button>
        </div>
      </header>
      <ErrorNote error={act.error} />
      <div className="stack settings-body">
        <div className="metrics">
          <Metric label="Lần quét tiếp theo" value={dirty ? "Lưu để tính lại" : scans.data?.next ? fmtTime(scans.data.next) : "Đã tắt lịch"} bad={!dirty && !scans.data?.next} />
          <Metric label="Lần quét gần nhất" value={last ? `${fmtTime(last.startedAt)} · ${last.state}` : "Chưa có"} />
          <Metric label="Niche đang bật" value={`${active}/${list.length}`} />
        </div>

        {problems.length > 0 && <p className="notice">{problems.join(" · ")}. Trinh sát sẽ không tìm được ý tưởng cho tới khi sửa.</p>}

        <section className="ds-card">
          <div className="ds-card__body scout-section">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h2 className="ds-h3">Lịch quét</h2>
              <span className="row">
                <span className="ds-caption">{s.enabled ? "Đang bật" : "Đang tắt"}</span>
                <Switch checked={s.enabled} onChange={(v) => set({ enabled: v })} label="Bật lịch quét" />
              </span>
            </div>
            <div className="scout-grid">
              <div className="ds-field">
                <label className="ds-label" htmlFor="scout-freq">Tần suất</label>
                <select id="scout-freq" className="ds-select" value={s.frequency} onChange={(e) => set({ frequency: e.target.value as Settings["frequency"] })} disabled={!s.enabled}>
                  {FREQ.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
              {s.frequency === "weekly" && (
                <div className="ds-field">
                  <label className="ds-label" htmlFor="scout-day">Ngày trong tuần</label>
                  <select id="scout-day" className="ds-select" value={s.weekday} onChange={(e) => set({ weekday: Number(e.target.value) })} disabled={!s.enabled}>
                    {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                  </select>
                </div>
              )}
              {s.frequency !== "manual" && (
                <div className="ds-field">
                  <label className="ds-label" htmlFor="scout-time">{s.frequency === "twice" ? "Lần đầu lúc (lần 2 sau 12 giờ)" : "Giờ chạy"}</label>
                  <input id="scout-time" type="time" className="ds-input" value={s.time} onChange={(e) => set({ time: e.target.value || "06:00" })} disabled={!s.enabled} />
                </div>
              )}
            </div>
            <div className="row">
              <button className="ds-btn ds-btn--secondary" onClick={scanNow} disabled={act.busy}>Quét ngay</button>
              <span className="ds-caption">{off ? "Lịch đang tắt: chỉ quét khi bấm." : "Quét ngay không đổi lịch."} Giờ theo Asia/Ho_Chi_Minh.</span>
            </div>
          </div>
        </section>

        <section className="ds-card">
          <div className="ds-card__body scout-section">
            <h2 className="ds-h3">Nguồn</h2>
            <div className="row" role="group" aria-label="Nền tảng">
              {PLATFORMS.map((p) => (
                <label key={p} className="check">
                  <input type="checkbox" checked={s.platforms.includes(p)} onChange={() => togglePlatform(p)} /> {p}
                </label>
              ))}
            </div>
            {s.platforms.includes("TikTok") && (
              <div className="ds-field" style={{ maxWidth: 360 }}>
                <label className="ds-label" htmlFor="tt-mode">Cách lấy trend TikTok</label>
                <select id="tt-mode" className="ds-select" value={s.tiktokMode} onChange={(e) => set({ tiktokMode: e.target.value as Settings["tiktokMode"] })}>
                  <option value="manual">Dán link tay (thêm ý tưởng tay)</option>
                  <option value="third_party">Dịch vụ dữ liệu bên thứ ba</option>
                </select>
              </div>
            )}
            <span className="ds-caption">YouTube dùng Data API v3. TikTok chưa có API trend chính thức: dán link tay, hoặc dịch vụ bên thứ ba (cần kiểm tra điều khoản trước khi bật).</span>

            <h3 className="ds-label" style={{ margin: "8px 0 0" }}>Niche</h3>
            <div className="ds-table-wrap">
              <table className="ds-table">
                <thead><tr><th>Niche</th><th>Từ khoá, hashtag</th><th>Bật</th><th><span className="sr-only">Xoá</span></th></tr></thead>
                <tbody>
                  {list.map((n) => (
                    <tr key={n.id}>
                      <td><b>{n.name}</b></td>
                      <td className="ds-caption">{n.keywords.join(", ") || "—"}</td>
                      <td><Switch checked={n.enabled} onChange={(v) => updateNiche(n, { enabled: v })} label={`Bật niche ${n.name}`} /></td>
                      <td><button className="ds-btn ds-btn--sm ds-btn--ghost" onClick={() => removeNiche(n)}>Xoá</button></td>
                    </tr>
                  ))}
                  {list.length === 0 && <tr><td colSpan={4} className="ds-caption">Chưa có niche nào.</td></tr>}
                </tbody>
              </table>
            </div>
            <form className="scout-grid" onSubmit={addNiche}>
              <div className="ds-field">
                <label className="ds-label" htmlFor="niche-name">Tên niche</label>
                <input id="niche-name" className="ds-input" value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="Ví dụ: Thú cưng" />
              </div>
              <div className="ds-field">
                <label className="ds-label" htmlFor="niche-kw">Từ khoá, hashtag</label>
                <input id="niche-kw" className="ds-input" value={kw} onChange={(e) => setKw(e.target.value)} placeholder="#mèo, chó cưng" />
              </div>
              <div className="ds-field" style={{ alignSelf: "end" }}>
                <button className="ds-btn ds-btn--secondary" type="submit" disabled={!niche.trim() || act.busy}>Thêm niche</button>
              </div>
            </form>
          </div>
        </section>

        <section className="ds-card">
          <div className="ds-card__body scout-section">
            <h2 className="ds-h3">Lọc ý tưởng</h2>
            <div className="scout-grid">
              <div className="ds-field">
                <label className="ds-label" htmlFor="scout-min">Điểm tối thiểu: <span className="ds-mono">{s.minScore}</span></label>
                <input id="scout-min" type="range" min={0} max={100} step={5} value={s.minScore} onChange={(e) => set({ minScore: Number(e.target.value) })} />
                <span className="ds-help">Ý tưởng dưới mức này không vào hàng chờ.</span>
              </div>
              <div className="ds-field">
                <label className="ds-label" htmlFor="scout-max">Tối đa mỗi lần quét</label>
                <input id="scout-max" type="number" min={1} max={50} className="ds-input" value={s.maxPerScan} onChange={(e) => set({ maxPerScan: Math.max(1, Math.min(50, Number(e.target.value) || 1)) })} />
              </div>
              <div className="ds-field">
                <label className="ds-label" htmlFor="scout-exp">Tự loại sau (ngày)</label>
                <input id="scout-exp" type="number" min={1} max={60} className="ds-input" value={s.expireDays} onChange={(e) => set({ expireDays: Math.max(1, Number(e.target.value) || 1) })} />
                <span className="ds-help">Ý tưởng chờ duyệt quá lâu thì trend đã cũ.</span>
              </div>
            </div>
          </div>
        </section>

        <section className="ds-card">
          <div className="ds-card__body scout-section">
            <h2 className="ds-h3">Model chấm điểm và gom cụm</h2>
            <span className="ds-caption">Trinh sát là agent <span className="ds-mono">scout</span> của module AI. Đổi model ở <a href="/ai/agents">AI → Agent</a>.</span>
          </div>
        </section>

        {scans.data && scans.data.scans.length > 0 && (
          <section className="ds-card">
            <div className="ds-card__body scout-section">
              <h2 className="ds-h3">Các lần quét gần đây</h2>
              <div className="ds-table-wrap">
                <table className="ds-table">
                  <thead><tr><th>Lúc</th><th>Cách chạy</th><th>Trạng thái</th><th className="num">Dữ liệu thô</th><th className="num">Thêm</th></tr></thead>
                  <tbody>
                    {scans.data.scans.map((x) => (
                      <tr key={x.id}>
                        <td className="ds-mono">{fmtTime(x.startedAt)}</td>
                        <td>{x.trigger === "manual" ? "Bấm tay" : "Theo lịch"}</td>
                        <td>{x.state}{x.error ? ` · ${x.error}` : ""}</td>
                        <td className="num">{x.rawCount}</td>
                        <td className="num">{x.added}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
