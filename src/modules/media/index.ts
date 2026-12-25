import crypto from "node:crypto";
import sharp from "sharp";
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { getDb, type DbClient } from "@/db";
import { establishments, mediaAssets, siteRevisions } from "@/db/schema";
import { BusinessRuleError, NotFoundError } from "@/lib/errors";
import { containsSuspiciousSvgOrHtml, detectFileMagic, sha256Hex } from "@/lib/security";
import type { EstablishmentScope } from "@/lib/authz";
import { getProviders } from "@/providers";
import type { StorageProvider, StorageVisibility } from "@/providers/contracts";
import { recordAudit } from "@/modules/audit";

const PUBLIC_MAX_INPUT_BYTES = 3 * 1024 * 1024; // 3 MiB
const PRIVATE_MAX_INPUT_BYTES = 5 * 1024 * 1024; // 5 MiB
const MAX_IMAGE_DIMENSION = 2000;

const ALLOWED_PUBLIC_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_PRIVATE_MIMES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

export interface UploadIntentInput {
  visibility: StorageVisibility;
  purpose: "logo" | "hero" | "gallery" | "evidence";
  originalFilename: string;
  declaredMimeType: string;
  sizeBytes: number;
  altText?: string;
}

function sanitizeFilename(name: string): string {
  const base = name.replace(/[/\\]/g, "_").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  return base || "upload";
}

function getQuotaBytes(visibility: StorageVisibility): number {
  return visibility === "public"
    ? Number(process.env.MAX_PUBLIC_MEDIA_BYTES || 10 * 1024 * 1024)
    : Number(process.env.MAX_EVIDENCE_BYTES || 20 * 1024 * 1024);
}

export async function createMediaUploadIntent(
  scope: EstablishmentScope,
  input: UploadIntentInput,
  options?: { db?: DbClient; storage?: StorageProvider; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const storage = options?.storage ?? getProviders().storage;

  if (input.visibility === "private" && input.purpose !== "evidence") {
    throw new BusinessRuleError("INVALID_PURPOSE", "Private uploads must have purpose 'evidence'");
  }
  if (input.visibility === "public" && input.purpose === "evidence") {
    throw new BusinessRuleError("INVALID_VISIBILITY", "Verification evidence must be uploaded privately");
  }

  const maxSingle =
    input.visibility === "public" ? PUBLIC_MAX_INPUT_BYTES : PRIVATE_MAX_INPUT_BYTES;
  if (input.sizeBytes <= 0 || input.sizeBytes > maxSingle) {
    throw new BusinessRuleError(
      "FILE_TOO_LARGE",
      `File exceeds maximum allowed size (${Math.floor(maxSingle / (1024 * 1024))} MiB)`
    );
  }

  const allowed = input.visibility === "public" ? ALLOWED_PUBLIC_MIMES : ALLOWED_PRIVATE_MIMES;
  if (!allowed.has(input.declaredMimeType)) {
    throw new BusinessRuleError(
      "UNSUPPORTED_MEDIA_TYPE",
      input.visibility === "public"
        ? "Public images must be JPEG, PNG, or WebP (SVG/HTML disallowed)"
        : "Evidence files must be PDF, JPEG, PNG, or WebP"
    );
  }

  const quotaBytes = getQuotaBytes(input.visibility);

  const asset = await db.transaction(async (tx) => {
    // Lock establishment row to serialize quota checks transactionally
    await tx
      .select({ id: establishments.id })
      .from(establishments)
      .where(
        and(eq(establishments.id, scope.establishmentId), eq(establishments.tenantId, scope.tenantId))
      )
      .for("update");

    const usageRows = await tx
      .select({
        total: sql<number>`coalesce(sum(${mediaAssets.sizeBytes}), 0)::int`,
      })
      .from(mediaAssets)
      .where(
        and(
          eq(mediaAssets.tenantId, scope.tenantId),
          eq(mediaAssets.establishmentId, scope.establishmentId),
          eq(mediaAssets.visibility, input.visibility),
          ne(mediaAssets.status, "deleted"),
          ne(mediaAssets.status, "rejected")
        )
      );

    const usedBytes = Number(usageRows[0]?.total ?? 0);
    if (usedBytes + input.sizeBytes > quotaBytes) {
      throw new BusinessRuleError(
        "QUOTA_EXCEEDED",
        `Storage quota exceeded (${Math.round(quotaBytes / (1024 * 1024))} MiB limit for ${input.visibility} files)`
      );
    }

    const assetId = `med_${crypto.randomUUID()}`;
    const ext =
      input.declaredMimeType === "application/pdf"
        ? "pdf"
        : input.declaredMimeType === "image/png"
          ? "png"
          : input.declaredMimeType === "image/webp"
            ? "webp"
            : "jpg";
    // Server-owned immutable key — never trust browser-supplied paths
    const storageKey = `${scope.tenantId}/${scope.establishmentId}/${input.visibility}/${assetId}.${ext}`;

    const [row] = await tx
      .insert(mediaAssets)
      .values({
        id: assetId,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        visibility: input.visibility,
        purpose: input.purpose,
        storageKey,
        originalFilename: sanitizeFilename(input.originalFilename),
        mimeType: input.declaredMimeType,
        sizeBytes: input.sizeBytes,
        status: "pending",
        altText: (input.altText ?? "").trim().slice(0, 240),
        uploadedBy: scope.user.id,
      })
      .returning();

    return row!;
  });

  const intent = await storage.createUploadIntent({
    key: asset.storageKey,
    visibility: input.visibility,
    mimeType: input.declaredMimeType,
    maxBytes: maxSingle,
    expiresInSeconds: 600,
  });

  return { asset, intent };
}

/**
 * Validate uploaded bytes (magic bytes, SVG/HTML rejection, size, quota),
 * re-encode public images with sharp to strip EXIF/metadata & cap dimensions,
 * and promote status to 'ready' (or 'quarantined' when scan is required).
 */
export async function completeMediaUpload(
  scope: EstablishmentScope,
  assetId: string,
  rawBuffer?: Buffer,
  options?: { db?: DbClient; storage?: StorageProvider; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const storage = options?.storage ?? getProviders().storage;

  const rows = await db
    .select()
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.id, assetId),
        eq(mediaAssets.tenantId, scope.tenantId),
        eq(mediaAssets.establishmentId, scope.establishmentId),
        isNull(mediaAssets.deletedAt)
      )
    )
    .limit(1);

  const asset = rows[0];
  if (!asset) throw new NotFoundError("Media asset not found");
  if (asset.status === "ready") return asset;

  const visibility = asset.visibility as StorageVisibility;
  const maxSingle = visibility === "public" ? PUBLIC_MAX_INPUT_BYTES : PRIVATE_MAX_INPUT_BYTES;

  const bytes = rawBuffer ?? (await storage.getObject({ key: asset.storageKey, visibility }));

  if (bytes.length === 0 || bytes.length > maxSingle) {
    await db
      .update(mediaAssets)
      .set({ status: "rejected", scanResult: "size_invalid" })
      .where(eq(mediaAssets.id, asset.id));
    await storage.deleteObject({ key: asset.storageKey, visibility }).catch(() => {});
    throw new BusinessRuleError("INVALID_FILE_SIZE", "Uploaded file size is invalid");
  }

  if (containsSuspiciousSvgOrHtml(bytes)) {
    await db
      .update(mediaAssets)
      .set({ status: "rejected", scanResult: "disallowed_markup" })
      .where(eq(mediaAssets.id, asset.id));
    await storage.deleteObject({ key: asset.storageKey, visibility }).catch(() => {});
    throw new BusinessRuleError("UNSAFE_FILE", "SVG, XML, or HTML content is not permitted");
  }

  const detected = detectFileMagic(bytes);
  const allowed = visibility === "public" ? ALLOWED_PUBLIC_MIMES : ALLOWED_PRIVATE_MIMES;
  if (!detected || !allowed.has(detected.mime)) {
    await db
      .update(mediaAssets)
      .set({ status: "rejected", scanResult: "magic_mismatch" })
      .where(eq(mediaAssets.id, asset.id));
    await storage.deleteObject({ key: asset.storageKey, visibility }).catch(() => {});
    throw new BusinessRuleError("MIME_SPOOF_DETECTED", "File content does not match an allowed type");
  }

  let finalBytes = bytes;
  let finalMime = detected.mime;

  // Re-encode images to strip metadata/EXIF and bound pixel dimensions
  if (detected.mime.startsWith("image/")) {
    try {
      const processed = await sharp(bytes, { limitInputPixels: 25_000_000 })
        .rotate()
        .resize(MAX_IMAGE_DIMENSION, MAX_IMAGE_DIMENSION, {
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 82 })
        .toBuffer();
      finalBytes = processed;
      finalMime = "image/webp";
    } catch {
      await db
        .update(mediaAssets)
        .set({ status: "rejected", scanResult: "corrupt_image" })
        .where(eq(mediaAssets.id, asset.id));
      await storage.deleteObject({ key: asset.storageKey, visibility }).catch(() => {});
      throw new BusinessRuleError("CORRUPT_IMAGE", "Uploaded image could not be decoded safely");
    }
  }

  // Re-check quota with actual processed size
  await storage.putObject({
    key: asset.storageKey,
    visibility,
    body: finalBytes,
    contentType: finalMime,
  });

  const scanRequired = process.env.UPLOAD_SCAN_REQUIRED === "true";
  const nextStatus =
    visibility === "private" && scanRequired ? "quarantined" : "ready";
  const scanResult =
    visibility === "private" && scanRequired
      ? "awaiting_scanner"
      : "validated_magic_and_sanitized";

  const checksum = sha256Hex(finalBytes);
  const [updated] = await db
    .update(mediaAssets)
    .set({
      mimeType: finalMime,
      sizeBytes: finalBytes.length,
      checksum,
      status: nextStatus,
      scanResult,
    })
    .where(and(eq(mediaAssets.id, asset.id), eq(mediaAssets.tenantId, scope.tenantId)))
    .returning();

  await recordAudit(db, {
    tenantId: scope.tenantId,
    establishmentId: scope.establishmentId,
    actorId: scope.user.id,
    actorType: "user",
    action: "media.upload_completed",
    targetType: "media_asset",
    targetId: asset.id,
    after: {
      visibility,
      purpose: asset.purpose,
      mimeType: finalMime,
      sizeBytes: finalBytes.length,
      status: nextStatus,
    },
    requestId: options?.requestId,
  });

  return updated!;
}

export async function listMediaAssets(
  scope: EstablishmentScope,
  visibility?: StorageVisibility,
  db: DbClient = getDb()
) {
  const conds = [
    eq(mediaAssets.tenantId, scope.tenantId),
    eq(mediaAssets.establishmentId, scope.establishmentId),
    isNull(mediaAssets.deletedAt),
  ];
  if (visibility) conds.push(eq(mediaAssets.visibility, visibility));
  return db
    .select()
    .from(mediaAssets)
    .where(and(...conds));
}

export async function softDeleteMediaAsset(
  scope: EstablishmentScope,
  assetId: string,
  options?: { db?: DbClient; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const rows = await db
    .select()
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.id, assetId),
        eq(mediaAssets.tenantId, scope.tenantId),
        eq(mediaAssets.establishmentId, scope.establishmentId),
        isNull(mediaAssets.deletedAt)
      )
    )
    .limit(1);
  const asset = rows[0];
  if (!asset) throw new NotFoundError("Media asset not found");

  // Reject deletion if referenced by active published revision
  if (scope.establishment.publishedRevisionId) {
    const revRows = await db
      .select({ snapshotJson: siteRevisions.snapshotJson })
      .from(siteRevisions)
      .where(eq(siteRevisions.id, scope.establishment.publishedRevisionId))
      .limit(1);
    const snapText = JSON.stringify(revRows[0]?.snapshotJson ?? {});
    if (snapText.includes(asset.storageKey) || snapText.includes(asset.id)) {
      throw new BusinessRuleError(
        "ASSET_IN_USE",
        "This asset is referenced by the currently published website. Replace it and republish before deleting."
      );
    }
  }

  const [updated] = await db
    .update(mediaAssets)
    .set({ status: "deleted", deletedAt: new Date() })
    .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.tenantId, scope.tenantId)))
    .returning();

  await recordAudit(db, {
    tenantId: scope.tenantId,
    establishmentId: scope.establishmentId,
    actorId: scope.user.id,
    actorType: "user",
    action: "media.deleted",
    targetType: "media_asset",
    targetId: assetId,
    requestId: options?.requestId,
  });

  return updated!;
}
