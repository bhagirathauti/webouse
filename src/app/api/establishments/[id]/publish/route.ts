import { NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { publishEstablishment } from "@/modules/publication";

export const dynamic = "force-dynamic";

const publishSchema = z.object({
  expectedDraftVersion: z.number().int().min(1),
  idempotencyKey: z.string().max(120).optional(),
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
    const parsed = publishSchema.parse(await req.json());
    return ok(await publishEstablishment(scope, parsed, { requestId }));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
