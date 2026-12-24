// Fastify dùng chung: /healthz, /readyz, /metrics, người dùng từ header oauth2-proxy.
import Fastify, { type FastifyRequest } from "fastify";
import client from "prom-client";

export interface ServerOpts { module: string; basePath?: string; ready?: () => Promise<boolean> }

export function makeServer({ module, ready }: ServerOpts) {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? "info", base: { module } } });
  const registry = new client.Registry();
  client.collectDefaultMetrics({ register: registry, labels: { module } });

  app.get("/healthz", async () => ({ ok: true }));
  app.get("/readyz", async (_req, reply) => {
    const ok = ready ? await ready().catch(() => false) : true;
    return reply.code(ok ? 200 : 503).send({ ok });
  });
  app.get("/metrics", async (_req, reply) => reply.type(registry.contentType).send(await registry.metrics()));
  return { app, registry };
}

/** oauth2-proxy đặt X-Auth-Request-Email / X-Forwarded-Email; local dev dùng "dev@local". */
export function currentUser(req: FastifyRequest): string {
  const h = req.headers["x-auth-request-email"] ?? req.headers["x-forwarded-email"];
  return (Array.isArray(h) ? h[0] : h) ?? "dev@local";
}
