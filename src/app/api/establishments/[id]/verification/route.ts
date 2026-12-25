import { NextRequest } from "next/server";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { submitVerificationEvidence, submitVerificationSchema } from "@/modules/verification";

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
    const parsed = submitVerificationSchema.parse(await req.json());
    return ok(await submitVerificationEvidence(scope, parsed, { requestId }), { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
