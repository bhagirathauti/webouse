"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { Alert, Button, Card, Input, Label } from "@/components/ui";

function ResetForm() {
  const sp = useSearchParams();
  const token = sp.get("token") || "";
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authClient.resetPassword({ newPassword, token });
      if (res.error) {
        setError(res.error.message || "Reset token is invalid or expired.");
      } else {
        setDone(true);
      }
    } catch {
      setError("Failed to reset password.");
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return <Alert tone="error">Missing password reset token.</Alert>;
  }
  if (done) {
    return (
      <div className="space-y-4">
        <Alert tone="success">Your password has been updated.</Alert>
        <Link href="/login" className="inline-block font-semibold text-brand-700 hover:underline text-sm">
          Sign in with your new password →
        </Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && <Alert tone="error">{error}</Alert>}
      <div>
        <Label htmlFor="newPassword">New password (min 10 characters)</Label>
        <Input
          id="newPassword"
          type="password"
          required
          minLength={10}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
      </div>
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? "Updating..." : "Update password"}
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
      <Card className="w-full max-w-md p-8 space-y-6">
        <h1 className="text-2xl font-bold text-navy-900">Choose a new password</h1>
        <Suspense fallback={<p className="text-sm text-slate-500">Loading...</p>}>
          <ResetForm />
        </Suspense>
      </Card>
    </main>
  );
}
