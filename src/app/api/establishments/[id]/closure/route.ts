import { NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { requestEstablishmentClosure } from "@/modules/exports";

export const dynamic = "force-dynamic";

const closureSchema = z.object({
  reason: z.string().trim().min(5).max(1000),
});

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
    const parsed = closureSchema.parse(await req.json());
    return ok(await requestEstablishmentClosure(scope, parsed.reason, { requestId }), { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
