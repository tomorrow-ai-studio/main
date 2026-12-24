// Khung trang chung cho cả 3 module: thanh bên có link sang module khác (thẻ <a>, tải trang mới)
// và link trong module (NavLink của React Router).
import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { MODULES } from "./shell";

export interface NavItem { to: string; label: string; badge?: ReactNode; end?: boolean }

export function AppShell({ active, nav, children }: { active: (typeof MODULES)[number]["key"]; nav: NavItem[]; children: ReactNode }) {
  return (
    <div className="app-shell">
      <aside className="app-side">
        <div className="brand"><i />Studio</div>
        {MODULES.map((m) => (
          <div key={m.key} className="app-side__group">
            <small>{m.label}</small>
            {m.key === active ? (
              nav.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.end}>
                  {n.label} {n.badge != null && <span className="ds-caption">{n.badge}</span>}
                </NavLink>
              ))
            ) : (
              <a href={m.href}>Mở {m.label.toLowerCase()}</a>
            )}
          </div>
        ))}
        <small>Tài khoản</small>
        <a href="/oauth2/sign_out">Đăng xuất</a>
      </aside>
      <main className="app-main">{children}</main>
    </div>
  );
}
