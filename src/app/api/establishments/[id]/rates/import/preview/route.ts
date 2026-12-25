import { NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { previewRateCsvImport } from "@/modules/rates";

export const dynamic = "force-dynamic";

const previewSchema = z.object({ csv: z.string().min(1).max(1024 * 1024) });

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
    const parsed = previewSchema.parse(await req.json());
    return ok(await previewRateCsvImport(scope, parsed.csv));
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
