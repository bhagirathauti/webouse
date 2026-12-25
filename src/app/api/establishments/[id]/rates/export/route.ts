import { NextRequest, NextResponse } from "next/server";
import { requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError } from "@/lib/errors";
import { exportRatesCsv } from "@/modules/rates";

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
    const csv = await exportRatesCsv(scope);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${scope.establishment.slug}-rates.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
