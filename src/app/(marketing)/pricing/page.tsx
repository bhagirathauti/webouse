import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

export default function PricingPage() {
  const monthly = (Number(process.env.BILLING_MONTHLY_PRICE_PAISE || 9900) / 100).toFixed(0);
  const annual = (Number(process.env.BILLING_ANNUAL_PRICE_PAISE || 99900) / 100).toFixed(0);
  const annualEnabled = process.env.BILLING_ANNUAL_ENABLED === "true";

  return (
    <main className="min-h-screen bg-slate-50 py-14 px-4">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="flex items-center justify-between">
          <Link href="/" className="font-bold text-brand-700 hover:underline">
            ← Back to Niventra Health
          </Link>
          <Link href="/login" className="text-sm font-medium text-navy-900 hover:underline">
            Sign in
          </Link>
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-navy-900">Simple, transparent pricing</h1>
          <p className="text-slate-600">
            Per published establishment. Customer-owned domain registration/renewal is separate. No patient payment processing.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="rounded-xl border-2 border-brand-700 bg-white p-6 space-y-4">
            <h2 className="text-lg font-semibold text-navy-900">Monthly Plan</h2>
            <p className="text-3xl font-bold text-navy-900">
              ₹{monthly} <span className="text-sm font-normal text-slate-600">/ month + applicable taxes</span>
            </p>
            <ul className="space-y-2 text-sm text-slate-700">
              {[
                "Dedicated wildcard subdomain + bring-your-own domain mapping",
                "English, Marathi & Hindi published website",
                "Searchable rate card with CSV preview & atomic import",
                "Draft preview, immutable revisions & rollback",
                "10 MiB public media + 20 MiB private verification evidence",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-brand-700 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Link
              href="/signup"
              className="block w-full rounded-lg bg-brand-700 py-2.5 text-center text-sm font-semibold text-white hover:bg-brand-800"
            >
              Get started
            </Link>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 opacity-95">
            <h2 className="text-lg font-semibold text-navy-900">Annual Plan (Optional)</h2>
            <p className="text-3xl font-bold text-navy-900">
              ₹{annual} <span className="text-sm font-normal text-slate-600">/ year + applicable taxes</span>
            </p>
            <p className="text-sm text-slate-600">
              {annualEnabled
                ? "Available at checkout for establishments preferring annual billing."
                : "Currently disabled pending founder pricing approval. Enable via BILLING_ANNUAL_ENABLED=true when ready."}
            </p>
            <p className="text-xs text-slate-500 border-t border-slate-100 pt-4">
              Taxes (such as GST) are collected only once applicable registration is configured. Review our draft{" "}
              <Link href="/legal/refund" className="underline">
                refund and cancellation policy
              </Link>{" "}
              for details if verification is rejected.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
