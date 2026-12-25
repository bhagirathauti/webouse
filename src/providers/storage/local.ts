import fs from "node:fs/promises";
import path from "node:path";
import type {
  StorageObjectMetadata,
  StorageProvider,
  StorageVisibility,
  UploadIntentResult,
} from "@/providers/contracts";
import { hmacSha256Hex } from "@/lib/security";

export class LocalStorageProvider implements StorageProvider {
  readonly name = "local" as const;
  private readonly rootDir: string;
  private readonly appUrl: string;
  private readonly signingSecret: string;

  constructor(options: { rootDir: string; appUrl: string; signingSecret: string }) {
    this.rootDir = path.resolve(options.rootDir);
    this.appUrl = options.appUrl.replace(/\/+$/, "");
    this.signingSecret = options.signingSecret;
  }

  private resolveSafePath(visibility: StorageVisibility, key: string): string {
    if (!key || key.includes("..") || key.startsWith("/") || key.startsWith("\\") || key.includes("\0")) {
      throw new Error("Invalid storage key");
    }
    const visRoot = path.resolve(this.rootDir, visibility);
    const full = path.resolve(visRoot, key);
    if (!full.startsWith(`${visRoot}${path.sep}`)) {
      throw new Error("Storage key escapes root directory");
    }
    return full;
  }

  async createUploadIntent(params: {
    key: string;
    visibility: StorageVisibility;
    mimeType: string;
    maxBytes: number;
    expiresInSeconds: number;
  }): Promise<UploadIntentResult> {
    this.resolveSafePath(params.visibility, params.key);
    return {
      key: params.key,
      expiresAt: new Date(Date.now() + params.expiresInSeconds * 1000),
      mode: "local",
    };
  }

  async putObject(params: {
    key: string;
    visibility: StorageVisibility;
    body: Buffer;
    contentType: string;
  }): Promise<void> {
    const target = this.resolveSafePath(params.visibility, params.key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, params.body);
    await fs.writeFile(`${target}.meta.json`, JSON.stringify({ contentType: params.contentType }));
  }

  async getObject(params: { key: string; visibility: StorageVisibility }): Promise<Buffer> {
    const target = this.resolveSafePath(params.visibility, params.key);
    return fs.readFile(target);
  }

  async headObject(params: { key: string; visibility: StorageVisibility }): Promise<StorageObjectMetadata> {
    const target = this.resolveSafePath(params.visibility, params.key);
    try {
      const stat = await fs.stat(target);
      let contentType = "application/octet-stream";
      try {
        const meta = JSON.parse(await fs.readFile(`${target}.meta.json`, "utf8")) as { contentType?: string };
        if (meta.contentType) contentType = meta.contentType;
      } catch {
        // ignore missing sidecar
      }
      return { sizeBytes: stat.size, contentType, exists: true };
    } catch {
      return { sizeBytes: 0, contentType: "", exists: false };
    }
  }

  async deleteObject(params: { key: string; visibility: StorageVisibility }): Promise<void> {
    const target = this.resolveSafePath(params.visibility, params.key);
    await fs.rm(target, { force: true });
    await fs.rm(`${target}.meta.json`, { force: true });
  }

  async getSignedDownloadUrl(params: {
    key: string;
    visibility: StorageVisibility;
    expiresInSeconds: number;
    downloadFilename?: string;
  }): Promise<string> {
    this.resolveSafePath(params.visibility, params.key);
    const exp = Math.floor(Date.now() / 1000) + params.expiresInSeconds;
    const sig = hmacSha256Hex(`${params.visibility}:${params.key}:${exp}`, this.signingSecret);
    const qs = new URLSearchParams({
      exp: String(exp),
      sig,
      ...(params.downloadFilename ? { name: params.downloadFilename } : {}),
    });
    return `${this.appUrl}/api/media/${params.visibility}/${encodeURIComponent(params.key)}?${qs.toString()}`;
  }

  getPublicUrl(key: string): string {
    return `${this.appUrl}/api/media/public/${encodeURIComponent(key)}`;
  }
}
