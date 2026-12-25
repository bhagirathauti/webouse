import Link from "next/link";
import { redirect } from "next/navigation";
import { getOptionalSession, getStaffProfile } from "@/lib/authz";
import { SignOutButton } from "@/components/dashboard/SignOutButton";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getOptionalSession();
  if (!session) redirect("/login");
  const staff = await getStaffProfile(session.id);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <a href="#dashboard-main" className="skip-link">
        Skip to content
      </a>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="flex items-center gap-2 font-bold text-navy-900">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-brand-700 text-white text-xs">
                N
              </span>
              Niventra Health
            </Link>
            <nav className="flex items-center gap-3 text-sm font-medium text-slate-700">
              <Link href="/dashboard" className="hover:text-navy-900">
                Establishments
              </Link>
              {staff && (
                <Link href="/platform" className="text-brand-700 hover:underline">
                  Platform Admin ({staff.role})
                </Link>
              )}
            </nav>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="hidden sm:inline">{session.email}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main id="dashboard-main" className="flex-1 mx-auto w-full max-w-7xl px-4 py-6">
        {children}
      </main>
    </div>
  );
}
