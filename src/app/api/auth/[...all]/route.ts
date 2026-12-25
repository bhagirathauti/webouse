import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import { NextRequest } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { fail, getRequestId } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const handler = toNextJsHandler(getAuth());
  return handler.GET(req);
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const ip = getClientIp(req);
  const maxPerMin = Number(process.env.RATE_LIMIT_MAX_PER_MIN || 60);
  const rl = checkRateLimit(`auth:${ip}`, maxPerMin, 60_000);
  if (!rl.allowed) {
    return fail("RATE_LIMITED", "Too many authentication requests", 429, requestId);
  }
  const handler = toNextJsHandler(getAuth());
  return handler.POST(req);
}
