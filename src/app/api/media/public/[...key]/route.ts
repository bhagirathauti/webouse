import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { mediaAssets } from "@/db/schema";
import { getProviders } from "@/providers";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ key: string[] }> }
) {
  const { key } = await context.params;
  const joinedKey = key.map(decodeURIComponent).join("/");
  if (!joinedKey || joinedKey.includes("..") || joinedKey.includes("\\")) {
    return new NextResponse("Not Found", { status: 404 });
  }

  // Strictly only serve ready PUBLIC assets — never private evidence
  const rows = await getDb()
    .select({
      storageKey: mediaAssets.storageKey,
      mimeType: mediaAssets.mimeType,
    })
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.storageKey, joinedKey),
        eq(mediaAssets.visibility, "public"),
        eq(mediaAssets.status, "ready"),
        isNull(mediaAssets.deletedAt)
      )
    )
    .limit(1);

  const asset = rows[0];
  if (!asset) {
    return new NextResponse("Not Found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const bytes = await getProviders().storage.getObject({
      key: asset.storageKey,
      visibility: "public",
    });
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return new NextResponse("Not Found", { status: 404 });
  }
}
