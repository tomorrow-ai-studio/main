import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PLATFORMS } from "../data.js";
import { Empty, StatusBadge } from "../components.jsx";
import { useStore } from "../store.jsx";
import { SCOUT_FREQ, nextScan } from "./Scout.jsx";

const TABS = [
  ["pending", "Chờ duyệt"],
  ["approved", "Đã duyệt"],
  ["rejected", "Đã loại"],
];
const IDEA_BADGE = { pending: "awaiting", approved: "approved", rejected: "draft" };
const IDEA_LABEL = { pending: "Chờ duyệt", approved: "Đã duyệt", rejected: "Đã loại" };

export function IdeasPage() {
  const { ideas, scan, scanNow, scout, addIdea } = useStore();
  const [adding, setAdding] = useState(false);
  const next = nextScan(scout);
  const [tab, setTab] = useState("pending");
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState("all");
  const counts = useMemo(() => Object.fromEntries(TABS.map(([k]) => [k, ideas.filter((i) => i.status === k).length])), [ideas]);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ideas
      .filter((i) => i.status === tab && (platform === "all" || i.platform === platform) && i.title.toLowerCase().includes(q))
      .sort((a, b) => (b.score ?? 101) - (a.score ?? 101));
  }, [ideas, tab, query, platform]);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="ds-h2">Hàng chờ ý tưởng</h1>
          <p className="ds-muted">Trinh sát quét trend theo lịch và khi bạn bấm Quét ngay. Ý tưởng mới chờ bạn review.</p>
        </div>
        <div className="row">
          <Link className="ds-btn ds-btn--ghost" to="/settings/scout">Lịch quét</Link>
          <button className="ds-btn ds-btn--secondary" onClick={() => setAdding(true)} aria-expanded={adding}>Thêm ý tưởng</button>
          <button className="ds-btn ds-btn--primary" onClick={scanNow} disabled={scan.running}>
            {scan.running ? "Đang quét…" : "Quét ngay"}
          </button>
        </div>
      </header>
      <div className="scan-strip" aria-live="polite">
        <div>
          <span className="ds-caption">Lần quét gần nhất</span>
          <b>{scan.running ? "Trinh sát đang quét…" : <><span className="ds-mono">{scan.lastAt}</span> · thêm {scan.lastAdded} ý tưởng</>}</b>
        </div>
        <div>
          <span className="ds-caption">Lần quét tới</span>
          <b>{next ? <><span className="ds-mono">{next}</span> · {SCOUT_FREQ.find(([v]) => v === scout.frequency)?.[1].toLowerCase()}</> : "Lịch quét đang tắt"}</b>
        </div>
        <div>
          <span className="ds-caption">Phạm vi</span>
          <b>{scout.platforms.join(", ") || "Chưa chọn nền tảng"} · {scout.niches.filter((n) => n.enabled).length} niche · điểm ≥ {scout.minScore}</b>
        </div>
      </div>
      {adding && <AddIdeaForm onCancel={() => setAdding(false)} onAdd={(d) => { addIdea(d); setAdding(false); setTab("pending"); }} />}
      <div className="toolbar">
        <div className="ds-tabs" role="tablist">
          {TABS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {label} <span className="ds-caption">{counts[k]}</span>
            </button>
          ))}
        </div>
        <div className="row">
          <input className="ds-input toolbar__search" placeholder="Tìm theo tiêu đề" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select className="ds-select" value={platform} onChange={(e) => setPlatform(e.target.value)}>
            <option value="all">Tất cả nền tảng</option>
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
      </div>
      {list.length === 0 ? (
        <Empty title="Không có ý tưởng nào">Thử đổi bộ lọc hoặc chuyển tab khác.</Empty>
      ) : (
        <div className="grid-cards">
          {list.map((i) => (
            <Link key={i.id} to={`/ideas/${i.id}`} className="ds-card ds-card--interactive">
              <div className="ds-card__body">
                <div className="idea-card__top">
                  <span className="ds-caption">{i.platform} · {i.source}</span>
                  <StatusBadge status={IDEA_BADGE[i.status]}>{IDEA_LABEL[i.status]}</StatusBadge>
                </div>
                <p className="ds-card__title">{i.title}</p>
                {i.foundAt && <span className="ds-caption">Mới · {i.manual ? "bạn thêm" : "Trinh sát tìm"} lúc {i.foundAt}</span>}
                <div className="ds-card__meta">
                  <span>{i.views} lượt xem</span>
                  <span>{i.growth}</span>
                  <span className="ds-mono">{i.score == null ? "chưa chấm" : `điểm ${i.score}`}</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function IdeaDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { ideas, approveIdea, rejectIdea, restoreIdea } = useStore();
  const idea = ideas.find((i) => i.id === id);
  const [note, setNote] = useState(idea?.note ?? "");
  if (!idea)
    return (
      <Empty title="Không tìm thấy ý tưởng">
        <Link to="/ideas">Về hàng chờ ý tưởng</Link>
      </Empty>
    );

  const approve = () => navigate(`/projects/${approveIdea(idea)}`);
  return (
    <div className="page">
      <Link to="/ideas" className="back">← Hàng chờ ý tưởng</Link>
      <header className="page-head">
        <div>
          <span className="ds-caption">{idea.platform} · {idea.source}</span>
          <h1 className="ds-h2">{idea.title}</h1>
        </div>
        <StatusBadge status={IDEA_BADGE[idea.status]}>{IDEA_LABEL[idea.status]}</StatusBadge>
      </header>
      <div className="metrics">
        {[
          ["Lượt xem", idea.views],
          ["Tốc độ tăng", idea.growth],
          ["Điểm đánh giá", idea.score ?? "Chưa chấm (thêm tay)"],
        ].map(([label, v]) => (
          <div key={label} className="ds-card metric">
            <span className="ds-caption">{label}</span>
            <b className="ds-mono">{v}</b>
          </div>
        ))}
      </div>
      <div className="row">
        {idea.tags.map((t) => (
          <span key={t} className="ds-badge">{t}</span>
        ))}
      </div>
      <div className="ds-field">
        <label className="ds-label" htmlFor="idea-note">Ghi chú review</label>
        <textarea id="idea-note" className="ds-textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="row">
        {idea.status === "pending" && (
          <>
            <button className="ds-btn ds-btn--approve" onClick={approve}>Duyệt & tạo project</button>
            <button className="ds-btn ds-btn--danger" onClick={() => rejectIdea(idea.id)}>Loại</button>
          </>
        )}
        {idea.status === "approved" && idea.projectId && (
          <Link className="ds-btn ds-btn--primary" to={`/projects/${idea.projectId}`}>Mở project</Link>
        )}
        {idea.status === "rejected" && (
          <button className="ds-btn ds-btn--secondary" onClick={() => restoreIdea(idea.id)}>Khôi phục về chờ duyệt</button>
        )}
      </div>
    </div>
  );
}

export function AddIdeaForm({ onAdd, onCancel }) {
  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState(PLATFORMS[0]);
  const [tags, setTags] = useState("");
  const [note, setNote] = useState("");
  const submit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAdd({ title: title.trim(), platform, tags: tags.split(",").map((t) => t.trim()).filter(Boolean), note: note.trim() });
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
            <label className="ds-label" htmlFor="new-note">Ghi chú cho Đạo diễn</label>
            <textarea id="new-note" className="ds-textarea" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Góc nhìn, tham khảo, độ dài mong muốn…" />
          </div>
        </div>
        <span className="ds-help">Ý tưởng thêm tay vào tab Chờ duyệt, chưa có số liệu trend và chưa được chấm điểm.</span>
        <div className="row">
          <button className="ds-btn ds-btn--primary" type="submit" disabled={!title.trim()}>Thêm vào hàng chờ</button>
          <button className="ds-btn ds-btn--ghost" type="button" onClick={onCancel}>Huỷ</button>
        </div>
      </div>
    </form>
  );
}
