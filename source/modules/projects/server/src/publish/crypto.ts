// Mã hoá token và client secret bằng AES-256-GCM. ACCOUNTS_KEY: 32 byte base64 trong Secret projects-env.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { config } from "../config";

function key() {
  if (!config.ACCOUNTS_KEY) throw new Error("thiếu ACCOUNTS_KEY (32 byte base64) trong Secret projects-env");
  const k = Buffer.from(config.ACCOUNTS_KEY, "base64");
  if (k.length !== 32) throw new Error("ACCOUNTS_KEY phải dài 32 byte");
  return k;
}

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), enc.toString("base64")].join(".");
}

export function open(sealed: string): string {
  const [v, iv, tag, enc] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !enc) throw new Error("định dạng mã hoá lạ");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(enc, "base64")), d.final()]).toString("utf8");
}
