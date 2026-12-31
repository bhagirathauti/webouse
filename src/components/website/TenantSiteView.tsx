import {
  ArrowRight,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Stethoscope,
  CheckCircle2,
} from "lucide-react";
import type { Locale } from "@/lib/validation";
import { getLocaleDir, getLocaleMeta } from "@/lib/i18n/locales";
import { getSiteMessages } from "@/lib/i18n/messages";
import type { PublicSnapshotV1 } from "@/modules/publication";
import { getTemplate, isValidTemplateId } from "@/lib/templates";
import { RateSearchTable } from "./RateSearchTable";
import { SinglePageNav } from "./SinglePageNav";
import { FloatingActions } from "./FloatingActions";

export type TenantPageSection = "home" | "rates" | "doctors" | "about" | "contact";

function isLightHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

const SERIF_STACK = '"Georgia", "Iowan Old Style", "Times New Roman", "Noto Serif Devanagari", serif';

export function TenantSiteView({
  snapshot,
  locale,
  isPreview = false,
}: {
  snapshot: PublicSnapshotV1;
  locale: Locale;
  section?: TenantPageSection;
  isPreview?: boolean;
  previewBasePath?: string;
}) {
  const m = getSiteMessages(locale);
  const locData = snapshot.locales[locale] ?? snapshot.locales[snapshot.branding.defaultLocale];
  const displayName = locData?.displayName || snapshot.slug;

  const tpl = getTemplate(
    isValidTemplateId(snapshot.branding.templateId) ? snapshot.branding.templateId : "editorial-serif"
  );

  // Strictly 3-color owner-editable palette on top of calm warm canvas
  const primary = snapshot.branding.brandColor || tpl.colors.primary;
  const secondary = snapshot.branding.secondaryColor || tpl.colors.secondary;
  const accent = snapshot.branding.accentColor || tpl.colors.accent;
  const surface = tpl.colors.surface;
  const accentInk = isLightHex(accent) ? "#1c1917" : "#ffffff";
  const isDarkHero = tpl.navVariant === "dark";

  let lastUpdated: string;
  try {
    lastUpdated = new Date(snapshot.publishedAt).toLocaleDateString(
      getLocaleMeta(locale).intlTag,
      { timeZone: "Asia/Kolkata", year: "numeric", month: "short", day: "numeric" }
    );
  } catch {
    lastUpdated = new Date(snapshot.publishedAt).toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }
  const localeDir = getLocaleDir(locale);
  const isAutoTranslated = Boolean(locale !== "en" && locData?.isAutoTranslated);

  const hasDoctors = snapshot.doctors.length > 0;
  const hasFacilities = snapshot.facilities.length > 0;
  const fullAddress =
    locData?.addressDisplay ||
    [snapshot.contact.addressLine, snapshot.contact.city, snapshot.contact.state, snapshot.contact.pincode]
      .filter(Boolean)
      .join(", ");

  // Patient-useful hours summary (e.g. "Open 24×7" or "09:00 – 20:00")
  const firstOpenDay = snapshot.hours.find((h) => !h.closed);
  const is24x7 =
    snapshot.hours.length > 0 &&
    snapshot.hours.every((h) => !h.closed && h.opening === "00:00" && (h.closing === "23:59" || h.closing === "24:00"));
  const hoursSummary = is24x7
    ? "Open 24×7"
    : firstOpenDay
      ? `${firstOpenDay.opening} – ${firstOpenDay.closing}`
      : m.contact.closed;
  const shortLocation = [snapshot.contact.city, snapshot.contact.state].filter(Boolean).join(", ");
  const hasPhone = Boolean(snapshot.contact.visible && snapshot.contact.phone);

  // Single-page smooth-scroll nav
  const navItems = [
    { id: "home", label: m.nav.home },
    { id: "rates", label: m.nav.rates },
    ...(hasDoctors ? [{ id: "doctors", label: m.nav.doctors }] : []),
    ...(hasFacilities ? [{ id: "about", label: m.nav.about }] : []),
    { id: "contact", label: m.nav.contact },
  ];

  // Consistent refined editorial kicker (never database counts!)
  const EditorialKicker = ({ label }: { label: string }) => (
    <p
      className="text-xs font-semibold uppercase tracking-[0.22em] mb-2.5"
      style={{ color: isLightHex(accent) ? secondary : accent }}
    >
      {label}
    </p>
  );

  // Reusable patient-useful 3-card concierge strip (Location, Hours, Direct Call — ZERO stat counts!)
  const PatientConciergeCards = () => (
    <div className="grid gap-4 md:grid-cols-3">
      <a
        href={snapshot.contact.mapUrl || "#contact"}
        target={snapshot.contact.mapUrl ? "_blank" : undefined}
        rel={snapshot.contact.mapUrl ? "noopener noreferrer" : undefined}
        className="rounded-2xl bg-white p-6 shadow-md border border-stone-200/70 transition-transform hover:-translate-y-0.5 block"
      >
        <p className="text-[11px] uppercase tracking-[0.18em] font-semibold flex items-center gap-1.5" style={{ color: secondary }}>
          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          {m.contact.address}
        </p>
        <p className="text-sm font-medium mt-2 leading-relaxed text-stone-800 line-clamp-2">
          {shortLocation || fullAddress || m.contact.title}
        </p>
      </a>

      <a
        href="#contact"
        className="rounded-2xl bg-white p-6 shadow-md border border-stone-200/70 transition-transform hover:-translate-y-0.5 block"
      >
        <p className="text-[11px] uppercase tracking-[0.18em] font-semibold flex items-center gap-1.5" style={{ color: secondary }}>
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          {m.contact.hours}
        </p>
        <p className="text-base font-semibold mt-2" style={{ color: primary }}>
          {hoursSummary}
        </p>
      </a>

      <a
        href={hasPhone ? `tel:${snapshot.contact.phone.replace(/\s+/g, "")}` : "#contact"}
        className="rounded-2xl bg-white p-6 shadow-md border border-stone-200/70 transition-transform hover:-translate-y-0.5 block"
      >
        <p className="text-[11px] uppercase tracking-[0.18em] font-semibold flex items-center gap-1.5" style={{ color: secondary }}>
          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
          {m.contact.phone}
        </p>
        <p className="text-base font-semibold mt-2" style={{ color: primary }}>
          {hasPhone ? snapshot.contact.phone : m.hero.contactUs}
        </p>
      </a>
    </div>
  );

  // Reusable slim hairline patient utility bar (Phone · Hours · Directions)
  const PatientUtilityRow = () => (
    <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2.5 text-xs sm:text-sm text-stone-600">
      <span className="inline-flex items-center gap-2">
        <Clock className="h-4 w-4" style={{ color: accent }} aria-hidden="true" />
        <strong className="font-medium text-stone-800">{hoursSummary}</strong>
      </span>
      {hasPhone && (
        <a
          href={`tel:${snapshot.contact.phone.replace(/\s+/g, "")}`}
          className="inline-flex items-center gap-2 hover:underline underline-offset-4"
        >
          <Phone className="h-4 w-4" style={{ color: accent }} aria-hidden="true" />
          <strong className="font-medium text-stone-800">{snapshot.contact.phone}</strong>
        </a>
      )}
      {shortLocation && (
        <a href="#contact" className="inline-flex items-center gap-2 hover:underline underline-offset-4">
          <MapPin className="h-4 w-4" style={{ color: accent }} aria-hidden="true" />
          <span>{shortLocation}</span>
        </a>
      )}
    </div>
  );

  // =========================================================================
  // 10 BOUTIQUE EDITORIAL SINGLE-PAGE HEROES (ALL PATIENT-FIRST, ZERO COUNTS)
  // =========================================================================
  let heroSection: React.ReactNode;

  switch (tpl.layoutStyle) {
    // 1. Travertine Sanctuary — Warm stone split hero with serene concierge panel
    case "sanctuary-split":
      heroSection = (
        <section id="home" className="scroll-mt-20 border-b border-stone-200/80" style={{ backgroundColor: surface }}>
          <div className="mx-auto max-w-6xl px-5 sm:px-6 py-16 sm:py-24 grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs font-semibold uppercase tracking-[0.22em]" style={{ color: accent }}>
                {shortLocation || m.nav.home}
              </p>
              <h1
                className="text-4xl sm:text-6xl font-normal tracking-tight leading-[1.08]"
                style={{ color: secondary, fontFamily: SERIF_STACK }}
              >
                {displayName}
              </h1>
              <div className="h-px w-20" style={{ backgroundColor: accent }} />
              {locData?.tagline && (
                <p className="text-lg sm:text-xl text-stone-700 leading-relaxed max-w-xl">
                  {locData.tagline}
                </p>
              )}
              {locData?.description && (
                <p className="text-sm sm:text-base text-stone-600 leading-relaxed max-w-xl">
                  {locData.description}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <a
                  href="#rates"
                  className="inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-medium text-white shadow-xs hover:opacity-90 transition-opacity"
                  style={{ backgroundColor: primary }}
                >
                  {m.hero.viewRates}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href="#contact"
                  className="text-sm font-semibold underline underline-offset-4 hover:opacity-80"
                  style={{ color: secondary }}
                >
                  {m.hero.contactUs}
                </a>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-3xl bg-white border border-stone-200/80 p-8 shadow-sm space-y-6">
                <div className="border-b border-stone-100 pb-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: accent }}>
                    {m.contact.title}
                  </p>
                  <p className="text-xl mt-2" style={{ color: primary, fontFamily: SERIF_STACK }}>
                    {hoursSummary}
                  </p>
                </div>
                {fullAddress && (
                  <div className="flex items-start gap-3 text-sm text-stone-700">
                    <MapPin className="h-4 w-4 shrink-0 mt-1" style={{ color: primary }} aria-hidden="true" />
                    <p className="leading-relaxed">{fullAddress}</p>
                  </div>
                )}
                {hasPhone && (
                  <a
                    href={`tel:${snapshot.contact.phone.replace(/\s+/g, "")}`}
                    className="flex items-center justify-between rounded-2xl px-5 py-3.5 text-white transition-opacity hover:opacity-95"
                    style={{ backgroundColor: primary }}
                  >
                    <span className="flex items-center gap-2.5 text-sm font-medium">
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      {snapshot.contact.phone}
                    </span>
                    <ArrowRight className="h-4 w-4 opacity-80" aria-hidden="true" />
                  </a>
                )}
                {snapshot.contact.mapUrl && (
                  <a
                    href={snapshot.contact.mapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold underline underline-offset-4"
                    style={{ color: secondary }}
                  >
                    {m.contact.openMap}
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>
      );
      break;

    // 2. Midnight Concierge — Deep midnight-navy editorial masthead + 3 patient cards
    case "midnight-concierge":
      heroSection = (
        <section id="home" className="scroll-mt-20" style={{ backgroundColor: surface }}>
          <div
            className="text-white pt-16 sm:pt-24 pb-28 sm:pb-32"
            style={{
              background: `radial-gradient(ellipse at 75% 15%, ${secondary}55 0%, transparent 50%), ${primary}`,
            }}
          >
            <div className="mx-auto max-w-5xl px-5 sm:px-6 text-center space-y-6">
              <p className="text-xs font-semibold uppercase tracking-[0.26em]" style={{ color: accent }}>
                {shortLocation || m.nav.home}
              </p>
              <h1
                className="text-4xl sm:text-6xl font-normal tracking-tight leading-[1.08]"
                style={{ fontFamily: SERIF_STACK }}
              >
                {displayName}
              </h1>
              <div className="h-px w-24 mx-auto" style={{ backgroundColor: accent }} />
              {locData?.tagline && (
                <p className="text-lg sm:text-xl text-slate-200/90 max-w-2xl mx-auto leading-relaxed">
                  {locData.tagline}
                </p>
              )}
              <div className="flex flex-wrap justify-center gap-3 pt-3">
                <a
                  href="#rates"
                  className="inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-semibold hover:opacity-95"
                  style={{ backgroundColor: accent, color: accentInk }}
                >
                  {m.hero.viewRates}
                </a>
                <a
                  href="#contact"
                  className="inline-flex items-center gap-2 rounded-full border border-white/30 px-7 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
                >
                  {m.hero.contactUs}
                </a>
              </div>
            </div>
          </div>
          <div className="mx-auto max-w-5xl px-5 sm:px-6 -mt-14 pb-8 relative z-10">
            <PatientConciergeCards />
          </div>
        </section>
      );
      break;

    // 3. Oatmeal Atelier — Warm linen canvas with delicate arched welcome framing
    case "oatmeal-atelier":
      heroSection = (
        <section id="home" className="scroll-mt-20 border-b border-stone-200/80" style={{ backgroundColor: surface }}>
          <div className="mx-auto max-w-5xl px-5 sm:px-6 py-16 sm:py-24">
            <div className="rounded-t-[180px] rounded-b-3xl bg-white border border-stone-200/90 px-8 sm:px-16 py-14 sm:py-20 text-center space-y-6 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-[0.24em]" style={{ color: accent }}>
                {shortLocation || hoursSummary}
              </p>
              <h1
                className="text-4xl sm:text-5xl font-normal tracking-tight leading-[1.12] max-w-3xl mx-auto"
                style={{ color: primary, fontFamily: SERIF_STACK }}
              >
                {displayName}
              </h1>
              <div className="h-px w-16 mx-auto" style={{ backgroundColor: accent }} />
              {locData?.tagline && (
                <p className="text-base sm:text-xl text-stone-700 max-w-2xl mx-auto leading-relaxed">
                  {locData.tagline}
                </p>
              )}
              {locData?.description && (
                <p className="text-sm sm:text-base text-stone-600 max-w-xl mx-auto leading-relaxed">
                  {locData.description}
                </p>
              )}
              <div className="flex flex-wrap justify-center gap-4 pt-3">
                <a
                  href="#rates"
                  className="inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-medium text-white hover:opacity-90"
                  style={{ backgroundColor: primary }}
                >
                  {m.hero.viewRates}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href="#contact"
                  className="inline-flex items-center gap-2 rounded-full border px-7 py-3 text-sm font-medium hover:bg-stone-50"
                  style={{ borderColor: secondary, color: secondary }}
                >
                  {m.hero.contactUs}
                </a>
              </div>
              <div className="pt-8 border-t border-stone-100">
                <PatientUtilityRow />
              </div>
            </div>
          </div>
        </section>
      );
      break;

    // 4. Ivory Classic — Timeless double-rule heritage private clinic masthead
    case "ivory-classic":
      heroSection = (
        <section id="home" className="scroll-mt-20 border-b border-stone-200/80" style={{ backgroundColor: surface }}>
          <div className="mx-auto max-w-5xl px-5 sm:px-6 py-14 sm:py-22">
            <div className="border-y-2 py-12 sm:py-16 text-center space-y-6" style={{ borderColor: primary }}>
              <div className="border-y py-10 sm:py-12 space-y-5" style={{ borderColor: `${accent}88` }}>
                <p className="text-xs font-semibold uppercase tracking-[0.26em]" style={{ color: accent }}>
                  {shortLocation || m.nav.home}
                </p>
                <h1
                  className="text-4xl sm:text-6xl font-normal tracking-tight leading-[1.08]"
                  style={{ color: primary, fontFamily: SERIF_STACK }}
                >
                  {displayName}
                </h1>
                {locData?.tagline && (
                  <p className="text-lg sm:text-xl text-stone-700 max-w-2xl mx-auto leading-relaxed">
                    {locData.tagline}
                  </p>
                )}
                <div className="flex flex-wrap justify-center gap-4 pt-3">
                  <a
                    href="#rates"
                    className="inline-flex items-center gap-2 rounded-sm px-8 py-3 text-sm font-medium text-white tracking-wide hover:opacity-90"
                    style={{ backgroundColor: primary }}
                  >
                    {m.hero.viewRates}
                  </a>
                  <a
                    href="#contact"
                    className="inline-flex items-center gap-2 rounded-sm px-8 py-3 text-sm font-medium text-white tracking-wide hover:opacity-90"
                    style={{ backgroundColor: secondary }}
                  >
                    {m.hero.contactUs}
                  </a>
                </div>
              </div>
            </div>
            <div className="pt-8">
              <PatientUtilityRow />
            </div>
          </div>
        </section>
      );
      break;

    // 5. Monograph Serif — UNCHANGED (user loved!)
    case "editorial-serif":
      heroSection = (
        <section
          id="home"
          className="scroll-mt-20 border-b"
          style={{ backgroundColor: surface, borderColor: "#e7e5e0" }}
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-6 py-16 sm:py-24">
            <div className="max-w-4xl space-y-6">
              <p
                className="text-xs font-semibold uppercase tracking-[0.22em]"
                style={{ color: accent }}
              >
                {snapshot.contact.city ? `${snapshot.contact.city} — ` : ""}
                {lastUpdated}
              </p>
              <h1
                className="text-4xl sm:text-6xl font-normal tracking-tight leading-[1.08]"
                style={{ color: primary, fontFamily: SERIF_STACK }}
              >
                {displayName}
              </h1>
              <div className="h-px w-24" style={{ backgroundColor: accent }} />
              {locData?.tagline && (
                <p className="text-lg sm:text-xl text-stone-700 leading-relaxed max-w-2xl">
                  {locData.tagline}
                </p>
              )}
              {locData?.description && (
                <p className="text-sm sm:text-base text-stone-600 leading-relaxed max-w-2xl">
                  {locData.description}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4 pt-3">
                <a
                  href="#rates"
                  className="inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-medium text-white hover:opacity-90"
                  style={{ backgroundColor: secondary }}
                >
                  {m.hero.viewRates}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href="#contact"
                  className="text-sm font-semibold underline underline-offset-4 hover:opacity-80"
                  style={{ color: primary }}
                >
                  {m.hero.contactUs}
                </a>
              </div>
            </div>
          </div>
        </section>
      );
      break;

    // 6. Pearl Minimal — Serene Kinfolk-inspired centered minimalism
    case "pearl-minimal":
      heroSection = (
        <section id="home" className="scroll-mt-20 border-b border-stone-200/70" style={{ backgroundColor: surface }}>
          <div className="mx-auto max-w-4xl px-5 sm:px-6 py-20 sm:py-28 text-center space-y-7">
            <h1
              className="text-4xl sm:text-6xl font-normal tracking-tight leading-[1.1]"
              style={{ color: primary, fontFamily: SERIF_STACK }}
            >
              {displayName}
            </h1>
            <div className="h-px w-12 mx-auto" style={{ backgroundColor: accent }} />
            {locData?.tagline && (
              <p className="text-lg sm:text-xl leading-relaxed max-w-2xl mx-auto" style={{ color: secondary }}>
                {locData.tagline}
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-4 pt-2">
              <a
                href="#rates"
                className="inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-medium text-white hover:opacity-90"
                style={{ backgroundColor: primary }}
              >
                {m.hero.viewRates}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <a
                href="#contact"
                className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-7 py-3 text-sm font-medium text-stone-800 hover:bg-stone-50"
              >
                {m.hero.contactUs}
              </a>
            </div>
            <div className="pt-10 border-t border-stone-200/80">
              <PatientUtilityRow />
            </div>
          </div>
        </section>
      );
      break;

    // 7. Emerald Pavilion — KEPT (user loved!), 3 floating cards upgraded to patient info ONLY!
    case "botanical-band":
      heroSection = (
        <section id="home" className="scroll-mt-20" style={{ backgroundColor: surface }}>
          <div
            className="text-white pt-16 sm:pt-24 pb-28 sm:pb-32"
            style={{
              background: `radial-gradient(ellipse at 20% 0%, ${secondary}60 0%, transparent 55%), ${primary}`,
            }}
          >
            <div className="mx-auto max-w-5xl px-5 sm:px-6 text-center space-y-5">
              <p
                className="text-xs font-semibold uppercase tracking-[0.22em]"
                style={{ color: accent }}
              >
                {shortLocation || "Welcome"}
              </p>
              <h1
                className="text-4xl sm:text-6xl font-normal tracking-tight leading-[1.1]"
                style={{ fontFamily: SERIF_STACK }}
              >
                {displayName}
              </h1>
              {locData?.tagline && (
                <p className="text-lg text-white/85 max-w-2xl mx-auto leading-relaxed">
                  {locData.tagline}
                </p>
              )}
              <div className="flex flex-wrap justify-center gap-3 pt-3">
                <a
                  href="#rates"
                  className="inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-semibold hover:opacity-95"
                  style={{ backgroundColor: accent, color: accentInk }}
                >
                  {m.hero.viewRates}
                </a>
                <a
                  href="#contact"
                  className="inline-flex items-center gap-2 rounded-full border border-white/30 px-7 py-3 text-sm font-semibold text-white hover:bg-white/10"
                >
                  {m.hero.contactUs}
                </a>
              </div>
            </div>
          </div>

          <div className="mx-auto max-w-5xl px-5 sm:px-6 -mt-14 pb-8 relative z-10">
            <PatientConciergeCards />
          </div>
        </section>
      );
      break;

    // 8. Coastal Linen — Airy framed ivory sanctuary card over sea-glass wash
    case "coastal-linen":
      heroSection = (
        <section
          id="home"
          className="scroll-mt-20 py-12 sm:py-20"
          style={{
            background: `linear-gradient(180deg, ${surface} 0%, #e9f0f4 100%)`,
          }}
        >
          <div className="mx-auto max-w-5xl px-5 sm:px-6">
            <div className="rounded-3xl bg-white border border-slate-200/80 shadow-lg shadow-slate-900/5 overflow-hidden">
              <div className="h-1.5 w-full" style={{ backgroundColor: primary }} />
              <div className="p-9 sm:p-14 grid gap-8 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-8 space-y-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.22em]" style={{ color: secondary }}>
                    {shortLocation || m.nav.home}
                  </p>
                  <h1
                    className="text-3xl sm:text-5xl font-normal tracking-tight leading-[1.12]"
                    style={{ color: primary, fontFamily: SERIF_STACK }}
                  >
                    {displayName}
                  </h1>
                  {locData?.tagline && (
                    <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                      {locData.tagline}
                    </p>
                  )}
                </div>
                <div className="lg:col-span-4 flex flex-col gap-3">
                  <a
                    href="#rates"
                    className="inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-medium text-white hover:opacity-95"
                    style={{ backgroundColor: primary }}
                  >
                    {m.hero.viewRates}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a
                    href="#contact"
                    className="inline-flex items-center justify-center gap-2 rounded-full border px-6 py-3 text-sm font-medium hover:bg-slate-50"
                    style={{ borderColor: secondary, color: secondary }}
                  >
                    {m.hero.contactUs}
                  </a>
                </div>
              </div>
              <div className="border-t border-slate-100 bg-slate-50/60 px-9 py-4">
                <PatientUtilityRow />
              </div>
            </div>
          </div>
        </section>
      );
      break;

    // 9. Bordeaux & Stone — Rich heritage split panel with ivory editorial column
    case "bordeaux-split":
      heroSection = (
        <section id="home" className="scroll-mt-20 border-b border-stone-200" style={{ backgroundColor: surface }}>
          <div className="mx-auto max-w-6xl px-5 sm:px-6 py-12 sm:py-20">
            <div className="grid overflow-hidden rounded-3xl border border-stone-200/90 shadow-sm md:grid-cols-12">
              <div
                className="md:col-span-5 p-9 sm:p-12 text-white flex flex-col justify-between gap-8"
                style={{ backgroundColor: primary }}
              >
                <p className="text-xs font-semibold uppercase tracking-[0.24em]" style={{ color: accent }}>
                  {shortLocation || m.nav.home}
                </p>
                <div className="space-y-4">
                  <h1
                    className="text-3xl sm:text-4xl font-normal leading-[1.15]"
                    style={{ fontFamily: SERIF_STACK }}
                  >
                    {displayName}
                  </h1>
                  <div className="h-px w-14" style={{ backgroundColor: accent }} />
                </div>
                <div className="space-y-1.5 text-xs text-white/80">
                  <p>{hoursSummary}</p>
                  {hasPhone && <p className="font-semibold text-white">{snapshot.contact.phone}</p>}
                </div>
              </div>
              <div className="md:col-span-7 bg-white p-9 sm:p-12 flex flex-col justify-center gap-6">
                {locData?.tagline && (
                  <p className="text-xl sm:text-2xl leading-snug text-stone-800" style={{ fontFamily: SERIF_STACK }}>
                    {locData.tagline}
                  </p>
                )}
                {locData?.description && (
                  <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
                    {locData.description}
                  </p>
                )}
                <div className="flex flex-wrap gap-3 pt-2">
                  <a
                    href="#rates"
                    className="inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-medium text-white hover:opacity-95"
                    style={{ backgroundColor: secondary }}
                  >
                    {m.hero.viewRates}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a
                    href="#contact"
                    className="inline-flex items-center gap-2 rounded-full border px-7 py-3 text-sm font-medium hover:bg-stone-50"
                    style={{ borderColor: primary, color: primary }}
                  >
                    {m.hero.contactUs}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      );
      break;

    // 10. Espresso Gallery — Luxury gallery masthead with antique-gold rule & cream flow
    case "espresso-gallery":
    default:
      heroSection = (
        <section id="home" className="scroll-mt-20" style={{ backgroundColor: surface }}>
          <div className="text-white py-20 sm:py-28" style={{ backgroundColor: primary }}>
            <div className="mx-auto max-w-5xl px-5 sm:px-6 space-y-6">
              <div className="flex items-center gap-4">
                <span className="h-px w-12" style={{ backgroundColor: accent }} />
                <span className="text-xs font-semibold uppercase tracking-[0.26em]" style={{ color: accent }}>
                  {shortLocation || m.nav.home}
                </span>
              </div>
              <h1
                className="text-4xl sm:text-6xl font-normal tracking-tight leading-[1.08] max-w-4xl"
                style={{ fontFamily: SERIF_STACK }}
              >
                {displayName}
              </h1>
              {locData?.tagline && (
                <p className="text-lg sm:text-xl text-stone-300 max-w-2xl leading-relaxed">
                  {locData.tagline}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4 pt-3">
                <a
                  href="#rates"
                  className="inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-semibold hover:opacity-95"
                  style={{ backgroundColor: accent, color: accentInk }}
                >
                  {m.hero.viewRates}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href="#contact"
                  className="inline-flex items-center gap-2 rounded-full border border-white/25 px-7 py-3 text-sm font-medium text-white hover:bg-white/10"
                >
                  {m.hero.contactUs}
                </a>
              </div>
            </div>
          </div>
          <div className="border-b border-stone-200 bg-white py-5 px-5 sm:px-6">
            <PatientUtilityRow />
          </div>
        </section>
      );
      break;
  }

  return (
    <div
      lang={locale}
      dir={localeDir}
      className="min-h-screen flex flex-col scroll-smooth text-stone-900"
      style={{ backgroundColor: surface }}
    >
      <a href="#home" className="skip-link">
        Skip to content
      </a>

      {isPreview && (
        <div
          role="status"
          className="bg-amber-600 text-white text-center px-4 py-2 text-xs sm:text-sm font-semibold"
        >
          {m.status.previewBanner}
        </div>
      )}

      {snapshot.isDemo && (
        <div
          className="text-white/90 text-center px-4 py-1.5 text-[11px] tracking-wide"
          style={{ backgroundColor: isDarkHero ? "#0b1220" : primary }}
        >
          Synthetic Demonstration Site — fictional details and sample rates only.
        </div>
      )}

      <SinglePageNav
        displayName={displayName}
        logoUrl={snapshot.branding.logoUrl}
        primaryColor={isDarkHero ? secondary : primary}
        secondaryColor={primary}
        buttonColor={isDarkHero ? secondary : primary}
        navBg={isDarkHero ? "dark" : "white"}
        navItems={navItems}
        locale={locale}
        enabledLocales={snapshot.branding.enabledLocales}
        isPreview={isPreview}
        languageLabel={m.nav.language}
      />

      <main className="flex-1">
        {/* RATES SECTION */}
        {heroSection}

        <section id="rates" className="scroll-mt-20 py-16 sm:py-22 bg-white">
          <div className="mx-auto max-w-6xl px-5 sm:px-6">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 pb-6">
              <div>
                <EditorialKicker label={m.nav.rates} />
                <h2
                  className="text-3xl sm:text-4xl font-normal tracking-tight"
                  style={{ color: primary, fontFamily: SERIF_STACK }}
                >
                  {m.rates.title}
                </h2>
                <p className="text-sm text-stone-600 mt-1.5">{m.rates.subtitle}</p>
              </div>
              <p className="text-xs text-stone-500">
                {m.hero.lastUpdated}: {lastUpdated} (IST)
              </p>
            </div>
            <RateSearchTable snapshot={snapshot} locale={locale} labels={m.rates} />
          </div>
        </section>

        {/* DOCTORS SECTION */}
        {hasDoctors && (
          <section
            id="doctors"
            className="scroll-mt-20 py-16 sm:py-22 border-t border-stone-200/70"
            style={{ backgroundColor: surface }}
          >
            <div className="mx-auto max-w-6xl px-5 sm:px-6">
              <div className="mb-10">
                <EditorialKicker label={m.nav.doctors} />
                <h2
                  className="text-3xl sm:text-4xl font-normal tracking-tight flex items-center gap-3"
                  style={{ color: primary, fontFamily: SERIF_STACK }}
                >
                  <Stethoscope className="h-6 w-6 shrink-0" style={{ color: secondary }} aria-hidden="true" />
                  {m.doctors.title}
                </h2>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {snapshot.doctors.map((d) => {
                  const dt = d.translations[locale];
                  const name = dt?.displayName || d.name;
                  return (
                    <article
                      key={d.id}
                      className="rounded-2xl border border-stone-200/80 bg-white p-7 transition-shadow hover:shadow-md"
                    >
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-full text-white font-medium text-base mb-5"
                        style={{ backgroundColor: primary, fontFamily: SERIF_STACK }}
                        aria-hidden="true"
                      >
                        {name.replace(/^Dr\.?\s*/i, "").slice(0, 1).toUpperCase()}
                      </div>
                      <h3 className="text-xl font-normal text-stone-900" style={{ fontFamily: SERIF_STACK }}>
                        {name}
                      </h3>
                      <p className="text-sm font-medium mt-1" style={{ color: secondary }}>
                        {dt?.speciality || d.speciality}
                      </p>
                      <p className="text-xs text-stone-600 mt-1">{dt?.qualification || d.qualification}</p>
                      {d.registrationNumber && (
                        <p className="text-xs text-stone-500 mt-4 pt-3 border-t border-stone-100">
                          {m.doctors.registration}: {d.registrationNumber}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* FACILITIES & ABOUT SECTION */}
        {hasFacilities && (
          <section id="about" className="scroll-mt-20 py-16 sm:py-22 border-t border-stone-200/70 bg-white">
            <div className="mx-auto max-w-6xl px-5 sm:px-6 space-y-10">
              <div className="max-w-3xl">
                <EditorialKicker label={m.nav.about} />
                <h2
                  className="text-3xl sm:text-4xl font-normal tracking-tight"
                  style={{ color: primary, fontFamily: SERIF_STACK }}
                >
                  {m.facilities.title}
                </h2>
                {locData?.description && (
                  <p className="text-sm sm:text-base text-stone-600 mt-3 leading-relaxed">
                    {locData.description}
                  </p>
                )}
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {snapshot.facilities.map((f) => {
                  const ft = f.translations[locale] ?? f.translations[snapshot.branding.defaultLocale];
                  if (!ft?.name) return null;
                  return (
                    <div
                      key={f.id}
                      className="rounded-2xl border border-stone-200/80 p-6 flex items-start gap-3.5"
                      style={{ backgroundColor: surface }}
                    >
                      <CheckCircle2
                        className="h-5 w-5 shrink-0 mt-0.5"
                        style={{ color: secondary }}
                        aria-hidden="true"
                      />
                      <div>
                        <h3 className="font-semibold text-stone-900">{ft.name}</h3>
                        {ft.description && (
                          <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">{ft.description}</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* CONTACT & OPERATING HOURS SECTION */}
        <section
          id="contact"
          className="scroll-mt-20 py-16 sm:py-22 border-t border-stone-200/70"
          style={{ backgroundColor: surface }}
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-6">
            <div className="mb-10">
              <EditorialKicker label={m.nav.contact} />
              <h2
                className="text-3xl sm:text-4xl font-normal tracking-tight"
                style={{ color: primary, fontFamily: SERIF_STACK }}
              >
                {m.contact.title}
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-stone-200/80 bg-white p-8 space-y-6">
                <div className="flex items-start gap-3.5">
                  <MapPin className="h-5 w-5 mt-0.5 shrink-0" style={{ color: primary }} aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-stone-500">
                      {m.contact.address}
                    </p>
                    <p className="text-sm text-stone-900 mt-1 leading-relaxed">{fullAddress}</p>
                    {snapshot.contact.mapUrl && (
                      <a
                        href={snapshot.contact.mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold mt-2.5 underline underline-offset-4"
                        style={{ color: secondary }}
                      >
                        {m.contact.openMap}
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
                {hasPhone && (
                  <div className="flex items-start gap-3.5">
                    <Phone className="h-5 w-5 mt-0.5 shrink-0" style={{ color: primary }} aria-hidden="true" />
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-stone-500">
                        {m.contact.phone}
                      </p>
                      <a
                        href={`tel:${snapshot.contact.phone.replace(/\s+/g, "")}`}
                        className="text-sm font-semibold text-stone-900 hover:underline mt-1 block"
                      >
                        {snapshot.contact.phone}
                      </a>
                    </div>
                  </div>
                )}
                {snapshot.contact.visible && snapshot.contact.email && (
                  <div className="flex items-start gap-3.5">
                    <Mail className="h-5 w-5 mt-0.5 shrink-0" style={{ color: primary }} aria-hidden="true" />
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-stone-500">
                        {m.contact.email}
                      </p>
                      <a
                        href={`mailto:${snapshot.contact.email}`}
                        className="text-sm font-medium text-stone-900 hover:underline mt-1 block"
                      >
                        {snapshot.contact.email}
                      </a>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-stone-200/80 bg-white p-8">
                <h3
                  className="text-sm font-semibold uppercase tracking-[0.16em] flex items-center gap-2 mb-5"
                  style={{ color: primary }}
                >
                  <Clock className="h-4 w-4" style={{ color: secondary }} aria-hidden="true" />
                  {m.contact.hours}
                </h3>
                <dl className="divide-y divide-stone-100 text-sm">
                  {snapshot.hours.map((h) => (
                    <div key={h.weekday} className="flex justify-between py-2.5">
                      <dt className="text-stone-600">
                        {m.days[String(h.weekday) as keyof typeof m.days]}
                      </dt>
                      <dd className="font-medium text-stone-900">
                        {h.closed ? m.contact.closed : `${h.opening} – ${h.closing}`}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer
        className="border-t mt-auto pb-24 md:pb-12"
        style={{
          backgroundColor: isDarkHero ? primary : "#ffffff",
          color: isDarkHero ? "#e5e7eb" : "#57534e",
          borderColor: isDarkHero ? "transparent" : "#e7e5e4",
        }}
      >
        <div className="mx-auto max-w-6xl px-5 sm:px-6 py-10 text-xs space-y-3">
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {snapshot.registration.number && (
              <span>
                <strong className={isDarkHero ? "text-white" : "text-stone-900"}>
                  {m.footer.registration}:
                </strong>{" "}
                {snapshot.registration.number}
              </span>
            )}
            {snapshot.registration.authority && (
              <span>
                <strong className={isDarkHero ? "text-white" : "text-stone-900"}>
                  {m.footer.authority}:
                </strong>{" "}
                {snapshot.registration.authority}
              </span>
            )}
            <span>
              <strong className={isDarkHero ? "text-white" : "text-stone-900"}>
                {m.hero.lastUpdated}:
              </strong>{" "}
              {lastUpdated}
            </span>
          </div>
          <p className="max-w-4xl leading-relaxed opacity-85">{m.footer.disclaimer}</p>
          {isAutoTranslated && (
            <p className="max-w-4xl text-[11px] leading-relaxed opacity-75">
              This language version was automatically translated from English. Please confirm critical medical details or service charges directly with the establishment.
            </p>
          )}
          <p className="opacity-85">
            {m.footer.poweredBy} <span className="font-semibold">Niventra Health</span>
          </p>
        </div>
      </footer>

      <FloatingActions
        phone={snapshot.contact.phone}
        whatsappNumber={snapshot.contact.whatsappNumber}
        displayName={displayName}
        visible={snapshot.contact.visible}
      />
    </div>
  );
}
