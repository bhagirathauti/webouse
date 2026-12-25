import { NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { initiateCustomDomain, listDomains } from "@/modules/domains";

export const dynamic = "force-dynamic";

const addDomainSchema = z.object({
  hostname: z.string().trim().min(3).max(253),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const { id } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user, { requireOwner: true });
    return ok(await listDomains(scope));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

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
    const parsed = addDomainSchema.parse(await req.json());
    return ok(await initiateCustomDomain(scope, parsed.hostname, { requestId }), { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
