import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { domains, establishments } from "@/db/schema";
import { buildDraftSnapshot, validatePreviewToken } from "@/modules/publication";
import { LOCALES, type Locale } from "@/lib/validation";
import { TenantSiteView } from "@/components/website/TenantSiteView";
import { StatusView } from "@/components/website/StatusView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Draft Preview",
  robots: { index: false, follow: false },
};

export default async function TenantPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ siteKey: string; token: string }>;
  searchParams: Promise<{ locale?: string }>;
}) {
  const { siteKey, token } = await params;
  const { locale: requestedLocale } = await searchParams;
  const host = decodeURIComponent(siteKey).toLowerCase();

  const db = getDb();
  const rows = await db
    .select({
      establishmentId: establishments.id,
      tenantId: establishments.tenantId,
    })
    .from(domains)
    .innerJoin(establishments, eq(domains.establishmentId, establishments.id))
    .where(eq(domains.normalizedHostname, host))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return <StatusView title="Preview unavailable" body="No establishment matches this preview host." />;
  }

  const check = await validatePreviewToken(row.establishmentId, token, db);
  if (!check.valid) {
    return (
      <StatusView
        title="Preview link expired or invalid"
        body="Generate a new 15-minute preview link from your dashboard."
      />
    );
  }

  const built = await buildDraftSnapshot(row.tenantId, row.establishmentId, db);
  const locale = ((requestedLocale && (LOCALES as readonly string[]).includes(requestedLocale))
    ? requestedLocale
    : built.snapshot.branding.defaultLocale) as Locale;

  return (
    <TenantSiteView
      snapshot={built.snapshot}
      locale={locale}
      isPreview
      previewBasePath={`/preview/${token}`}
    />
  );
}
