import { NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { unpublishEstablishment } from "@/modules/publication";

export const dynamic = "force-dynamic";

const unpubSchema = z.object({
  reason: z.string().trim().min(3).max(500).default("Owner requested unpublish"),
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
    const scope = await resolveEstablishmentScope(id, user);
    const parsed = unpubSchema.parse(await req.json().catch(() => ({})));
    return ok(await unpublishEstablishment(scope, parsed.reason, { requestId }));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
