import { NextRequest } from "next/server";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { siteSettingsUpdateSchema, updateSiteSettings } from "@/modules/content";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    assertSameOriginMutation(req);
    const { id } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user);
    const parsed = siteSettingsUpdateSchema.parse(await req.json());
    return ok(await updateSiteSettings(scope, parsed, { requestId }));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
