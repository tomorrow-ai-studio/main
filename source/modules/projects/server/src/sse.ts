// Hub SSE trong tiến trình: handler sự kiện gọi notify sau khi cập nhật bản sao.
// TODO: nhiều replica projects-api → dùng LISTEN/NOTIFY của Postgres để phát chéo.
import type { FastifyReply } from "fastify";

const clients = new Map<string, Set<FastifyReply>>();

export function attach(projectId: string, reply: FastifyReply) {
  reply.hijack();
  reply.raw.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
  reply.raw.write(": ok\n\n");
  const set = clients.get(projectId) ?? new Set();
  set.add(reply);
  clients.set(projectId, set);
  const ping = setInterval(() => reply.raw.write(": ping\n\n"), 25_000);
  reply.raw.on("close", () => { clearInterval(ping); set.delete(reply); });
}

export function notify(projectId: string, kind: string, data: unknown = {}) {
  for (const r of clients.get(projectId) ?? []) r.raw.write(`event: ${kind}\ndata: ${JSON.stringify(data)}\n\n`);
}
