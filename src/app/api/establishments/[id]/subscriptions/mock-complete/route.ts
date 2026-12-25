import { NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { fail, getRequestId, handleApiError, ok } from "@/lib/errors";
import { getPlanConfig, processSignedBillingWebhook } from "@/modules/billing";
import { getProviders } from "@/providers";
import { MockBillingProvider } from "@/providers/billing/mock";

export const dynamic = "force-dynamic";

const mockCompleteSchema = z.object({
  externalSubscriptionId: z.string().min(4),
  plan: z.enum(["monthly", "annual"]).default("monthly"),
});

/**
 * STRICTLY local/test only endpoint to simulate a signed mock checkout completion webhook.
 * Always returns 404 in production (and never invokes fake providers).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  if (process.env.APP_ENV === "production" || process.env.BILLING_PROVIDER !== "mock") {
    return fail("NOT_FOUND", "Not found", 404, requestId);
  }

  try {
    assertSameOriginMutation(req);
    const { id } = await context.params;
    const user = await requireSession(req.headers);
    await resolveEstablishmentScope(id, user, { requireOwner: true });
    const parsed = mockCompleteSchema.parse(await req.json());
    const billing = getProviders().billing;
    if (!(billing instanceof MockBillingProvider)) {
      return fail("NOT_FOUND", "Mock billing provider is not active", 404, requestId);
    }

    const planCfg = getPlanConfig(parsed.plan);
    billing.activateMockSubscription(parsed.externalSubscriptionId, parsed.plan, planCfg.amountPaise);
    const payload = Buffer.from(
      JSON.stringify({
        id: `evt_mock_${Date.now()}`,
        event: "subscription.charged",
        created_at: Math.floor(Date.now() / 1000),
        payload: { subscription: { entity: { id: parsed.externalSubscriptionId } } },
      })
    );
    const sig = billing.signWebhookPayload(payload);
    const result = await processSignedBillingWebhook(payload, sig, { billing });
    return ok(result.body, { status: result.status });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
