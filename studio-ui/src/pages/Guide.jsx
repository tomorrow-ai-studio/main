import { Link, useParams } from "react-router-dom";
import { GUIDES } from "../guides.js";
import { VideoPlayer, chaptersOf, fmtTime, guideRender, slidesDuration } from "../video.jsx";

export function GuidePage() {
  const { gid } = useParams();
  const g = GUIDES.find((x) => x.id === gid) ?? GUIDES[0];
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="ds-h2">Hướng dẫn</h1>
          <p className="ds-muted">Các video ngắn giải thích quy trình làm video của studio, từng giai đoạn và vai trò của Đạo diễn.</p>
        </div>
      </header>
      <div className="guide-layout">
        <section className="stack">
          <h2 className="ds-h3">{g.title}</h2>
          <VideoPlayer key={g.id} duration={slidesDuration(g.slides)} render={guideRender(g.slides)} ratio="16:9" label={g.title} chapters={chaptersOf(g.slides)} />
        </section>
        <nav className="guide-list" aria-label="Danh sách video hướng dẫn">
          {GUIDES.map((x, i) => (
            <Link key={x.id} to={`/guide/${x.id}`} className="guide-item" aria-current={x.id === g.id ? "page" : undefined}>
              <span className="guide-item__no ds-mono">{String(i + 1).padStart(2, "0")}</span>
              <span>
                <b>{x.title}</b>
                <span className="ds-caption"> {x.summary} · {fmtTime(slidesDuration(x.slides))}</span>
              </span>
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
