"use client";

import { useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth/client";
import { Alert, Button, Card, Input, Label } from "@/components/ui";

export default function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authClient.signUp.email({
        name,
        email,
        password,
        callbackURL: "/dashboard",
      });
      if (res.error) {
        setError(res.error.message || "Could not create account.");
      } else {
        setDone(true);
      }
    } catch {
      setError("Network error while creating account.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10">
      <Card className="w-full max-w-md p-8 space-y-6">
        <div className="space-y-1">
          <Link href="/" className="text-xs font-semibold text-brand-700 hover:underline">
            ← Niventra Health
          </Link>
          <h1 className="text-2xl font-bold text-navy-900 pt-1">Create account</h1>
          <p className="text-sm text-slate-600">
            Start onboarding your clinic, hospital, dental clinic, or diagnostic lab.
          </p>
        </div>

        {done ? (
          <Alert tone="success">
            Account created! Check your email inbox (or local Mailpit / captured mail folder in dev mode) to verify your email address before signing in.
          </Alert>
        ) : (
          <>
            {error && <Alert tone="error">{error}</Alert>}
            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <Label htmlFor="name">Full name</Label>
                <Input
                  id="name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="password">Password (min 10 characters)</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Creating account..." : "Create account"}
              </Button>
            </form>
          </>
        )}

        <p className="text-center text-sm text-slate-600">
          Already registered?{" "}
          <Link href="/login" className="font-semibold text-brand-700 hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </main>
  );
}
