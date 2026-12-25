import { NextRequest } from "next/server";
import { fail, getRequestId, handleApiError, ok } from "@/lib/errors";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { createAbuseReportSchema, submitAbuseReport } from "@/modules/abuse";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const ip = getClientIp(req);
  const rl = checkRateLimit(`abuse:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return fail("RATE_LIMITED", "Too many reports submitted; please wait before retrying.", 429, requestId);
  }
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const hostFromMiddleware = req.headers.get("x-niventra-host");
    const parsed = createAbuseReportSchema.parse({
      ...body,
      hostname: (body.hostname as string) || hostFromMiddleware || "",
    });
    return ok(await submitAbuseReport(parsed), { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
