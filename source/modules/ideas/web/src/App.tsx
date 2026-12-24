import { AppShell, Empty, useApi } from "@studio/web";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { IdeaDetailPage, IdeasPage } from "./pages/Ideas";
import { ScoutPage } from "./pages/Scout";
import type { IdeaRow } from "./types";

export function App() {
  const pending = useApi<IdeaRow[]>("/ideas/api/ideas?status=pending");
  return (
    <AppShell
      active="ideas"
      nav={[
        { to: "/", label: "Hàng chờ ý tưởng", badge: pending.data?.length, end: true },
        { to: "/settings", label: "Cài đặt Trinh sát" },
      ]}
    >
      <Routes>
        <Route path="/" element={<IdeasPage onChange={pending.reload} />} />
        <Route path="/settings" element={<ScoutPage />} />
        <Route path="/:id" element={<IdeaDetailPage onChange={pending.reload} />} />
        <Route path="/index.html" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Empty title="Không tìm thấy trang"><Link to="/">Về hàng chờ ý tưởng</Link></Empty>} />
      </Routes>
    </AppShell>
  );
}
