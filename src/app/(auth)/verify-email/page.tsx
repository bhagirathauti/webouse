import Link from "next/link";
import { Card } from "@/components/ui";

export default function VerifyEmailPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
      <Card className="w-full max-w-md p-8 space-y-4 text-center">
        <h1 className="text-2xl font-bold text-navy-900">Email verification</h1>
        <p className="text-sm text-slate-600">
          Follow the verification link sent to your email address. In local development, inspect Mailpit (<code>http://localhost:8025</code>) or <code>.local-storage/mail-capture</code>.
        </p>
        <Link href="/login" className="inline-block font-semibold text-brand-700 hover:underline text-sm">
          Go to sign in →
        </Link>
      </Card>
    </main>
  );
}
