import { NextRequest } from "next/server";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { archiveDoctor, updateDoctor } from "@/modules/content";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; doctorId: string }> }
) {
  const requestId = getRequestId(req);
  try {
    assertSameOriginMutation(req);
    const { id, doctorId } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user);
    const body = await req.json();
    return ok(await updateDoctor(scope, doctorId, body, { requestId }));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string; doctorId: string }> }
) {
  const requestId = getRequestId(req);
  try {
    assertSameOriginMutation(req);
    const { id, doctorId } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user);
    return ok(await archiveDoctor(scope, doctorId, { requestId }));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
