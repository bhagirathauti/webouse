import { NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOriginMutation, requireSession, requireStaff } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { reinstateEstablishmentByStaff } from "@/modules/abuse";

export const dynamic = "force-dynamic";

const reinstateSchema = z.object({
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
    const staff = await requireStaff(user, { adminOnly: true });
    const parsed = reinstateSchema.parse(await req.json());
    return ok(await reinstateEstablishmentByStaff(staff, id, parsed.reason, { requestId }));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
