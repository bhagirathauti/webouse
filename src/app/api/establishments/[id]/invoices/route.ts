import { NextRequest } from "next/server";
import { requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { getSubscriptionAndInvoices } from "@/modules/billing";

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
    const data = await getSubscriptionAndInvoices(scope);
    return ok(data.invoices);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
