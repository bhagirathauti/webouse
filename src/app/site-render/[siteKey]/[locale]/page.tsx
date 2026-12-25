import type { Metadata } from "next";
import { buildTenantMetadata, renderTenantSection } from "@/components/website/render-helper";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ siteKey: string; locale: string }>;
}): Promise<Metadata> {
  const { siteKey, locale } = await params;
  return buildTenantMetadata(siteKey, locale, "home");
}

export default async function TenantHomePage({
  params,
}: {
  params: Promise<{ siteKey: string; locale: string }>;
}) {
  const { siteKey, locale } = await params;
  return renderTenantSection(siteKey, locale, "home");
}
