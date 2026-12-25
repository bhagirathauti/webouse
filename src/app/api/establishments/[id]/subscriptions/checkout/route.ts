import { NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { initiateCheckout } from "@/modules/billing";

export const dynamic = "force-dynamic";

const checkoutSchema = z.object({
  plan: z.enum(["monthly", "annual"]).default("monthly"),
  requestKey: z.string().trim().min(8).max(120),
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
    const parsed = checkoutSchema.parse(await req.json());
    return ok(await initiateCheckout(scope, parsed, { requestId }), { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
