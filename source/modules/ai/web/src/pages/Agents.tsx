import { ErrorNote, StatusBadge, api, useAction, useApi } from "@studio/web";
import { Fragment, useState } from "react";
import { Link } from "react-router-dom";
import { SettingsHead } from "../head";
import type { AgentDef, EvalResult } from "../types";

const ROLE: Record<string, string> = { director: "Đạo diễn", writer: "Viết", designer: "Thiết kế", audio: "Âm thanh", maker: "Sản xuất", critic: "Chấm điểm", scout: "Trinh sát", publisher: "Phát hành" };

export function AgentsPage() {
  const agents = useApi<AgentDef[]>("/ai/api/agents");
  const [results, setResults] = useState<Record<string, EvalResult>>({});
  const [open, setOpen] = useState<string | null>(null);
  const act = useAction();
  const [running, setRunning] = useState<string | null>(null);
  const runEval = (id: string) => {
    setRunning(id);
    void act.run(async () => {
      const r = await api<EvalResult>(`/ai/api/agents/${id}/eval`, { method: "POST" });
      setResults((x) => ({ ...x, [id]: r }));
      setOpen(id);
    }).finally(() => setRunning(null));
  };
  return (
    <div className="page">
      <SettingsHead title="Agent">
        Agent khai báo trong git (<span className="ds-mono">modules/ai/server/agents/*.yaml</span>, prompt ở <span className="ds-mono">prompts/</span>). Đổi qua pull request. Chạy eval để kiểm tra agent trên bộ ca mẫu trước khi dùng thật.
      </SettingsHead>
      <ErrorNote error={act.error ?? agents.error} />
      <div className="ds-table-wrap settings-body">
        <table className="ds-table">
          <thead><tr><th>Agent</th><th>Vai trò</th><th>Model</th><th>Tool được dùng</th><th>Giới hạn</th><th>Eval</th></tr></thead>
          <tbody>
            {(agents.data ?? []).map((a) => {
              const r = results[a.id];
              return (
                <Fragment key={a.id}>
                  <tr>
                    <td><b className="ds-mono">{a.id}</b><div className="ds-caption">prompt v{a.prompt.version}{a.jobContract && ` · job ${a.jobContract}`}</div></td>
                    <td>{ROLE[a.role] ?? a.role}</td>
                    <td className="ds-mono ds-caption">{a.model}</td>
                    <td className="ds-caption">{a.tools.join(", ") || "—"}</td>
                    <td className="ds-caption ds-mono">{a.limits.maxSteps} bước · ${a.limits.maxUsd} · {a.limits.timeoutS}s</td>
                    <td>
                      <div className="row">
                        <button className="ds-btn ds-btn--sm ds-btn--secondary" disabled={!!running} onClick={() => runEval(a.id)}>{running === a.id ? "Đang chạy…" : "Chạy eval"}</button>
                        {r && <button className="link-btn" onClick={() => setOpen(open === a.id ? null : a.id)}><StatusBadge status={r.passed === r.total ? "approved" : "failed"}>{r.passed}/{r.total}</StatusBadge></button>}
                        <Link className="ds-caption" to={`/runs?agent=${a.id}`}>Lần chạy</Link>
                      </div>
                    </td>
                  </tr>
                  {open === a.id && r && (
                    <tr key={`${a.id}-eval`}>
                      <td colSpan={6}>
                        <ul className="log">
                          {r.cases.map((c) => (
                            <li key={c.name}>
                              <StatusBadge status={c.pass ? "approved" : "failed"}>{c.pass ? "Đạt" : "Trượt"}</StatusBadge> <b>{c.name}</b>
                              {c.score != null && <span className="ds-mono"> · {c.score}</span>}
                              {c.notes && <span className="ds-caption"> · {c.notes}</span>}
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="ds-caption">Eval gọi model thật qua LiteLLM nên có tốn phí (tính vào nhóm chi phí "eval").</p>
    </div>
  );
}
