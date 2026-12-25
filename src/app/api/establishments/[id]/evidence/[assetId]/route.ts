import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { establishments, mediaAssets } from "@/db/schema";
import { getStaffProfile, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { ForbiddenError, getRequestId, handleApiError, NotFoundError } from "@/lib/errors";
import { getProviders } from "@/providers";
import { recordAudit } from "@/modules/audit";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string; assetId: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const { id, assetId } = await context.params;
    const user = await requireSession(req.headers);
    const db = getDb();

    // Allow ONLY establishment owner OR active platform reviewer/admin
    let tenantId: string;
    let actorType: "user" | "staff" = "user";

    const staffProfile = await getStaffProfile(user.id, db);
    if (staffProfile) {
      if (process.env.APP_ENV === "production" && !user.twoFactorEnabled) {
        throw new ForbiddenError("MFA required for staff evidence access");
      }
      const estRows = await db
        .select({ tenantId: establishments.tenantId })
        .from(establishments)
        .where(eq(establishments.id, id))
        .limit(1);
      if (!estRows[0]) throw new NotFoundError("Establishment not found");
      tenantId = estRows[0].tenantId;
      actorType = "staff";
    } else {
      const scope = await resolveEstablishmentScope(id, user, { requireOwner: true, db });
      tenantId = scope.tenantId;
    }

    const assetRows = await db
      .select()
      .from(mediaAssets)
      .where(
        and(
          eq(mediaAssets.id, assetId),
          eq(mediaAssets.tenantId, tenantId),
          eq(mediaAssets.establishmentId, id),
          eq(mediaAssets.visibility, "private")
        )
      )
      .limit(1);

    const asset = assetRows[0];
    if (!asset) throw new NotFoundError("Evidence file not found");

    // Audit every single private evidence download
    await recordAudit(db, {
      tenantId,
      establishmentId: id,
      actorId: user.id,
      actorType,
      action: "evidence.downloaded",
      targetType: "media_asset",
      targetId: assetId,
      requestId,
    });

    const storage = getProviders().storage;
    if (storage.name === "r2") {
      const signedUrl = await storage.getSignedDownloadUrl({
        key: asset.storageKey,
        visibility: "private",
        expiresInSeconds: 60,
        downloadFilename: asset.originalFilename,
      });
      return NextResponse.redirect(signedUrl, {
        status: 302,
        headers: { "Cache-Control": "private, no-store" },
      });
    }

    // Local filesystem attachment download — never inline on admin origin!
    const bytes = await storage.getObject({ key: asset.storageKey, visibility: "private" });
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Disposition": `attachment; filename="${asset.originalFilename.replace(/[^a-zA-Z0-9._-]/g, "_")}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
