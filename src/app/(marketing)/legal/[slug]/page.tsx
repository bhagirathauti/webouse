import Link from "next/link";
import { notFound } from "next/navigation";

const POLICIES: Record<string, { title: string; sections: string[] }> = {
  privacy: {
    title: "Privacy Notice (Draft — Legal Review Required)",
    sections: [
      "Niventra Health stores business representative account details and establishment information necessary to publish informational healthcare websites and rate cards.",
      "Do NOT upload patient records, clinical notes, diagnostic reports, or personal medical data. This platform is not an EHR/EMR system.",
      "Private verification documents are isolated in private object storage, downloadable only by authorised establishment owners and platform reviewers with audit logging.",
      "Establishments can export their scoped data as JSON/CSV or submit a closure request subject to retention and dispute-hold policies.",
    ],
  },
  terms: {
    title: "Terms of Service (Draft — Legal Review Required)",
    sections: [
      "Niventra Health provides self-service informational website hosting and rate-card publishing software.",
      "Customers remain solely responsible for the accuracy, legality, and periodic updates of published service rates, doctor details, timings, and registration numbers.",
      "Niventra Health does not claim or guarantee statutory regulatory acceptance, accreditation, or government certification.",
    ],
  },
  refund: {
    title: "Cancellation & Refund Policy (Draft — Legal Review Required)",
    sections: [
      "Subscriptions may be cancelled at period end from the establishment billing dashboard. Cancellation does not remove paid access before the end of the current paid period.",
      "If verification is rejected before publication, contact platform support to review refund eligibility.",
      "Draft grace window after failed renewal is configurable (default 15 days) and subject to founder legal review prior to commercial launch.",
    ],
  },
  disclosure: {
    title: "Rate Disclosure & Translation Policy (Draft — Legal Review Required)",
    sections: [
      "Published prices are stored strictly in integer INR paise with explicit units and optional inclusions/exclusions notes.",
      "Request-to-contact pricing is disabled under the default disclosure policy pending legal review.",
      "Translations in English, Marathi, and Hindi must be provided and attested by the establishment owner or editor; runtime machine translation is not used.",
    ],
  },
  domains: {
    title: "Domain Portability & Custom Domain Policy (Draft — Legal Review Required)",
    sections: [
      "Establishments receive a default subdomain under the configured platform base domain.",
      "Bring-your-own custom domains remain registered in the customer's own registrar account. Ownership is verified via DNS TXT challenge and routing validation.",
      "Released custom domains enter a cooldown window before they may be claimed again.",
    ],
  },
};

export default async function LegalDraftPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const doc = POLICIES[slug];
  if (!doc) notFound();

  const legalName = process.env.PLATFORM_LEGAL_NAME || "Niventra Health (Demo Mode)";
  const supportEmail = process.env.PLATFORM_SUPPORT_EMAIL || "support@niventra.example.test";
  const approved = process.env.LEGAL_REVIEW_APPROVED === "true";

  return (
    <main className="min-h-screen bg-slate-50 py-12 px-4">
      <article className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-8 space-y-6">
        <div className="flex items-center justify-between text-xs">
          <Link href="/" className="font-semibold text-brand-700 hover:underline">
            ← Home
          </Link>
          {!approved && (
            <span className="rounded-full bg-amber-100 px-3 py-1 font-semibold text-amber-900">
              DRAFT — Founder Legal Review Pending
            </span>
          )}
        </div>
        <h1 className="text-2xl font-bold text-navy-900">{doc.title}</h1>
        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          {doc.sections.map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </div>
        <div className="border-t border-slate-200 pt-4 text-xs text-slate-600 space-y-1">
          <p>
            <strong>Operator:</strong> {legalName}
          </p>
          <p>
            <strong>Contact:</strong> {supportEmail}
          </p>
        </div>
      </article>
    </main>
  );
}
