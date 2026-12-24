// Chạy trong pod render (không có credential, mạng chỉ ra MinIO).
// INPUT_URL (GET) → { code, props, fps, durationInFrames, width, height, still }
// OUTPUT_URL (PUT), LOG_URL (PUT), OUTPUT_KIND (mp4|png), ALLOWED_IMPORTS (danh sách, phẩy)
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const env = process.env;
const DIR = new URL("./project", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const logs = [];
const log = (...a) => { const l = a.join(" "); logs.push(l); console.log(l); };
const putText = (url, text) => fetch(url, { method: "PUT", headers: { "content-type": "text/plain" }, body: text }).catch(() => {});

async function main() {
  const input = await (await fetch(env.INPUT_URL)).json();
  const allowed = new Set(["react", "remotion", ...(env.ALLOWED_IMPORTS || "@remotion/shapes,@remotion/transitions,@remotion/google-fonts").split(",").filter(Boolean)]);

  // 1. Chặn import ngoài danh sách (không fs, child_process, fetch module lạ…)
  const imports = [...input.code.matchAll(/(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1] || m[2] || m[3]);
  const denied = imports.filter((s) => !allowed.has(s) && ![...allowed].some((a) => s.startsWith(a + "/")));
  if (denied.length) { log("IMPORT_DENIED", denied.join(", "), "| cho phép:", [...allowed].join(", ")); throw new Error("import"); }
  if (/\b(process|globalThis\.fetch|eval|Function\()\b/.test(input.code)) { log("IMPORT_DENIED dùng API bị cấm (process/eval/Function)"); throw new Error("api"); }

  writeFileSync(join(DIR, "src/Video.tsx"), input.code);

  // 2. Kiểm tra kiểu
  try {
    execFileSync(process.execPath, [join(DIR, "../node_modules/typescript/bin/tsc"), "-p", join(DIR, "tsconfig.json")], { stdio: "pipe" });
  } catch (e) {
    log("TYPECHECK_ERROR\n" + String(e.stdout || e.message).slice(0, 3500));
    throw new Error("tsc");
  }

  // 3. Render
  const meta = { fps: input.fps ?? 30, durationInFrames: input.durationInFrames ?? 150, width: input.width ?? 1080, height: input.height ?? 1920 };
  const serveUrl = await bundle({ entryPoint: join(DIR, "src/index.tsx"), webpackOverride: (c) => c });
  const composition = { ...(await selectComposition({ serveUrl, id: "Main", inputProps: input.props ?? {} })), ...meta };
  const out = `/tmp/out.${env.OUTPUT_KIND || "mp4"}`;
  const chromiumOptions = { gl: "swangle" };
  if (input.still) await renderStill({ composition, serveUrl, output: out, inputProps: input.props ?? {}, chromiumOptions });
  else await renderMedia({ composition, serveUrl, codec: "h264", outputLocation: out, inputProps: input.props ?? {}, chromiumOptions,
    onProgress: ({ progress }) => { if (Math.round(progress * 100) % 20 === 0) log(`progress ${Math.round(progress * 100)}%`); } });

  // 4. Đẩy kết quả
  const body = readFileSync(out);
  const res = await fetch(env.OUTPUT_URL, { method: "PUT", headers: { "content-type": input.still ? "image/png" : "video/mp4" }, body });
  if (!res.ok) throw new Error(`upload ${res.status}`);
  log("DONE", body.length, "bytes");
}

main()
  .then(() => putText(env.LOG_URL, logs.join("\n")))
  .catch(async (e) => { log("FAILED", e?.message ?? e); await putText(env.LOG_URL, logs.join("\n")); process.exit(1); });
