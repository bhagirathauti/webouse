import { NextRequest, NextResponse } from "next/server";
import { authorizeTlsForHostname } from "@/modules/domains";
import { timingSafeEqualStr } from "@/lib/security";

export const dynamic = "force-dynamic";

/**
 * Private Caddy on-demand TLS authorization endpoint.
 * Must NOT be publicly routed through Caddy (verified in infra/Caddyfile).
 * Requires matching X-Internal-Tls-Secret when INTERNAL_TLS_AUTH_SECRET is configured.
 */
export async function GET(req: NextRequest) {
  const expectedSecret = process.env.INTERNAL_TLS_AUTH_SECRET;
  const providedSecret = req.headers.get("x-internal-tls-secret");
  if (!expectedSecret || !providedSecret || !timingSafeEqualStr(providedSecret, expectedSecret)) {
    return new NextResponse("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const domain = req.nextUrl.searchParams.get("domain") || "";
  const result = await authorizeTlsForHostname(domain);
  if (!result.allowed) {
    return NextResponse.json(result, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(result, { status: 200, headers: { "Cache-Control": "no-store" } });
}
