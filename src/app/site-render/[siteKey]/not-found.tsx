export default function SiteNotFound() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs space-y-3">
        <h1 className="text-xl font-bold text-navy-900">Website not found</h1>
        <p className="text-sm text-slate-600">
          No active published website is configured for this address.
        </p>
      </div>
    </main>
  );
}
