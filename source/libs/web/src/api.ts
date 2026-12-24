// fetch JSON cùng origin (oauth2-proxy giữ cookie phiên). Lỗi HTTP → ném Error có status.
export class ApiError extends Error { constructor(public status: number, msg: string) { super(msg); } }

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { ...(init.json !== undefined ? { "content-type": "application/json" } : {}), ...init.headers },
    body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
    credentials: "same-origin",
  });
  if (res.status === 401) { location.href = "/oauth2/start?rd=" + encodeURIComponent(location.pathname); throw new ApiError(401, "login"); }
  if (!res.ok) throw new ApiError(res.status, await res.text());
  return res.status === 204 ? (undefined as T) : res.json();
}

/** Lắng nghe SSE; trả hàm huỷ. */
export function subscribe(path: string, onEvent: (kind: string, data: unknown) => void, kinds: string[]) {
  const es = new EventSource(path, { withCredentials: true });
  for (const k of kinds) es.addEventListener(k, (e) => onEvent(k, JSON.parse((e as MessageEvent).data || "{}")));
  return () => es.close();
}
