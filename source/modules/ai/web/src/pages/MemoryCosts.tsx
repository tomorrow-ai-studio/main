import { Empty, ErrorNote, Metric, api, useAction, useApi, usd } from "@studio/web";
import { useState } from "react";
import { SettingsHead } from "../head";
import type { CostRow, Lesson } from "../types";

export function MemoryPage() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const lessons = useApi<Lesson[]>(`/ai/api/memory${search ? `?q=${encodeURIComponent(search)}` : ""}`);
  const act = useAction();
  const [edit, setEdit] = useState<Lesson | null>(null);
  const save = () => edit && act.run(async () => {
    await api(`/ai/api/memory/${edit.id}`, { method: "PUT", json: { topic: edit.topic, text: edit.text, tags: edit.tags } });
    setEdit(null);
    await lessons.reload();
  });
  const remove = (l: Lesson) => confirm("Xoá bài học này?") && act.run(async () => { await api(`/ai/api/memory/${l.id}`, { method: "DELETE" }); await lessons.reload(); });
  return (
    <div className="page">
      <SettingsHead title="Bộ nhớ">Bài học Đạo diễn rút ra sau mỗi dự án (từ quyết định duyệt, góp ý trả lại, số liệu sau khi đăng). Agent tra bộ nhớ khi làm việc. Sửa hoặc xoá bài học sai.</SettingsHead>
      <ErrorNote error={act.error ?? lessons.error} />
      <form className="row settings-body" onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }}>
        <input className="ds-input toolbar__search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm trong bộ nhớ" />
        <button className="ds-btn ds-btn--secondary" type="submit">Tìm</button>
      </form>
      {(lessons.data ?? []).length === 0 ? <Empty title={lessons.loading ? "Đang tải…" : "Chưa có bài học nào"}>Bộ nhớ đầy dần sau các dự án đã xong.</Empty> : (
        <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
          {lessons.data!.map((l) => (
            <li key={l.id} className="ds-card panel">
              {edit?.id === l.id ? (
                <>
                  <input className="ds-input" value={edit.topic} onChange={(e) => setEdit({ ...edit, topic: e.target.value })} aria-label="Chủ đề" />
                  <textarea className="ds-textarea" rows={3} value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} aria-label="Nội dung" />
                  <input className="ds-input" value={edit.tags.join(", ")} onChange={(e) => setEdit({ ...edit, tags: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} aria-label="Nhãn" />
                  <div className="row">
                    <button className="ds-btn ds-btn--primary ds-btn--sm" disabled={act.busy} onClick={save}>Lưu</button>
                    <button className="ds-btn ds-btn--ghost ds-btn--sm" onClick={() => setEdit(null)}>Huỷ</button>
                  </div>
                </>
              ) : (
                <>
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <b>{l.topic}</b>
                    <span className="row">
                      <button className="ds-btn ds-btn--ghost ds-btn--sm" onClick={() => setEdit(l)}>Sửa</button>
                      <button className="ds-btn ds-btn--danger ds-btn--sm" onClick={() => remove(l)}>Xoá</button>
                    </span>
                  </div>
                  <p style={{ margin: 0 }}>{l.text}</p>
                  <span className="ds-caption">{l.source}{l.tags.length ? ` · ${l.tags.join(", ")}` : ""}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const GROUPS: [string, string][] = [["module", "Module"], ["project", "Dự án"], ["agent", "Agent"], ["provider", "Provider"], ["day", "Ngày"]];

export function CostsPage() {
  const [g, setG] = useState("module");
  const rows = useApi<CostRow[]>(`/ai/api/costs?group_by=${g}`);
  const list = [...(rows.data ?? [])].sort((a, b) => (g === "day" ? (b.key ?? "").localeCompare(a.key ?? "") : b.usd - a.usd));
  const total = list.reduce((s, r) => s + r.usd, 0);
  const max = Math.max(0.0001, ...list.map((r) => r.usd));
  return (
    <div className="page">
      <SettingsHead title="Chi phí">Mọi lần gọi model đi qua LiteLLM và được ghi theo virtual key (dự án hoặc job).</SettingsHead>
      <ErrorNote error={rows.error} />
      <div className="metrics settings-body">
        <Metric label="Tổng" value={usd(total)} />
        <Metric label="Số nhóm" value={list.length} />
      </div>
      <div className="ds-segmented" role="group" aria-label="Nhóm theo">
        {GROUPS.map(([k, l]) => <button key={k} type="button" aria-pressed={g === k} onClick={() => setG(k)}>{l}</button>)}
      </div>
      <div className="ds-table-wrap">
        <table className="ds-table">
          <thead><tr><th>{GROUPS.find(([k]) => k === g)?.[1]}</th><th style={{ width: "50%" }} /><th className="num">USD</th></tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.key ?? "_"}>
                <td>{g === "project" && r.key ? <a className="ds-mono" href={`/projects/${r.key}`}>{r.key}</a> : <span className="ds-mono">{r.key ?? "(không có)"}</span>}</td>
                <td><div className="ds-progress" aria-hidden="true"><span style={{ width: `${(r.usd / max) * 100}%` }} /></div></td>
                <td className="num">{usd(r.usd)}</td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={3} className="ds-caption">Chưa có chi phí nào.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
