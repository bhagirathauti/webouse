import { NextRequest, NextResponse } from "next/server";
import { requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError } from "@/lib/errors";
import { buildScopedEstablishmentExport } from "@/modules/exports";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const { id } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user, { requireOwner: true });
    const payload = await buildScopedEstablishmentExport(scope);
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${scope.establishment.slug}-export.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
