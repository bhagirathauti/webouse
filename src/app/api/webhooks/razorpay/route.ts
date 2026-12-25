import { NextRequest, NextResponse } from "next/server";
import { processSignedBillingWebhook } from "@/modules/billing";
import { logger } from "@/lib/logging";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  // Always read raw bytes BEFORE JSON parsing for constant-time HMAC verification
  const rawBody = Buffer.from(await req.arrayBuffer());
  const signature = req.headers.get("x-razorpay-signature");

  const result = await processSignedBillingWebhook(rawBody, signature);
  if (result.status >= 400) {
    logger.warn("Webhook rejected or failed", { status: result.status });
  }
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
