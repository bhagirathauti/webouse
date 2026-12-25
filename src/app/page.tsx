import Link from "next/link";
import { ArrowRight, CheckCircle2, Globe2, ShieldCheck, FileText } from "lucide-react";

export default function MarketingHomePage() {
  const isDemoMode = process.env.APP_ENV !== "production";
  const baseDomain = process.env.PUBLIC_BASE_DOMAIN || "localhost";
  const monthlyPrice = (Number(process.env.BILLING_MONTHLY_PRICE_PAISE || 9900) / 100).toFixed(0);
  const annualEnabled = process.env.BILLING_ANNUAL_ENABLED === "true";

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 font-bold text-lg text-navy-900">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700 text-white text-sm">
              N
            </span>
            Niventra Health
          </Link>
          <nav className="flex items-center gap-4 text-sm font-medium text-slate-700">
            <Link href="/pricing" className="hover:text-navy-900">
              Pricing
            </Link>
            <Link href="/legal/privacy" className="hover:text-navy-900">
              Policies
            </Link>
            <Link href="/login" className="hover:text-navy-900">
              Sign in
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-brand-700 px-4 py-2 text-white hover:bg-brand-800"
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      {isDemoMode && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs text-amber-900">
          Local Demo Mode — mock payments, synthetic sample hospitals/clinics/labs, and local email capture are active.
        </div>
      )}

      <main id="main" className="flex-1">
        <section className="bg-white border-b border-slate-200">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
            <div className="max-w-3xl space-y-6">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 border border-brand-200 px-3 py-1 text-xs font-semibold text-brand-800">
                Built for hospitals, clinics, dental clinics &amp; diagnostic labs
              </p>
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-navy-900 leading-tight">
                Publish a clear, multilingual healthcare website and service rate card.
              </h1>
              <p className="text-lg text-slate-600 leading-relaxed">
                Manage establishment details, doctors, timings, and INR service prices in English, Marathi, and Hindi from one dashboard. Publish on a dedicated subdomain or verify your own custom domain.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-6 py-3 text-sm font-semibold text-white hover:bg-brand-800 shadow-xs"
                >
                  Create your establishment site
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/pricing"
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-navy-900 hover:bg-slate-50"
                >
                  ₹{monthlyPrice}/month pricing
                </Link>
              </div>
              <p className="text-xs text-slate-500">
                Informational website and rate-card publishing service only. No patient records, medical advice, or statutory compliance guarantees.
              </p>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14">
          <div className="grid gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
              <FileText className="h-6 w-6 text-brand-700" aria-hidden="true" />
              <h2 className="font-semibold text-navy-900">Structured Rate Cards</h2>
              <p className="text-sm text-slate-600">
                Integer INR pricing, fixed/range/free options, categories, CSV preview &amp; atomic import, and searchable public tables.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
              <Globe2 className="h-6 w-6 text-brand-700" aria-hidden="true" />
              <h2 className="font-semibold text-navy-900">English, Marathi &amp; Hindi</h2>
              <p className="text-sm text-slate-600">
                Explicit locale routes (<code>/en</code>, <code>/mr</code>, <code>/hi</code>) backed by owner-reviewed translations — zero silent machine translation.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
              <ShieldCheck className="h-6 w-6 text-brand-700" aria-hidden="true" />
              <h2 className="font-semibold text-navy-900">Immutable Revisions &amp; Isolation</h2>
              <p className="text-sm text-slate-600">
                Private verification evidence review, draft previews with expiring links, atomic publish/rollback, and tenant-isolated hosting.
              </p>
            </div>
          </div>
        </section>

        {isDemoMode && (
          <section className="mx-auto max-w-6xl px-4 pb-16">
            <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-4">
              <h2 className="text-xl font-bold text-navy-900">Explore Synthetic Demo Sites</h2>
              <p className="text-sm text-slate-600">
                After running <code>pnpm dev:bootstrap</code>, these three fictional healthcare establishments are served from the same shared renderer:
              </p>
              <div className="grid gap-4 sm:grid-cols-3 pt-2">
                {[
                  { name: "Sai Multispeciality Hospital", type: "Hospital", slug: "saihospital" },
                  { name: "Patil Family Clinic", type: "Clinic", slug: "patilclinic" },
                  { name: "City Pathology Lab", type: "Pathology Lab", slug: "citylab" },
                ].map((site) => (
                  <a
                    key={site.slug}
                    href={`http://${site.slug}.${baseDomain}:3000/en`}
                    className="rounded-lg border border-slate-200 p-4 hover:border-brand-600 hover:bg-brand-50/40 transition-colors block"
                  >
                    <p className="text-xs font-medium text-brand-700">{site.type} (Demo)</p>
                    <p className="font-semibold text-navy-900 mt-1">{site.name}</p>
                    <p className="text-xs text-slate-500 mt-1 truncate">
                      {site.slug}.{baseDomain}/en
                    </p>
                  </a>
                ))}
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                  ₹{monthlyPrice}/month per published establishment
                </span>
                {annualEnabled && (
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                    Optional annual plan available
                  </span>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
          <p>{process.env.PLATFORM_LEGAL_NAME || "Niventra Health (Demo Mode)"}</p>
          <div className="flex flex-wrap gap-4">
            <Link href="/legal/privacy" className="hover:underline">Privacy (Draft)</Link>
            <Link href="/legal/terms" className="hover:underline">Terms (Draft)</Link>
            <Link href="/legal/refund" className="hover:underline">Refunds (Draft)</Link>
            <Link href="/legal/disclosure" className="hover:underline">Rate Disclosure (Draft)</Link>
            <Link href="/legal/domains" className="hover:underline">Domains (Draft)</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
