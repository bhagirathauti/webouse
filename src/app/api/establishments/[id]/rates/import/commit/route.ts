import { NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { commitRateCsvImport } from "@/modules/rates";

export const dynamic = "force-dynamic";

const commitSchema = z.object({
  previewToken: z.string().min(10),
  expectedDraftVersion: z.number().int().min(1),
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
    const parsed = commitSchema.parse(await req.json());
    return ok(await commitRateCsvImport(scope, parsed, { requestId }));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
