import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { resolveTenantHost } from "@/modules/domains/host-resolver";
import { getPublishedSnapshotById } from "@/modules/publication";
import { LOCALES, type Locale } from "@/lib/validation";
import { TenantSiteView, type TenantPageSection } from "@/components/website/TenantSiteView";
import { StatusView } from "@/components/website/StatusView";

export async function buildTenantMetadata(
  siteKey: string,
  localeParam: string,
  section: TenantPageSection
): Promise<Metadata> {
  const host = decodeURIComponent(siteKey);
  const res = await resolveTenantHost(host);
  if (res.kind !== "site_active") {
    return {
      title: "Website Unavailable",
      robots: { index: false, follow: false },
    };
  }
  const snap = await getPublishedSnapshotById(res.publishedRevisionId);
  if (!snap) {
    return { title: "Website Unavailable", robots: { index: false, follow: false } };
  }
  const locale = ((LOCALES as readonly string[]).includes(localeParam)
    ? localeParam
    : snap.branding.defaultLocale) as Locale;
  const locData = snap.locales[locale] ?? snap.locales[snap.branding.defaultLocale];
  const displayName = locData?.displayName || snap.slug;
  const sectionSuffix = section === "home" ? "" : `/${section}`;
  const canonicalUrl = `https://${res.primaryHostname}/${locale}${sectionSuffix}`;

  const languages: Record<string, string> = {};
  for (const loc of snap.branding.enabledLocales) {
    languages[loc] = `https://${res.primaryHostname}/${loc}${sectionSuffix}`;
  }

  return {
    title: displayName,
    description: locData?.tagline || locData?.description || `${displayName} — Service rates and contact information.`,
    alternates: {
      canonical: canonicalUrl,
      languages,
    },
    robots: res.isCanonical ? { index: true, follow: true } : { index: false, follow: true },
  };
}

export async function renderTenantSection(
  siteKey: string,
  localeParam: string,
  section: TenantPageSection
) {
  const host = decodeURIComponent(siteKey);
  const res = await resolveTenantHost(host);

  if (res.kind === "unknown" || res.kind === "reserved" || res.kind === "central_app") {
    notFound();
  }

  if (res.kind === "site_unavailable") {
    const title =
      res.reason === "suspended"
        ? "Website temporarily unavailable"
        : "Website not yet published";
    const body =
      res.reason === "suspended"
        ? "This establishment website is currently unavailable."
        : "This website is currently being prepared and is not publicly active.";
    return <StatusView title={title} body={body} />;
  }

  const snap = await getPublishedSnapshotById(res.publishedRevisionId);
  if (!snap) {
    return <StatusView title="Website unavailable" body="Published snapshot could not be loaded." />;
  }

  if (localeParam === "default") {
    const target = section === "home" ? `/${snap.branding.defaultLocale}` : `/${snap.branding.defaultLocale}/${section}`;
    redirect(target);
  }

  if (!(LOCALES as readonly string[]).includes(localeParam)) {
    notFound();
  }

  // Keep every template strictly single-page: redirect legacy sub-route paths to smooth-scroll anchors
  if (section !== "home") {
    const anchor = section === "about" && snap.facilities.length === 0 ? "home" : section;
    redirect(`/${localeParam}#${anchor}`);
  }

  return <TenantSiteView snapshot={snap} locale={localeParam as Locale} section="home" />;
}
