import { NextRequest } from "next/server";
import { assertSameOriginMutation, requireSession, requireStaff } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { decideVerification, reviewDecisionSchema } from "@/modules/verification";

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
    const staff = await requireStaff(user);
    const parsed = reviewDecisionSchema.parse(await req.json());
    return ok(await decideVerification(staff, id, parsed, { requestId }));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
