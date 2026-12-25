import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type {
  StorageObjectMetadata,
  StorageProvider,
  StorageVisibility,
  UploadIntentResult,
} from "@/providers/contracts";

export interface R2StorageConfig {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBucket: string;
  privateBucket: string;
  publicBaseUrl: string;
}

export class R2StorageProvider implements StorageProvider {
  readonly name = "r2" as const;
  private readonly client: S3Client;
  private readonly publicBucket: string;
  private readonly privateBucket: string;
  private readonly publicBaseUrl: string;

  constructor(cfg: R2StorageConfig) {
    if (cfg.publicBucket === cfg.privateBucket) {
      throw new Error("R2 public and private buckets must be distinct");
    }
    this.client = new S3Client({
      region: cfg.region || "auto",
      endpoint: cfg.endpoint,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
    this.publicBucket = cfg.publicBucket;
    this.privateBucket = cfg.privateBucket;
    this.publicBaseUrl = cfg.publicBaseUrl.replace(/\/+$/, "");
  }

  private bucketFor(visibility: StorageVisibility): string {
    return visibility === "public" ? this.publicBucket : this.privateBucket;
  }

  private validateKey(key: string): void {
    if (!key || key.includes("..") || key.startsWith("/") || key.includes("\0")) {
      throw new Error("Invalid storage key");
    }
  }

  async createUploadIntent(params: {
    key: string;
    visibility: StorageVisibility;
    mimeType: string;
    maxBytes: number;
    expiresInSeconds: number;
  }): Promise<UploadIntentResult> {
    this.validateKey(params.key);
    const cmd = new PutObjectCommand({
      Bucket: this.bucketFor(params.visibility),
      Key: params.key,
      ContentType: params.mimeType,
    });
    const uploadUrl = await getSignedUrl(this.client, cmd, { expiresIn: params.expiresInSeconds });
    return {
      key: params.key,
      uploadUrl,
      expiresAt: new Date(Date.now() + params.expiresInSeconds * 1000),
      mode: "presigned_put",
    };
  }

  async putObject(params: {
    key: string;
    visibility: StorageVisibility;
    body: Buffer;
    contentType: string;
  }): Promise<void> {
    this.validateKey(params.key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucketFor(params.visibility),
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
        CacheControl:
          params.visibility === "public"
            ? "public, max-age=31536000, immutable"
            : "private, no-store",
      })
    );
  }

  async getObject(params: { key: string; visibility: StorageVisibility }): Promise<Buffer> {
    this.validateKey(params.key);
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucketFor(params.visibility),
        Key: params.key,
      })
    );
    const bytes = await res.Body?.transformToByteArray();
    if (!bytes) throw new Error("Empty object body");
    return Buffer.from(bytes);
  }

  async headObject(params: { key: string; visibility: StorageVisibility }): Promise<StorageObjectMetadata> {
    this.validateKey(params.key);
    try {
      const res = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucketFor(params.visibility),
          Key: params.key,
        })
      );
      return {
        sizeBytes: res.ContentLength ?? 0,
        contentType: res.ContentType ?? "application/octet-stream",
        exists: true,
      };
    } catch {
      return { sizeBytes: 0, contentType: "", exists: false };
    }
  }

  async deleteObject(params: { key: string; visibility: StorageVisibility }): Promise<void> {
    this.validateKey(params.key);
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketFor(params.visibility),
        Key: params.key,
      })
    );
  }

  async getSignedDownloadUrl(params: {
    key: string;
    visibility: StorageVisibility;
    expiresInSeconds: number;
    downloadFilename?: string;
  }): Promise<string> {
    this.validateKey(params.key);
    const safeName = params.downloadFilename
      ? params.downloadFilename.replace(/[^a-zA-Z0-9._-]/g, "_")
      : undefined;
    const cmd = new GetObjectCommand({
      Bucket: this.bucketFor(params.visibility),
      Key: params.key,
      ResponseContentDisposition: safeName ? `attachment; filename="${safeName}"` : "attachment",
    });
    return getSignedUrl(this.client, cmd, { expiresIn: params.expiresInSeconds });
  }

  getPublicUrl(key: string): string {
    return `${this.publicBaseUrl}/${key.split("/").map(encodeURIComponent).join("/")}`;
  }
}
