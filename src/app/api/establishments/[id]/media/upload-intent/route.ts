import { NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { createMediaUploadIntent, listMediaAssets } from "@/modules/media";

export const dynamic = "force-dynamic";

const intentSchema = z.object({
  visibility: z.enum(["public", "private"]),
  purpose: z.enum(["logo", "hero", "gallery", "evidence"]),
  originalFilename: z.string().min(1).max(200),
  declaredMimeType: z.string().min(3).max(100),
  sizeBytes: z.number().int().positive(),
  altText: z.string().max(240).optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const { id } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user);
    const vis = req.nextUrl.searchParams.get("visibility");
    const filter = vis === "public" || vis === "private" ? vis : undefined;
    return ok(await listMediaAssets(scope, filter));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    assertSameOriginMutation(req);
    const { id } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user);
    const parsed = intentSchema.parse(await req.json());
    return ok(await createMediaUploadIntent(scope, parsed, { requestId }), { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
