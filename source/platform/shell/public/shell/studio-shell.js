// <studio-shell active="ideas">…</studio-shell>: thanh điều hướng chung. Không phụ thuộc framework.
const MODULES = [
  ["ideas", "Ý tưởng", "/ideas/"],
  ["projects", "Dự án", "/projects/"],
  ["ai", "AI", "/ai/"],
];

class StudioShell extends HTMLElement {
  connectedCallback() {
    const active = this.getAttribute("active");
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host { display: block; }
        nav { display: flex; gap: 4px; align-items: center; padding: 8px 16px; border-bottom: 1px solid #8884; font: 14px system-ui, sans-serif; }
        a { color: inherit; text-decoration: none; padding: 6px 10px; border-radius: 8px; }
        a[aria-current] { background: #8882; font-weight: 600; }
        .brand { font-weight: 700; margin-right: 12px; }
        .sp { flex: 1; }
      </style>
      <nav>
        <span class="brand">Studio</span>
        ${MODULES.map(([k, l, h]) => `<a href="${h}" ${k === active ? 'aria-current="page"' : ""}>${l}</a>`).join("")}
        <span class="sp"></span>
        <a href="/oauth2/sign_out">Đăng xuất</a>
      </nav>
      <slot></slot>`;
  }
}
customElements.define("studio-shell", StudioShell);
