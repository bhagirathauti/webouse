import { NextRequest } from "next/server";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { softDeleteMediaAsset } from "@/modules/media";

export const dynamic = "force-dynamic";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string; assetId: string }> }
) {
  const requestId = getRequestId(req);
  try {
    assertSameOriginMutation(req);
    const { id, assetId } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user);
    return ok(await softDeleteMediaAsset(scope, assetId, { requestId }));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
