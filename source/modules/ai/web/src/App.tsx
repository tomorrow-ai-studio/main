import { AppShell, Empty, useApi } from "@studio/web";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { AgentsPage } from "./pages/Agents";
import { CostsPage, MemoryPage } from "./pages/MemoryCosts";
import { DefaultsPage } from "./pages/Defaults";
import { NewProviderPage, ProviderDetailPage, ProvidersPage } from "./pages/Providers";
import { RunDetailPage, RunsPage } from "./pages/Runs";
import { ToolDetailPage, ToolsPage } from "./pages/Tools";
import type { Provider } from "./types";

export function App() {
  const providers = useApi<Provider[]>("/ai/api/providers");
  const errors = (providers.data ?? []).filter((p) => p.enabled && p.status === "error").length;
  return (
    <AppShell
      active="ai"
      nav={[
        { to: "/providers", label: "AI model provider", badge: errors ? <span className="ds-badge" data-status="failed">{errors}</span> : undefined },
        { to: "/defaults", label: "Model mặc định" },
        { to: "/agents", label: "Agent" },
        { to: "/runs", label: "Lần chạy" },
        { to: "/tools", label: "Công cụ vẽ" },
        { to: "/memory", label: "Bộ nhớ" },
        { to: "/costs", label: "Chi phí" },
      ]}
    >
      <Routes>
        <Route path="/" element={<Navigate to="/providers" replace />} />
        <Route path="/providers" element={<ProvidersPage />} />
        <Route path="/providers/new" element={<NewProviderPage onChange={providers.reload} />} />
        <Route path="/providers/:pid" element={<ProviderDetailPage onChange={providers.reload} />} />
        <Route path="/defaults" element={<DefaultsPage />} />
        <Route path="/agents" element={<AgentsPage />} />
        <Route path="/runs" element={<RunsPage />} />
        <Route path="/runs/:rid" element={<RunDetailPage />} />
        <Route path="/tools" element={<ToolsPage />} />
        <Route path="/tools/:tid" element={<ToolDetailPage />} />
        <Route path="/memory" element={<MemoryPage />} />
        <Route path="/costs" element={<CostsPage />} />
        <Route path="*" element={<Empty title="Không tìm thấy trang"><Link to="/providers">Về AI model provider</Link></Empty>} />
      </Routes>
    </AppShell>
  );
}

