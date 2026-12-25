import Link from "next/link";
import { Building2, Clock, ExternalLink, FileText, Mail, MapPin, Phone, Stethoscope } from "lucide-react";
import type { Locale } from "@/lib/validation";
import type { PublicSnapshotV1 } from "@/modules/publication";
import { RateSearchTable } from "./RateSearchTable";
import enMessages from "@/messages/en.json";
import mrMessages from "@/messages/mr.json";
import hiMessages from "@/messages/hi.json";

const MESSAGES = { en: enMessages, mr: mrMessages, hi: hiMessages };

const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  mr: "मराठी",
  hi: "हिन्दी",
};

export type TenantPageSection = "home" | "rates" | "doctors" | "about" | "contact";

export function TenantSiteView({
  snapshot,
  locale,
  section = "home",
  isPreview = false,
  previewBasePath,
}: {
  snapshot: PublicSnapshotV1;
  locale: Locale;
  section?: TenantPageSection;
  isPreview?: boolean;
  previewBasePath?: string;
}) {
  const m = MESSAGES[locale] ?? enMessages;
  const locData = snapshot.locales[locale] ?? snapshot.locales[snapshot.branding.defaultLocale];
  const displayName = locData?.displayName || snapshot.slug;
  const accent = snapshot.branding.brandColor || "#0f766e";
  const lastUpdated = new Date(snapshot.publishedAt).toLocaleDateString(
    locale === "mr" ? "mr-IN" : locale === "hi" ? "hi-IN" : "en-IN",
    { timeZone: "Asia/Kolkata", year: "numeric", month: "short", day: "numeric" }
  );

  const navBase = isPreview && previewBasePath ? previewBasePath : `/${locale}`;
  const hasDoctors = snapshot.doctors.length > 0;
  const hasFacilities = snapshot.facilities.length > 0;

  return (
    <div lang={locale} className="min-h-screen flex flex-col bg-slate-50 text-navy-900">
      <a href="#main-content" className="skip-link">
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
        <div className="bg-navy-900 text-slate-100 text-center px-4 py-1.5 text-xs">
          Synthetic Demonstration Site — fictional establishment details and sample rates only.
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <Link href={navBase} className="flex items-center gap-2.5 min-w-0">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white font-bold text-sm"
              style={{ backgroundColor: accent }}
              aria-hidden="true"
            >
              {displayName.slice(0, 1).toUpperCase()}
            </span>
            <span className="font-semibold text-base sm:text-lg text-navy-900 truncate">
              {displayName}
            </span>
          </Link>

          <nav aria-label="Primary" className="flex flex-wrap items-center gap-1 sm:gap-2 text-sm">
            {!isPreview && (
              <>
                <Link
                  href={`/${locale}`}
                  className={`rounded-md px-2.5 py-1.5 font-medium ${section === "home" ? "bg-slate-100 text-navy-900" : "text-slate-700 hover:bg-slate-100"}`}
                >
                  {m.nav.home}
                </Link>
                <Link
                  href={`/${locale}/rates`}
                  className={`rounded-md px-2.5 py-1.5 font-medium ${section === "rates" ? "bg-slate-100 text-navy-900" : "text-slate-700 hover:bg-slate-100"}`}
                >
                  {m.nav.rates}
                </Link>
                {hasDoctors && (
                  <Link
                    href={`/${locale}/doctors`}
                    className={`rounded-md px-2.5 py-1.5 font-medium ${section === "doctors" ? "bg-slate-100 text-navy-900" : "text-slate-700 hover:bg-slate-100"}`}
                  >
                    {m.nav.doctors}
                  </Link>
                )}
                <Link
                  href={`/${locale}/about`}
                  className={`rounded-md px-2.5 py-1.5 font-medium ${section === "about" ? "bg-slate-100 text-navy-900" : "text-slate-700 hover:bg-slate-100"}`}
                >
                  {m.nav.about}
                </Link>
                <Link
                  href={`/${locale}/contact`}
                  className={`rounded-md px-2.5 py-1.5 font-medium ${section === "contact" ? "bg-slate-100 text-navy-900" : "text-slate-700 hover:bg-slate-100"}`}
                >
                  {m.nav.contact}
                </Link>
              </>
            )}
            <div className="flex items-center gap-1 ml-1 pl-2 border-l border-slate-200" aria-label={m.nav.language}>
              {snapshot.branding.enabledLocales.map((loc) => (
                <Link
                  key={loc}
                  href={isPreview ? `?locale=${loc}` : `/${loc}${section === "home" ? "" : `/${section}`}`}
                  className={`rounded px-2 py-1 text-xs font-medium ${
                    loc === locale
                      ? "bg-navy-900 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                  hrefLang={loc}
                >
                  {LOCALE_LABELS[loc]}
                </Link>
              ))}
            </div>
          </nav>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        {section === "home" && (
          <section className="border-b border-slate-200 bg-white">
            <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
              <div className="max-w-3xl space-y-4">
                <p className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 capitalize">
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {snapshot.type.replace(/_/g, " ")}
                </p>
                <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-navy-900">
                  {displayName}
                </h1>
                {locData?.tagline && (
                  <p className="text-lg text-slate-700 leading-relaxed">{locData.tagline}</p>
                )}
                {locData?.description && (
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    {locData.description}
                  </p>
                )}
                <div className="flex flex-wrap gap-3 pt-2">
                  <Link
                    href={isPreview ? "#rates-section" : `/${locale}/rates`}
                    className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:opacity-95"
                    style={{ backgroundColor: accent }}
                  >
                    <FileText className="h-4 w-4" aria-hidden="true" />
                    {m.hero.viewRates}
                  </Link>
                  <Link
                    href={isPreview ? "#contact-section" : `/${locale}/contact`}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-navy-900 hover:bg-slate-50"
                  >
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    {m.hero.contactUs}
                  </Link>
                </div>
                <p className="text-xs text-slate-500 pt-1">
                  {m.hero.lastUpdated}: {lastUpdated} (IST)
                </p>
              </div>
            </div>
          </section>
        )}

        {(section === "home" || section === "rates") && (
          <section id="rates-section" className="mx-auto max-w-6xl px-4 py-10">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-navy-900">{m.rates.title}</h2>
              <p className="text-sm text-slate-600 mt-1">{m.rates.subtitle}</p>
            </div>
            <RateSearchTable snapshot={snapshot} locale={locale} labels={m.rates} />
          </section>
        )}

        {hasDoctors && (section === "home" || section === "doctors") && (
          <section id="doctors-section" className="mx-auto max-w-6xl px-4 py-10 border-t border-slate-200">
            <h2 className="text-2xl font-bold text-navy-900 mb-6 flex items-center gap-2">
              <Stethoscope className="h-6 w-6" style={{ color: accent }} aria-hidden="true" />
              {m.doctors.title}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {snapshot.doctors.map((d) => {
                const dt = d.translations[locale];
                return (
                  <article
                    key={d.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-1.5"
                  >
                    <h3 className="font-semibold text-navy-900">{dt?.displayName || d.name}</h3>
                    <p className="text-sm font-medium" style={{ color: accent }}>
                      {dt?.speciality || d.speciality}
                    </p>
                    <p className="text-xs text-slate-600">{dt?.qualification || d.qualification}</p>
                    {d.registrationNumber && (
                      <p className="text-xs text-slate-500 pt-1">
                        {m.doctors.registration}: {d.registrationNumber}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {section === "doctors" && !hasDoctors && (
          <section className="mx-auto max-w-6xl px-4 py-10">
            <h1 className="text-2xl font-bold text-navy-900 mb-4">{m.doctors.title}</h1>
            <p className="text-slate-600">{m.doctors.empty}</p>
          </section>
        )}

        {(section === "about" || (section === "home" && hasFacilities)) && (
          <section className="mx-auto max-w-6xl px-4 py-10 border-t border-slate-200">
            {section === "about" && (
              <div className="max-w-3xl mb-8 space-y-3">
                <h1 className="text-3xl font-bold text-navy-900">{displayName}</h1>
                <p className="text-slate-700 leading-relaxed">{locData?.description}</p>
              </div>
            )}
            {hasFacilities && (
              <>
                <h2 className="text-2xl font-bold text-navy-900 mb-5">{m.facilities.title}</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {snapshot.facilities.map((f) => {
                    const ft = f.translations[locale] ?? f.translations[snapshot.branding.defaultLocale];
                    if (!ft?.name) return null;
                    return (
                      <div key={f.id} className="rounded-xl border border-slate-200 bg-white p-4">
                        <h3 className="font-semibold text-navy-900">{ft.name}</h3>
                        {ft.description && (
                          <p className="text-xs text-slate-600 mt-1">{ft.description}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}

        {(section === "home" || section === "contact") && (
          <section id="contact-section" className="mx-auto max-w-6xl px-4 py-10 border-t border-slate-200">
            <h2 className="text-2xl font-bold text-navy-900 mb-6">{m.contact.title}</h2>
            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">{m.contact.address}</p>
                    <p className="text-sm text-navy-900 mt-0.5">
                      {locData?.addressDisplay ||
                        [snapshot.contact.addressLine, snapshot.contact.city, snapshot.contact.state, snapshot.contact.pincode]
                          .filter(Boolean)
                          .join(", ")}
                    </p>
                    {snapshot.contact.mapUrl && (
                      <a
                        href={snapshot.contact.mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium mt-2 underline"
                        style={{ color: accent }}
                      >
                        {m.contact.openMap}
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
                {snapshot.contact.visible && snapshot.contact.phone && (
                  <div className="flex items-start gap-3">
                    <Phone className="h-5 w-5 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-semibold uppercase text-slate-500">{m.contact.phone}</p>
                      <a href={`tel:${snapshot.contact.phone.replace(/\s+/g, "")}`} className="text-sm font-medium text-navy-900 hover:underline">
                        {snapshot.contact.phone}
                      </a>
                    </div>
                  </div>
                )}
                {snapshot.contact.visible && snapshot.contact.email && (
                  <div className="flex items-start gap-3">
                    <Mail className="h-5 w-5 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-semibold uppercase text-slate-500">{m.contact.email}</p>
                      <a href={`mailto:${snapshot.contact.email}`} className="text-sm font-medium text-navy-900 hover:underline">
                        {snapshot.contact.email}
                      </a>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h3 className="text-sm font-semibold text-navy-900 flex items-center gap-2 mb-4">
                  <Clock className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  {m.contact.hours}
                </h3>
                <dl className="divide-y divide-slate-100 text-sm">
                  {snapshot.hours.map((h) => (
                    <div key={h.weekday} className="flex justify-between py-2">
                      <dt className="text-slate-700">
                        {m.days[String(h.weekday) as keyof typeof m.days]}
                      </dt>
                      <dd className="font-medium text-navy-900">
                        {h.closed ? m.contact.closed : `${h.opening} – ${h.closing}`}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="mx-auto max-w-6xl px-4 py-8 text-xs text-slate-600 space-y-3">
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {snapshot.registration.number && (
              <span>
                <strong className="text-navy-800">{m.footer.registration}:</strong>{" "}
                {snapshot.registration.number}
              </span>
            )}
            {snapshot.registration.authority && (
              <span>
                <strong className="text-navy-800">{m.footer.authority}:</strong>{" "}
                {snapshot.registration.authority}
              </span>
            )}
            <span>
              <strong className="text-navy-800">{m.hero.lastUpdated}:</strong> {lastUpdated}
            </span>
          </div>
          <p className="max-w-4xl leading-relaxed text-slate-500">{m.footer.disclaimer}</p>
          <p className="text-slate-500">
            {m.footer.poweredBy} <span className="font-semibold text-navy-700">Niventra Health</span>
          </p>
        </div>
      </footer>
    </div>
  );
}
