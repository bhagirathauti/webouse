import { NextRequest } from "next/server";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { logger } from "@/lib/logging";
import { updateEstablishment, updateEstablishmentSchema } from "@/modules/establishments";
import { buildDraftSnapshot, evaluatePublishChecklist } from "@/modules/publication";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const { id } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user);
    const built = await buildDraftSnapshot(scope.tenantId, scope.establishmentId);
    const checklist = evaluatePublishChecklist(built);
    return ok({
      establishment: scope.establishment,
      role: scope.role,
      domains: built.activeDomains,
      subscription: built.subscription,
      checklist,
      missingTranslations: built.missingTranslations,
    });
  } catch (err) {
    return handleApiError(err, requestId, (m) => logger.error("GET establishment failed", m));
  }
}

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
    const parsed = updateEstablishmentSchema.parse(await req.json());
    const result = await updateEstablishment(scope, parsed, { requestId });
    return ok(result);
  } catch (err) {
    return handleApiError(err, requestId, (m) => logger.error("PATCH establishment failed", m));
  }
}
