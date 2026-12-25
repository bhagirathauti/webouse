import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs space-y-3">
        <h1 className="text-xl font-bold text-navy-900">Page not found</h1>
        <p className="text-sm text-slate-600">
          No active page or published website is configured at this address.
        </p>
        <Link href="/" className="inline-block text-sm font-semibold text-brand-700 hover:underline pt-1">
          Return home
        </Link>
      </div>
    </main>
  );
}
