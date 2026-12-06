import { AwsClient } from "aws4fetch";
import type { StorageAdapter } from "./types";

/** Any S3-compatible bucket (AWS S3, Cloudflare R2, Supabase Storage, MinIO). */
export class S3Adapter implements StorageAdapter {
  private client: AwsClient;
  private base: string;
  constructor(
    private cfg = {
      endpoint: process.env.S3_ENDPOINT!,
      region: process.env.S3_REGION || "auto",
      bucket: process.env.S3_BUCKET!,
      accessKeyId: process.env.S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
      publicUrl: process.env.S3_PUBLIC_URL!,
    },
  ) {
    if (!cfg.endpoint || !cfg.bucket) throw new Error("S3 storage is not configured");
    this.client = new AwsClient({ accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: cfg.region, service: "s3" });
    this.base = `${cfg.endpoint.replace(/\/$/, "")}/${cfg.bucket}`;
  }
  async put(key: string, body: Buffer, contentType: string) {
    const res = await this.client.fetch(`${this.base}/${key}`, {
      method: "PUT",
      body: new Uint8Array(body),
      headers: { "Content-Type": contentType, "Cache-Control": "public, max-age=31536000, immutable" },
    });
    if (!res.ok) throw new Error(`S3 upload failed: ${res.status}`);
    // Private objects are never exposed through the public URL.
    return key.startsWith("private/") ? key : `${this.cfg.publicUrl.replace(/\/$/, "")}/${key}`;
  }
  async get(key: string) {
    const res = await this.client.fetch(`${this.base}/${key}`);
    if (!res.ok) return null;
    return { body: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get("content-type") ?? "application/octet-stream" };
  }
  async delete(key: string) {
    await this.client.fetch(`${this.base}/${key}`, { method: "DELETE" });
  }
}
