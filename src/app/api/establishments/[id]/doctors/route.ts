import { NextRequest } from "next/server";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { createDoctor, doctorInputSchema, listDoctors } from "@/modules/content";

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
    return ok(await listDoctors(scope));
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
    const scope = await resolveEstablishmentScope(id, user);
    const parsed = doctorInputSchema.parse(await req.json());
    return ok(await createDoctor(scope, parsed, { requestId }), { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
