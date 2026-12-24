import { useState } from "react";
import { Link } from "react-router-dom";
import { ModelPicker, Switch } from "../components.jsx";
import { useStore } from "../store.jsx";

export const SCOUT_FREQ = [
  ["6h", "Mỗi 6 giờ"],
  ["12h", "Mỗi 12 giờ"],
  ["daily", "Mỗi ngày"],
  ["weekly", "Mỗi tuần"],
];
export const SCOUT_PLATFORMS = ["YouTube", "TikTok"];
const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

// Giờ chạy tiếp theo (bản mock: tính theo giờ trong ngày, không có múi giờ)
export function nextScan(cfg, now = new Date()) {
  if (!cfg.enabled) return null;
  const [hh, mm] = cfg.time.split(":").map(Number);
  const base = new Date(now);
  base.setHours(hh, mm, 0, 0);
  const step = { "6h": 6, "12h": 12, daily: 24, weekly: 24 }[cfg.frequency];
  let t = new Date(base);
  while (t > now) t = new Date(t.getTime() - step * 3600e3);
  for (let i = 0; i < 400; i++) {
    t = new Date(t.getTime() + step * 3600e3);
    if (t <= now) continue;
    if (cfg.frequency === "weekly" && WEEKDAYS[(t.getDay() + 6) % 7] !== cfg.weekday) continue;
    break;
  }
  const day = t.toDateString() === now.toDateString() ? "hôm nay" : WEEKDAYS[(t.getDay() + 6) % 7];
  return `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")} ${day}`;
}

export function ScoutPage() {
  const { scout, setScout, scan, scanNow } = useStore();
  const [niche, setNiche] = useState("");
  const [kw, setKw] = useState("");
  const set = (patch) => setScout({ ...scout, ...patch });
  const togglePlatform = (p) => set({ platforms: scout.platforms.includes(p) ? scout.platforms.filter((x) => x !== p) : [...scout.platforms, p] });
  const addNiche = (e) => {
    e.preventDefault();
    if (!niche.trim()) return;
    set({ niches: [...scout.niches, { name: niche.trim(), keywords: kw.trim(), enabled: true }] });
    setNiche("");
    setKw("");
  };
  const activeNiches = scout.niches.filter((n) => n.enabled).length;
  const problems = [
    scout.platforms.length === 0 && "Chưa chọn nền tảng nào",
    activeNiches === 0 && "Chưa bật niche nào",
    !scout.model && "Chưa chọn model chấm điểm",
  ].filter(Boolean);
  const next = nextScan(scout);

  return (
    <div className="stack settings-body">
      <p className="ds-muted" style={{ margin: 0 }}>
        Trinh sát quét trend theo lịch, chấm điểm, gom cụm thành ý tưởng rồi đưa vào <Link to="/ideas">Hàng chờ ý tưởng</Link>.
        Ý tưởng không bao giờ tự thành dự án: bạn luôn là người duyệt.
      </p>

      <div className="metrics">
        <div className="ds-card metric">
          <span className="ds-caption">Lần quét tiếp theo</span>
          <b className="ds-mono" data-bad={!next || undefined}>{next ?? "Đã tắt lịch"}</b>
        </div>
        <div className="ds-card metric">
          <span className="ds-caption">Lần quét gần nhất</span>
          <b className="ds-mono">{scan.running ? "Đang quét…" : scan.lastAt}</b>
        </div>
        <div className="ds-card metric">
          <span className="ds-caption">Niche đang bật</span>
          <b className="ds-mono">{activeNiches}/{scout.niches.length}</b>
        </div>
      </div>

      {problems.length > 0 && <p className="notice">{problems.join(" · ")}. Trinh sát sẽ bỏ qua lần quét theo lịch cho tới khi sửa.</p>}

      <section className="ds-card">
        <div className="ds-card__body scout-section">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 className="ds-h3">Lịch quét</h2>
            <span className="row">
              <span className="ds-caption">{scout.enabled ? "Đang bật" : "Đang tắt"}</span>
              <Switch checked={scout.enabled} onChange={(v) => set({ enabled: v })} label="Bật lịch quét" />
            </span>
          </div>
          <div className="scout-grid">
            <div className="ds-field">
              <label className="ds-label" htmlFor="scout-freq">Tần suất</label>
              <select id="scout-freq" className="ds-select" value={scout.frequency} onChange={(e) => set({ frequency: e.target.value })} disabled={!scout.enabled}>
                {SCOUT_FREQ.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            {scout.frequency === "weekly" && (
              <div className="ds-field">
                <label className="ds-label" htmlFor="scout-day">Ngày trong tuần</label>
                <select id="scout-day" className="ds-select" value={scout.weekday} onChange={(e) => set({ weekday: e.target.value })} disabled={!scout.enabled}>
                  {WEEKDAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            )}
            <div className="ds-field">
              <label className="ds-label" htmlFor="scout-time">{scout.frequency === "6h" || scout.frequency === "12h" ? "Bắt đầu từ" : "Giờ chạy"}</label>
              <input id="scout-time" type="time" className="ds-input" value={scout.time} onChange={(e) => set({ time: e.target.value || "06:00" })} disabled={!scout.enabled} />
            </div>
          </div>
          <div className="row">
            <button className="ds-btn ds-btn--secondary" onClick={scanNow} disabled={scan.running}>{scan.running ? "Đang quét…" : "Quét ngay"}</button>
            <span className="ds-caption">Quét ngay không đổi lịch.</span>
          </div>
        </div>
      </section>

      <section className="ds-card">
        <div className="ds-card__body scout-section">
          <h2 className="ds-h3">Nguồn</h2>
          <div className="row" role="group" aria-label="Nền tảng">
            {SCOUT_PLATFORMS.map((p) => (
              <label key={p} className="check">
                <input type="checkbox" checked={scout.platforms.includes(p)} onChange={() => togglePlatform(p)} /> {p}
              </label>
            ))}
          </div>
          <span className="ds-caption">YouTube dùng Data API v3. TikTok dùng Creative Center hoặc dịch vụ bên thứ ba: cần kiểm tra điều khoản sử dụng trước khi bật.</span>

          <h3 className="ds-label" style={{ margin: "8px 0 0" }}>Niche</h3>
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead><tr><th>Niche</th><th>Từ khoá, hashtag</th><th>Bật</th><th><span className="sr-only">Xoá</span></th></tr></thead>
              <tbody>
                {scout.niches.map((n, i) => (
                  <tr key={n.name + i}>
                    <td><b>{n.name}</b></td>
                    <td className="ds-caption">{n.keywords || "—"}</td>
                    <td><Switch checked={n.enabled} onChange={(v) => set({ niches: scout.niches.map((x, j) => (j === i ? { ...x, enabled: v } : x)) })} label={`Bật niche ${n.name}`} /></td>
                    <td><button className="ds-btn ds-btn--sm ds-btn--ghost" onClick={() => set({ niches: scout.niches.filter((_, j) => j !== i) })}>Xoá</button></td>
                  </tr>
                ))}
                {scout.niches.length === 0 && <tr><td colSpan={4} className="ds-caption">Chưa có niche nào.</td></tr>}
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
              <button className="ds-btn ds-btn--secondary" type="submit" disabled={!niche.trim()}>Thêm niche</button>
            </div>
          </form>
        </div>
      </section>

      <section className="ds-card">
        <div className="ds-card__body scout-section">
          <h2 className="ds-h3">Lọc ý tưởng</h2>
          <div className="scout-grid">
            <div className="ds-field">
              <label className="ds-label" htmlFor="scout-min">Điểm tối thiểu: <span className="ds-mono">{scout.minScore}</span></label>
              <input id="scout-min" type="range" min={0} max={100} step={5} value={scout.minScore} onChange={(e) => set({ minScore: Number(e.target.value) })} />
              <span className="ds-help">Ý tưởng dưới mức này không vào hàng chờ.</span>
            </div>
            <div className="ds-field">
              <label className="ds-label" htmlFor="scout-max">Tối đa mỗi lần quét</label>
              <input id="scout-max" type="number" min={1} max={20} className="ds-input" value={scout.maxPerScan} onChange={(e) => set({ maxPerScan: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })} />
            </div>
            <div className="ds-field">
              <label className="ds-label" htmlFor="scout-exp">Tự loại sau (ngày)</label>
              <input id="scout-exp" type="number" min={0} max={60} className="ds-input" value={scout.expireDays} onChange={(e) => set({ expireDays: Math.max(0, Number(e.target.value) || 0) })} />
              <span className="ds-help">Ý tưởng chờ duyệt quá lâu thì trend đã cũ. 0 = không tự loại.</span>
            </div>
          </div>
        </div>
      </section>

      <section className="ds-card">
        <div className="ds-card__body scout-section">
          <h2 className="ds-h3">Model chấm điểm và gom cụm</h2>
          <ModelPicker cap="text" value={scout.model} onChange={(m) => set({ model: m })} />
        </div>
      </section>
    </div>
  );
}
