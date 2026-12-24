import { Empty, ErrorNote, Metric, StatusBadge, api, fmtTime, links, useAction, useApi, type Status } from "@studio/web";
import { useMemo, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { FREQ, PLATFORMS, SCAN_STATE, type Idea, type IdeaRow, type IdeaStatus, type Scans, type Settings } from "../types";

const TABS: [IdeaStatus, string][] = [["pending", "Chờ duyệt"], ["approved", "Đã duyệt"], ["rejected", "Đã loại"], ["expired", "Hết hạn"]];
const BADGE: Record<IdeaStatus, Status> = { pending: "awaiting", approved: "approved", rejected: "draft", expired: "draft" };
const LABEL: Record<IdeaStatus, string> = { pending: "Chờ duyệt", approved: "Đã duyệt", rejected: "Đã loại", expired: "Hết hạn" };

export function IdeasPage({ onChange }: { onChange: () => void }) {
  const [tab, setTab] = useState<IdeaStatus>("pending");
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState("all");
  const [adding, setAdding] = useState(false);
  const qs = new URLSearchParams({ status: tab, ...(platform !== "all" ? { platform } : {}), ...(query.trim() ? { q: query.trim() } : {}) });
  const ideas = useApi<IdeaRow[]>(`/ideas/api/ideas?${qs}`);
  const scans = useApi<Scans>("/ideas/api/scans?limit=1");
  const settings = useApi<Settings>("/ideas/api/settings");
  const act = useAction();

  const last = scans.data?.scans[0];
  const running = last && (last.state === "fetching" || last.state === "scoring");
  const list = useMemo(() => [...(ideas.data ?? [])].sort((a, b) => (b.score ?? 101) - (a.score ?? 101)), [ideas.data]);
  const s = settings.data;

  const scanNow = () => act.run(async () => {
    await api("/ideas/api/scans", { method: "POST" });
    await scans.reload();
  });
  const add = (d: NewIdea) => act.run(async () => {
    await api("/ideas/api/ideas", { method: "POST", json: d });
    setAdding(false);
    setTab("pending");
    await ideas.reload();
    onChange();
  });

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="ds-h2">Hàng chờ ý tưởng</h1>
          <p className="ds-muted">Trinh sát quét trend theo lịch và khi bạn bấm Quét ngay. Ý tưởng mới chờ bạn review.</p>
        </div>
        <div className="row">
          <Link className="ds-btn ds-btn--ghost" to="/settings">Lịch quét</Link>
          <button className="ds-btn ds-btn--secondary" onClick={() => setAdding(true)} aria-expanded={adding}>Thêm ý tưởng</button>
          <button className="ds-btn ds-btn--primary" onClick={scanNow} disabled={act.busy || !!running}>{running ? "Đang quét…" : "Quét ngay"}</button>
        </div>
      </header>
      <ErrorNote error={act.error ?? ideas.error} />
      <div className="scan-strip" aria-live="polite">
        <div>
          <span className="ds-caption">Lần quét gần nhất</span>
          <b>
            {!last ? "Chưa quét lần nào"
              : running ? `Trinh sát ${SCAN_STATE[last.state]}…`
              : <><span className="ds-mono">{fmtTime(last.startedAt)}</span> · {last.state === "failed" ? `lỗi: ${last.error ?? "không rõ"}` : `thêm ${last.added} ý tưởng`}</>}
          </b>
        </div>
        <div>
          <span className="ds-caption">Lần quét tới</span>
          <b>{scans.data?.next ? <><span className="ds-mono">{fmtTime(scans.data.next)}</span> · {FREQ.find(([v]) => v === s?.frequency)?.[1].toLowerCase()}</> : "Lịch quét đang tắt"}</b>
        </div>
        <div>
          <span className="ds-caption">Phạm vi</span>
          <b>{s ? `${s.platforms.join(", ") || "Chưa chọn nền tảng"} · điểm ≥ ${s.minScore}` : "—"}</b>
        </div>
      </div>
      {adding && <AddIdeaForm busy={act.busy} onCancel={() => setAdding(false)} onAdd={add} />}
      <div className="toolbar">
        <div className="ds-tabs" role="tablist">
          {TABS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>
          ))}
        </div>
        <div className="row">
          <input className="ds-input toolbar__search" placeholder="Tìm theo tiêu đề" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select className="ds-select" value={platform} onChange={(e) => setPlatform(e.target.value)}>
            <option value="all">Tất cả nền tảng</option>
            {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      </div>
      {list.length === 0 ? (
        <Empty title={ideas.loading ? "Đang tải…" : "Không có ý tưởng nào"}>{!ideas.loading && "Thử đổi bộ lọc hoặc chuyển tab khác."}</Empty>
      ) : (
        <div className="grid-cards">
          {list.map((i) => (
            <Link key={i.id} to={`/${i.id}`} className="ds-card ds-card--interactive">
              <div className="ds-card__body">
                <div className="idea-card__top">
                  <span className="ds-caption">{i.platform} · {i.manual ? "bạn thêm" : "Trinh sát"}</span>
                  <StatusBadge status={BADGE[i.status]}>{LABEL[i.status]}</StatusBadge>
                </div>
                <p className="ds-card__title">{i.title}</p>
                <span className="ds-caption">Lúc {fmtTime(i.foundAt)}</span>
                <div className="ds-card__meta">
                  <span>{i.tags.slice(0, 3).join(", ")}</span>
                  <span className="ds-mono">{i.score == null ? "chưa chấm" : `điểm ${Math.round(i.score)}`}</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function IdeaDetailPage({ onChange }: { onChange: () => void }) {
  const { id } = useParams();
  const idea = useApi<Idea>(`/ideas/api/ideas/${id}`);
  const act = useAction();
  const [reason, setReason] = useState("");
  const [approved, setApproved] = useState(false);
  const i = idea.data;
  if (!i) return idea.error ? <Empty title="Không tìm thấy ý tưởng"><Link to="/">Về hàng chờ ý tưởng</Link></Empty> : <Empty title="Đang tải…" />;

  const call = (path: string, json: unknown = {}) => act.run(async () => {
    await api(`/ideas/api/ideas/${i.id}/${path}`, { method: "POST", json });
    await idea.reload();
    onChange();
  });
  const topRef = [...i.refs].sort((a, b) => (b.views ?? 0) - (a.views ?? 0))[0];

  return (
    <div className="page">
      <Link to="/" className="back">← Hàng chờ ý tưởng</Link>
      <header className="page-head">
        <div>
          <span className="ds-caption">{i.platform} · {i.manual ? "bạn thêm" : `Trinh sát (${i.source})`} · {fmtTime(i.foundAt)}</span>
          <h1 className="ds-h2">{i.title}</h1>
        </div>
        <StatusBadge status={BADGE[i.status]}>{LABEL[i.status]}</StatusBadge>
      </header>
      <ErrorNote error={act.error} />
      <div className="metrics">
        <Metric label="Lượt xem (tham khảo cao nhất)" value={topRef?.views?.toLocaleString("vi-VN") ?? "—"} />
        <Metric label="Tốc độ tăng" value={topRef?.growthPct != null ? `+${Math.round(topRef.growthPct)}%` : "—"} />
        <Metric label="Điểm đánh giá" value={i.score == null ? "Chưa chấm (thêm tay)" : Math.round(i.score)} />
      </div>
      {i.scoreReason && <p className="ds-muted" style={{ margin: 0 }}>Trinh sát: {i.scoreReason}</p>}
      <div className="row">{i.tags.map((t) => <span key={t} className="ds-badge">{t}</span>)}</div>
      {i.refs.length > 0 && (
        <section className="stack" style={{ gap: 8 }}>
          <h3 className="ds-h3">Video tham khảo</h3>
          <div className="ds-table-wrap">
            <table className="ds-table">
              <thead><tr><th>Video</th><th className="num">Lượt xem</th><th className="num">Tăng</th></tr></thead>
              <tbody>
                {i.refs.map((r) => (
                  <tr key={r.id}>
                    <td><a href={r.url} target="_blank" rel="noreferrer noopener">{r.title ?? r.url}</a></td>
                    <td className="num">{r.views?.toLocaleString("vi-VN") ?? "—"}</td>
                    <td className="num">{r.growthPct != null ? `+${Math.round(r.growthPct)}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {i.note && <p><span className="ds-label">Ghi chú cho Đạo diễn: </span>{i.note}</p>}
      {i.rejectReason && <p className="ds-caption">Lý do loại: {i.rejectReason}</p>}
      {i.status === "pending" && (
        <>
          <div className="ds-field">
            <label className="ds-label" htmlFor="reject-reason">Lý do nếu loại (Đạo diễn học từ lý do này)</label>
            <input id="reject-reason" className="ds-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: chủ đề đã bão hoà" />
          </div>
          <div className="row">
            <button className="ds-btn ds-btn--approve" disabled={act.busy} onClick={() => call("approve").then(() => setApproved(true))}>Duyệt & tạo project</button>
            <button className="ds-btn ds-btn--danger" disabled={act.busy} onClick={() => call("reject", { reason })}>Loại</button>
          </div>
        </>
      )}
      {i.status === "approved" && (
        i.projectId
          ? <a className="ds-btn ds-btn--primary" href={links.project(i.projectId)}>Mở project</a>
          : <p className="ds-caption">{approved ? "Đã duyệt. " : ""}Module Dự án đang tạo project, tải lại sau ít giây. <button className="link-btn" onClick={() => void idea.reload()}>Tải lại</button></p>
      )}
      {(i.status === "rejected") && (
        <button className="ds-btn ds-btn--secondary" disabled={act.busy} onClick={() => call("restore")}>Khôi phục về chờ duyệt</button>
      )}
    </div>
  );
}

interface NewIdea { title: string; platform: string; tags: string[]; note: string; refs: { url: string }[] }

export function AddIdeaForm({ onAdd, onCancel, busy }: { onAdd: (d: NewIdea) => void; onCancel: () => void; busy?: boolean }) {
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState(PLATFORMS[0]!);
  const [tags, setTags] = useState("");
  const [note, setNote] = useState("");
  const [ref, setRef] = useState("");
  const refOk = !ref.trim() || /^https?:\/\//.test(ref.trim());
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !refOk) return;
    onAdd({
      title: title.trim(), platform, note: note.trim(),
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
      refs: ref.trim() ? [{ url: ref.trim() }] : [],
    });
  };
  return (
    <form className="ds-card add-idea" onSubmit={submit} aria-label="Thêm ý tưởng tay">
      <div className="ds-card__body">
        <h2 className="ds-h3">Thêm ý tưởng tay</h2>
        <div className="add-idea__grid">
          <div className="ds-field add-idea__title">
            <label className="ds-label" htmlFor="new-title">Ý tưởng</label>
            <input id="new-title" className="ds-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: Mèo cam đi tàu Tết" autoFocus />
          </div>
          <div className="ds-field">
            <label className="ds-label" htmlFor="new-platform">Nền tảng</label>
            <select id="new-platform" className="ds-select" value={platform} onChange={(e) => setPlatform(e.target.value)}>
              {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="ds-field">
            <label className="ds-label" htmlFor="new-tags">Nhãn</label>
            <input id="new-tags" className="ds-input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Thú cưng, Tết" />
            <span className="ds-help">Cách nhau bằng dấu phẩy.</span>
          </div>
          <div className="ds-field add-idea__title">
            <label className="ds-label" htmlFor="new-ref">Link video tham khảo (TikTok, YouTube)</label>
            <input id="new-ref" className="ds-input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="https://www.tiktok.com/@…/video/…" aria-invalid={!refOk} />
          </div>
          <div className="ds-field add-idea__title">
            <label className="ds-label" htmlFor="new-note">Ghi chú cho Đạo diễn</label>
            <textarea id="new-note" className="ds-textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Góc nhìn, tham khảo, độ dài mong muốn…" />
          </div>
        </div>
        <span className="ds-help">Ý tưởng thêm tay vào tab Chờ duyệt, chưa có số liệu trend và chưa được chấm điểm.</span>
        <div className="row">
          <button className="ds-btn ds-btn--primary" type="submit" disabled={busy || !title.trim() || !refOk}>Thêm vào hàng chờ</button>
          <button className="ds-btn ds-btn--ghost" type="button" onClick={onCancel}>Huỷ</button>
        </div>
      </div>
    </form>
  );
}
