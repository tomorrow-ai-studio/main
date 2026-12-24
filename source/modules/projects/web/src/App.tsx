import { AppShell, Empty, useApi } from "@studio/web";
import { Link, Route, Routes } from "react-router-dom";
import { AccountsPage } from "./pages/Accounts";
import { ProjectDetailPage } from "./pages/ProjectDetail";
import { ProjectsPage } from "./pages/Projects";
import type { Project } from "./types";

export function App() {
  const active = useApi<Project[]>("/projects/api/projects?filter=active");
  return (
    <AppShell
      active="projects"
      nav={[
        { to: "/", label: "Dự án", badge: active.data?.length, end: true },
        ...(active.data ?? []).slice(0, 5).map((p) => ({ to: `/${p.id}`, label: `· ${p.title}` })),
        { to: "/settings/accounts", label: "Tài khoản đăng bài" },
      ]}
    >
      <Routes>
        <Route path="/" element={<ProjectsPage />} />
        <Route path="/settings/accounts" element={<AccountsPage />} />
        <Route path="/:id" element={<ProjectDetailPage />} />
        <Route path="*" element={<Empty title="Không tìm thấy trang"><Link to="/">Về danh sách dự án</Link></Empty>} />
      </Routes>
    </AppShell>
  );
}
