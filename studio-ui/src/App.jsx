import { Link, NavLink, Navigate, Route, Routes } from "react-router-dom";
import { Empty } from "./components.jsx";
import { IdeaDetailPage, IdeasPage } from "./pages/Ideas.jsx";
import { ProjectDetailPage, ProjectsPage } from "./pages/Projects.jsx";
import { DefaultsPage, NewProviderPage, ProviderDetailRoute, ProvidersPage, SettingsLayout, settingsErrorCount } from "./pages/Settings.jsx";
import { ScoutPage } from "./pages/Scout.jsx";
import { GuidePage } from "./pages/Guide.jsx";
import { NewToolPage, ToolDetailRoute, ToolsPage } from "./pages/Tools.jsx";
import { toolState } from "./tools.js";
import { useStore } from "./store.jsx";

export default function App() {
  const { ideas, projects, providers, tools } = useStore();
  const pending = ideas.filter((i) => i.status === "pending").length;
  const active = projects.filter((p) => p.status !== "cancelled");
  const errors = settingsErrorCount(providers) + tools.filter((t) => toolState(t) === "error").length;

  return (
    <div className="app-shell">
      <aside className="app-side">
        <div className="brand"><i />Studio</div>
        <small>Module</small>
        <NavLink to="/ideas">Hàng chờ ý tưởng <span className="ds-caption">{pending}</span></NavLink>
        <NavLink to="/projects">Dự án <span className="ds-caption">{active.length}</span></NavLink>
        <NavLink to="/guide">Hướng dẫn</NavLink>
        <NavLink to="/settings">
          Cài đặt
          {errors > 0 && <span className="ds-badge" data-status="failed" title={`${errors} provider hoặc công cụ vẽ đang lỗi`}>{errors}</span>}
        </NavLink>
        <small>Dự án gần đây</small>
        {projects.slice(0, 5).map((p) => (
          <NavLink key={p.id} to={`/projects/${p.id}`} className="nav-sub">{p.title}</NavLink>
        ))}
      </aside>
      <main className="app-main">
        <Routes>
          <Route path="/" element={<Navigate to="/ideas" replace />} />
          <Route path="/ideas" element={<IdeasPage />} />
          <Route path="/ideas/:id" element={<IdeaDetailPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/projects/:id" element={<ProjectDetailPage />} />
          <Route path="/guide" element={<GuidePage />} />
          <Route path="/guide/:gid" element={<GuidePage />} />
          <Route path="/settings" element={<SettingsLayout />}>
            <Route index element={<Navigate to="/settings/providers" replace />} />
            <Route path="providers" element={<ProvidersPage />} />
            <Route path="providers/new" element={<NewProviderPage />} />
            <Route path="providers/:pid" element={<ProviderDetailRoute />} />
            <Route path="tools" element={<ToolsPage />} />
            <Route path="tools/new" element={<NewToolPage />} />
            <Route path="tools/:tid" element={<ToolDetailRoute />} />
            <Route path="defaults" element={<DefaultsPage />} />
            <Route path="scout" element={<ScoutPage />} />
          </Route>
          <Route
            path="*"
            element={
              <Empty title="Không tìm thấy trang">
                <Link to="/ideas">Về hàng chờ ý tưởng</Link>
              </Empty>
            }
          />
        </Routes>
      </main>
    </div>
  );
}
