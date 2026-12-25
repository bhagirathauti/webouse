import { NextResponse } from "next/server";
import { resolveTenantHost } from "@/modules/domains/host-resolver";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ siteKey: string }> }
) {
  const { siteKey } = await context.params;
  const host = decodeURIComponent(siteKey);
  const res = await resolveTenantHost(host);

  if (res.kind !== "site_active") {
    return new NextResponse("User-agent: *\nDisallow: /\n", {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  const body = `User-agent: *\nAllow: /\nDisallow: /preview/\nSitemap: https://${res.primaryHostname}/sitemap.xml\n`;
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
