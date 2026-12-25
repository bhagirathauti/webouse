import { NextRequest } from "next/server";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { archiveRate, updateRate } from "@/modules/rates";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; rateId: string }> }
) {
  const requestId = getRequestId(req);
  try {
    assertSameOriginMutation(req);
    const { id, rateId } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user);
    const body = await req.json();
    return ok(await updateRate(scope, rateId, body, { requestId }));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string; rateId: string }> }
) {
  const requestId = getRequestId(req);
  try {
    assertSameOriginMutation(req);
    const { id, rateId } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user);
    return ok(await archiveRate(scope, rateId, { requestId }));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
