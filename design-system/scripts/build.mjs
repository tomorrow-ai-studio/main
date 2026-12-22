#!/usr/bin/env node
// Sinh dist/ từ tokens/tokens.json. Không cần dependency.
//   node scripts/build.mjs          # build + kiểm tra tương phản (fail nếu < ngưỡng)
//   node scripts/build.mjs --check  # chỉ kiểm tra tương phản
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = JSON.parse(readFileSync(join(ROOT, "tokens/tokens.json"), "utf8"));
const OUT = join(ROOT, "dist");
const P = "--ds-";

// ---------- resolve {a.b.c} references ----------
const get = (path) => path.split(".").reduce((o, k) => o?.[k], SRC);
const resolve = (v, seen = []) => {
  if (typeof v !== "string") return v;
  const m = v.match(/^\{(.+)\}$/);
  if (!m) return v;
  if (seen.includes(m[1])) throw new Error(`Vòng tham chiếu: ${[...seen, m[1]].join(" -> ")}`);
  const t = get(m[1]);
  if (!t || t.$value === undefined) throw new Error(`Không tìm thấy token: ${m[1]}`);
  return resolve(t.$value, [...seen, m[1]]);
};

// flatten {a:{b:{$value}}} -> [["a-b", value]]
const flat = (obj, prefix = []) =>
  Object.entries(obj).flatMap(([k, v]) => {
    if (k.startsWith("$") || typeof v !== "object" || v === null || Array.isArray(v)) return [];
    if ("$value" in v) return [[[...prefix, k].join("-"), resolve(v.$value)]];
    return flat(v, [...prefix, k]);
  });

const primitives = flat(SRC.primitive.color).map(([k, v]) => [`${k}`, v]);
const light = flat(SRC.semantic.light);
const dark = flat(SRC.semantic.dark);
const steps = flat(SRC.step).map(([k, v]) => [`step-${k}`, v]);
const statics = [
  ...flat(SRC.font, ["font"]).map(([k, v]) => [k.replace(/^font-family-/, "font-"), v]),
  ...flat(SRC.space, ["space"]),
  ...flat(SRC.radius, ["radius"]),
  ...flat(SRC.motion, ["motion"]).map(([k, v]) => [k.replace(/^motion-/, ""), v]),
  ...flat(SRC.z, ["z"]),
  ...flat(SRC.aspect, ["aspect"]),
  ...flat(SRC.layout, ["layout"]),
];
const shadowLight = flat(SRC.shadow.light, ["shadow"]);
const shadowDark = flat(SRC.shadow.dark, ["shadow"]);

// ---------- contrast (WCAG 2.x) ----------
const lum = (hex) => {
  const n = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
let failed = 0;
const report = [];
for (const [mode, list] of [["light", light], ["dark", dark]]) {
  const map = Object.fromEntries(list);
  for (const [fg, bg, min = 4.5] of SRC.contrast.pairs) {
    const r = ratio(map[fg], map[bg]);
    const ok = r >= min;
    if (!ok) failed++;
    report.push(`${ok ? "ok  " : "FAIL"} ${mode.padEnd(5)} ${fg.padEnd(20)} on ${bg.padEnd(20)} ${r.toFixed(2)} (>= ${min})`);
  }
}
console.log(report.join("\n"));
if (failed) {
  console.error(`\n${failed} cặp màu không đạt tương phản.`);
  process.exit(1);
}
if (process.argv.includes("--check")) process.exit(0);

// ---------- dist/tokens.css ----------
const decl = (list, indent = "  ") => list.map(([k, v]) => `${indent}${P}${k}: ${v};`).join("\n");
const css = `/* AUTO-GENERATED từ tokens/tokens.json - đừng sửa tay. Chạy: node scripts/build.mjs */
:root {
  color-scheme: light;
${decl(primitives)}
${decl(steps)}
${decl(statics)}
${decl(light)}
${decl(shadowLight)}
}

/* Theme tối: đặt data-theme="dark" trên <html> hoặc bất kỳ phần tử nào */
[data-theme="dark"] {
  color-scheme: dark;
${decl(dark)}
${decl(shadowDark)}
}

/* Theme sáng cục bộ (vd. vùng preview trong trang tối) */
[data-theme="light"] {
  color-scheme: light;
${decl(light)}
${decl(shadowLight)}
}

/* Không đặt data-theme => theo hệ điều hành */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) {
    color-scheme: dark;
${decl(dark, "    ")}
${decl(shadowDark, "    ")}
  }
}
`;

// ---------- dist/tailwind.css (Tailwind v4) ----------
// text-* đổi thành fg-* để tránh class kiểu "text-text-muted"
const twName = (k) => k.replace(/^text(?=$|-)/, "fg");
const tw = `/* AUTO-GENERATED. Dùng với Tailwind v4:
 *   @import "tailwindcss";
 *   @import "@studio/design-system/dist/tokens.css";
 *   @import "@studio/design-system/dist/tailwind.css";
 * => bg-surface, text-fg-muted, border-border, bg-accent, text-status-awaiting-fg, rounded-md, font-mono...
 */
@theme inline {
${light.map(([k]) => `  --color-${twName(k)}: var(${P}${k});`).join("\n")}
${steps.map(([k]) => `  --color-${k}: var(${P}${k});`).join("\n")}
  --font-sans: var(${P}font-sans);
  --font-mono: var(${P}font-mono);
${flat(SRC.radius).map(([k]) => `  --radius-${k}: var(${P}radius-${k});`).join("\n")}
${flat(SRC.shadow.light).map(([k]) => `  --shadow-${k}: var(${P}shadow-${k});`).join("\n")}
${flat(SRC.aspect).map(([k]) => `  --aspect-${k}: var(${P}aspect-${k});`).join("\n")}
  --ease-standard: var(${P}ease-standard);
  --ease-emphasized: var(${P}ease-emphasized);
}
`;

// ---------- dist/tokens.ts + tokens.json (giá trị đã resolve, cho JS/Remotion) ----------
const obj = (list) => Object.fromEntries(list);
const resolved = {
  primitive: obj(primitives),
  light: { ...obj(light), ...obj(shadowLight) },
  dark: { ...obj(dark), ...obj(shadowDark) },
  step: Object.fromEntries(Object.entries(SRC.step).filter(([k]) => !k.startsWith("$"))
    .map(([k, v]) => [k, { color: v.$value, label: v.label }])),
  static: obj(statics),
};
const ts = `// AUTO-GENERATED từ tokens/tokens.json - đừng sửa tay.
export const tokens = ${JSON.stringify(resolved, null, 2)} as const;
export type StepKey = keyof typeof tokens.step;
export type ThemeName = "light" | "dark";
/** Tham chiếu CSS variable, vd. cssVar("accent") => "var(--ds-accent)" */
export const cssVar = (name: string) => \`var(${P}\${name})\`;
`;

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "tokens.css"), css);
writeFileSync(join(OUT, "tailwind.css"), tw);
writeFileSync(join(OUT, "tokens.ts"), ts);
writeFileSync(join(OUT, "tokens.json"), JSON.stringify(resolved, null, 2) + "\n");
console.log(`\nĐã sinh dist/: tokens.css, tailwind.css, tokens.ts, tokens.json`);
