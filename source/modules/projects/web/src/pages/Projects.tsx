import { Empty, ErrorNote, StatusBadge, useApi } from "@studio/web";
import { useState } from "react";
import { Link } from "react-router-dom";
import { PROJECT_STATUS } from "../vocab";
import type { Project } from "../types";

const FILTERS: ["active" | "done" | "all", string][] = [["active", "Đang làm"], ["done", "Xong / đã huỷ"], ["all", "Tất cả"]];

export function ProjectsPage() {
  const [filter, setFilter] = useState<"active" | "done" | "all">("active");
  const list = useApi<Project[]>(`/projects/api/projects?filter=${filter}`);
  const rows = list.data ?? [];
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="ds-h2">Dự án</h1>
          <p className="ds-muted">Mỗi dự án đi qua 5 giai đoạn. Đạo diễn tự giao việc, bạn duyệt ở các mốc khoá. Dự án mới tạo khi bạn duyệt một <a href="/ideas/">ý tưởng</a>.</p>
        </div>
      </header>
      <ErrorNote error={list.error} />
      <div className="ds-segmented" role="group" aria-label="Lọc dự án">
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
        ))}
      </div>
      {rows.length === 0 ? (
        <Empty title={list.loading ? "Đang tải…" : "Không có dự án nào ở mục này"}>{!list.loading && "Duyệt một ý tưởng để tạo dự án, hoặc chọn mục lọc khác."}</Empty>
      ) : (
        <div className="grid-cards">
          {rows.map((p) => {
            const st = PROJECT_STATUS[p.status] ?? { label: p.status, badge: "draft" as const };
            return (
              <Link key={p.id} to={`/${p.id}`} className="ds-card ds-card--interactive">
                <div className="ds-card__body">
                  <div className="idea-card__top">
                    <span className="ds-mono ds-caption">{p.id}</span>
                    <StatusBadge status={st.badge}>{st.label}</StatusBadge>
                  </div>
                  <p className="ds-card__title">{p.title}</p>
                  <div className="ds-card__meta">
                    <span>{p.format.ratio} · {p.format.durationS} giây · {p.format.platforms.join(", ")}</span>
                    <span className="ds-mono">trần ${p.budgetCap}</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
