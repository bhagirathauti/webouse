import { NextRequest } from "next/server";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { upsertEstablishmentTranslation, upsertEstTranslationSchema } from "@/modules/content";

export const dynamic = "force-dynamic";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    assertSameOriginMutation(req);
    const { id } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user);
    const parsed = upsertEstTranslationSchema.parse(await req.json());
    const res = await upsertEstablishmentTranslation(scope, parsed, { requestId });
    return ok(res);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
