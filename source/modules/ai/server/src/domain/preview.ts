// Bản chữ ngắn của output task để trang Project hiển thị (kịch bản, QC, thiết kế…).
export function previewText(kind: string, out: unknown): string {
  const o = (out ?? {}) as Record<string, any>;
  switch (kind) {
    case "script":
      return [`# ${o.title ?? ""}`, `Hook: ${o.hook ?? ""}`, ...((o.scenes ?? []) as any[]).map((s) => `[${s.no}] (${s.durationS}s) ${s.visual}\nVO: ${s.vo}${s.onScreenText ? `\nChữ: ${s.onScreenText}` : ""}`), `CTA: ${o.cta ?? ""}`].join("\n\n");
    case "brief":
      return Object.entries(o).map(([k, v]) => `${k}: ${v}`).join("\n");
    case "qc":
      return [o.pass ? "Đạt" : "Chưa đạt", ...((o.issues ?? []) as any[]).map((i) => `- [${i.severity}] ${i.where}: ${i.problem} → ${i.fix}`)].join("\n");
    case "characters": case "scenes":
      return ((o.items ?? []) as any[]).map((i) => `${i.name}: ${i.description}`).join("\n");
    case "style":
      return [`Bảng màu: ${(o.palette ?? []).join(" ")}`, `Ánh sáng: ${o.lighting ?? ""}`, o.styleNotes ?? ""].join("\n");
    case "storyboard":
      return ((o.shots ?? []) as any[]).map((s) => `${s.no} (${s.durationS}s, ${s.camera}, ${s.motion}) ${s.description}`).join("\n");
    case "voice":
      return ((o.lines ?? []) as any[]).map((l) => `[${l.sceneNo}] ${l.text}`).join("\n");
    case "subtitles":
      return String(o.srt ?? "");
    default:
      return JSON.stringify(out, null, 2).slice(0, 4000);
  }
}
