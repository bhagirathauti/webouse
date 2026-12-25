import { NextResponse } from "next/server";
import { resolveTenantHost } from "@/modules/domains/host-resolver";
import { getPublishedSnapshotById } from "@/modules/publication";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ siteKey: string }> }
) {
  const { siteKey } = await context.params;
  const host = decodeURIComponent(siteKey);
  const res = await resolveTenantHost(host);

  if (res.kind !== "site_active") {
    return new NextResponse("Not Found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const snap = await getPublishedSnapshotById(res.publishedRevisionId);
  if (!snap) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const sections = ["", "/rates", "/about", "/contact"];
  if (snap.doctors.length > 0) sections.push("/doctors");

  const urls: string[] = [];
  for (const loc of snap.branding.enabledLocales) {
    for (const sec of sections) {
      urls.push(
        `<url><loc>https://${res.primaryHostname}/${loc}${sec}</loc><lastmod>${snap.publishedAt.slice(0, 10)}</lastmod></url>`
      );
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>`;
  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
