// MinIO (S3) cho từng module: mỗi module một bucket và một access key chỉ có quyền trên bucket đó.
import { Readable } from "node:stream";
import { GetObjectCommand, HeadBucketCommand, CreateBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export interface StorageOpts {
  endpoint: string;
  bucket: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  /** URL công khai để trình duyệt tải (ví dụ https://virture-studio.vodka.bid/s3). Mặc định = endpoint. */
  publicEndpoint?: string;
}

export class Storage {
  private s3: S3Client;
  private pub: S3Client;
  constructor(private o: StorageOpts) {
    const base = {
      region: "us-east-1",
      forcePathStyle: true,
      credentials: o.accessKeyId ? { accessKeyId: o.accessKeyId, secretAccessKey: o.secretAccessKey ?? "" } : undefined,
    };
    this.s3 = new S3Client({ ...base, endpoint: o.endpoint });
    this.pub = o.publicEndpoint ? new S3Client({ ...base, endpoint: o.publicEndpoint }) : this.s3;
  }

  get bucket() { return this.o.bucket; }

  async ensureBucket() {
    try { await this.s3.send(new HeadBucketCommand({ Bucket: this.o.bucket })); }
    catch { await this.s3.send(new CreateBucketCommand({ Bucket: this.o.bucket })); }
  }

  async put(key: string, body: Buffer | string | Readable, contentType = "application/octet-stream", contentLength?: number) {
    await this.s3.send(new PutObjectCommand({ Bucket: this.o.bucket, Key: key, Body: body, ContentType: contentType, ContentLength: contentLength }));
    return key;
  }

  async putJson(key: string, data: unknown) {
    return this.put(key, JSON.stringify(data), "application/json");
  }

  async getBuffer(key: string) {
    const r = await this.s3.send(new GetObjectCommand({ Bucket: this.o.bucket, Key: key }));
    return Buffer.from(await r.Body!.transformToByteArray());
  }

  /** range: header Range của trình duyệt ("bytes=0-") để tua video. */
  async getStream(key: string, range?: string) {
    const r = await this.s3.send(new GetObjectCommand({ Bucket: this.o.bucket, Key: key, Range: range }));
    return { stream: r.Body as Readable, contentType: r.ContentType, length: r.ContentLength, contentRange: r.ContentRange };
  }

  /** URL GET ký sẵn. internal=true: cho pod trong cluster (endpoint nội bộ). */
  presignGet(key: string, ttlS = 900, internal = false) {
    return getSignedUrl(internal ? this.s3 : this.pub, new GetObjectCommand({ Bucket: this.o.bucket, Key: key }), { expiresIn: ttlS });
  }

  /** URL PUT ký sẵn để pod render (không có credential) đẩy kết quả lên. */
  presignPut(key: string, ttlS = 3600, contentType?: string) {
    return getSignedUrl(this.s3, new PutObjectCommand({ Bucket: this.o.bucket, Key: key, ContentType: contentType }), { expiresIn: ttlS });
  }

  /** Tải từ URL (URL ký sẵn của module khác hoặc provider) và lưu vào bucket. */
  async putFromUrl(key: string, url: string, contentType?: string) {
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(`tải ${url.split("?")[0]} lỗi ${res.status}`);
    const len = Number(res.headers.get("content-length") ?? "") || undefined;
    const body = len ? Readable.fromWeb(res.body as never) : Buffer.from(await res.arrayBuffer());
    return this.put(key, body, contentType ?? res.headers.get("content-type") ?? undefined, len);
  }
}

export function storageFromEnv(env = process.env) {
  return new Storage({
    endpoint: env.S3_ENDPOINT ?? "http://localhost:9000",
    bucket: env.S3_BUCKET ?? "studio",
    accessKeyId: env.S3_ACCESS_KEY,
    secretAccessKey: env.S3_SECRET_KEY,
    publicEndpoint: env.S3_PUBLIC_ENDPOINT,
  });
}
