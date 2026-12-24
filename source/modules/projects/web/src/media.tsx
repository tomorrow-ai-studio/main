// Hiện media của artifact qua /ai/media/<id> (module AI chuyển hướng tới URL ký sẵn trên MinIO).
const VIDEO_KINDS = new Set(["take", "video", "shot", "animatic", "edit", "rendition", "audio_mix"]);
const AUDIO_KINDS = new Set(["voice", "audio", "music", "sfx", "sound"]);

export function Media({ path, kind, mime, label, ratio }: { path: string | null; kind: string; mime?: unknown; label: string; ratio?: string }) {
  if (!path) return <div className="ds-frame" data-aspect={ratio === "9:16" ? "vertical" : undefined}><span className="ds-frame__tc">chưa có media</span></div>;
  const m = typeof mime === "string" ? mime : "";
  if (m.startsWith("audio/") || (!m && AUDIO_KINDS.has(kind))) return <audio controls preload="none" src={path} aria-label={label} style={{ width: "100%" }} />;
  if (m.startsWith("video/") || (!m && VIDEO_KINDS.has(kind)))
    return <video controls preload="metadata" playsInline src={path} aria-label={label} style={{ width: "100%", aspectRatio: ratio?.replace(":", "/"), background: "var(--ds-viewer)", borderRadius: "var(--ds-radius-sm)" }} />;
  return <img src={path} alt={label} loading="lazy" style={{ width: "100%", aspectRatio: ratio?.replace(":", "/"), objectFit: "cover", borderRadius: "var(--ds-radius-sm)" }} />;
}
