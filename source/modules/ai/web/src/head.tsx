import type { ReactNode } from "react";

export function SettingsHead({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1 className="ds-h2">{title}</h1>
        {children && <p className="ds-muted" style={{ margin: 0 }}>{children}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
  );
}
