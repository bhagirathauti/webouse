import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { establishments } from "@/db/schema";
import { assertSameOriginMutation, requireOrgMember, requireOrgOwner, requireSession } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { logger } from "@/lib/logging";
import { createEstablishment, createEstablishmentSchema } from "@/modules/establishments";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ orgId: string }> }
) {
  const requestId = getRequestId(req);
  try {
    const { orgId } = await context.params;
    const user = await requireSession(req.headers);
    const ctx = await requireOrgMember(orgId, user);
    const rows = await getDb()
      .select()
      .from(establishments)
      .where(eq(establishments.tenantId, ctx.tenantId));
    return ok(rows);
  } catch (err) {
    return handleApiError(err, requestId, (m) => logger.error("GET org establishments failed", m));
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ orgId: string }> }
) {
  const requestId = getRequestId(req);
  try {
    assertSameOriginMutation(req);
    const { orgId } = await context.params;
    const user = await requireSession(req.headers);
    const ctx = await requireOrgOwner(orgId, user);
    const body = createEstablishmentSchema.parse(await req.json());
    const result = await createEstablishment(ctx, body, { requestId });
    return ok(result, { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId, (m) => logger.error("POST org establishment failed", m));
  }
}
