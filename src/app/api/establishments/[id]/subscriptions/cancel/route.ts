import { NextRequest } from "next/server";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { cancelEstablishmentSubscription } from "@/modules/billing";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    assertSameOriginMutation(req);
    const { id } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user, { requireOwner: true });
    return ok(await cancelEstablishmentSubscription(scope, { requestId }));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
