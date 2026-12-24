// Chọn công cụ render còn slot, đang bật, đúng loại; ưu tiên công cụ đang rảnh nhất.
export interface ToolRow { id: string; kind: string; enabled: boolean; concurrency: number }

export function pickTool<T extends ToolRow>(tools: T[], kind: string, load: Record<string, number>): T | undefined {
  return tools
    .filter((t) => t.enabled && t.kind === kind && (load[t.id] ?? 0) < t.concurrency)
    .sort((a, b) => (load[a.id] ?? 0) / a.concurrency - (load[b.id] ?? 0) / b.concurrency)[0];
}
