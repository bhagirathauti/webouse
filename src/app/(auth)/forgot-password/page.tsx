"use client";

import { useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth/client";
import { Alert, Button, Card, Input, Label } from "@/components/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await authClient.requestPasswordReset({
        email,
        redirectTo: "/reset-password",
      });
    } finally {
      // Generic response prevents account enumeration
      setSubmitted(true);
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
      <Card className="w-full max-w-md p-8 space-y-6">
        <div className="space-y-1">
          <Link href="/login" className="text-xs font-semibold text-brand-700 hover:underline">
            ← Back to sign in
          </Link>
          <h1 className="text-2xl font-bold text-navy-900 pt-1">Reset password</h1>
        </div>
        {submitted ? (
          <Alert tone="success">
            If an account exists for that email, a password reset link has been sent.
          </Alert>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Sending..." : "Send reset link"}
            </Button>
          </form>
        )}
      </Card>
    </main>
  );
}
