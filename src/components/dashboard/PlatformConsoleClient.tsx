"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Badge, Button, Card, Input } from "@/components/ui";

export function PlatformConsoleClient({
  staffRole,
  queue,
  establishments,
  abuseReports,
  webhooks,
  outbox,
  audits,
}: {
  staffRole: string;
  queue: Array<{ id: string; displayName: string; slug: string; city: string; verificationState: string }>;
  establishments: Array<{ id: string; displayName: string; slug: string; siteState: string; verificationState: string }>;
  abuseReports: Array<{ id: string; hostname: string; category: string; details: string; status: string }>;
  webhooks: Array<{ id: string; eventType: string; state: string; externalEventId: string }>;
  outbox: Array<{ id: string; kind: string; state: string; attempts: number; lastError: string | null }>;
  audits: Array<{ id: string; action: string; actorType: string; targetType: string; createdAt: string }>;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("Reviewed and verified per platform checklist.");
  const [msg, setMsg] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function postAction(url: string, body: unknown) {
    setMsg(null);
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg({ tone: "error", text: json?.error?.message || "Action failed" });
    } else {
      setMsg({ tone: "success", text: "Action recorded and audited." });
      router.refresh();
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-navy-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="font-bold">Niventra Platform Admin</span>
            <Badge tone="brand">{staffRole}</Badge>
          </div>
          <Link href="/dashboard" className="text-xs text-slate-200 hover:underline">
            ← Dashboard
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 space-y-6">
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

        <Card className="space-y-3">
          <h2 className="font-semibold text-navy-900">Verification Review Queue ({queue.length})</h2>
          <div className="max-w-md">
            <Input
              aria-label="Review or suspension reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for decision..."
            />
          </div>
          {queue.length === 0 ? (
            <p className="text-sm text-slate-600">No pending verification submissions.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {queue.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-medium text-navy-900">{e.displayName}</p>
                    <p className="text-xs text-slate-500">{e.slug} • {e.city}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() =>
                        postAction(`/api/platform/verification/${e.id}/decision`, {
                          outcome: "approved",
                          reason,
                        })
                      }
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() =>
                        postAction(`/api/platform/verification/${e.id}/decision`, {
                          outcome: "rejected",
                          reason,
                        })
                      }
                    >
                      Reject
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="font-semibold text-navy-900">Establishments ({establishments.length})</h2>
            <ul className="divide-y divide-slate-100 text-sm">
              {establishments.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-medium">{e.displayName}</p>
                    <p className="text-xs text-slate-500">
                      site: {e.siteState} • verif: {e.verificationState}
                    </p>
                  </div>
                  {staffRole === "admin" && (
                    <div className="flex gap-2">
                      {e.siteState !== "suspended" ? (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            postAction(`/api/platform/establishments/${e.id}/suspend`, { reason })
                          }
                        >
                          Suspend
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            postAction(`/api/platform/establishments/${e.id}/reinstate`, { reason })
                          }
                        >
                          Reinstate
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="space-y-3">
            <h2 className="font-semibold text-navy-900">Abuse Reports ({abuseReports.length})</h2>
            {abuseReports.length === 0 ? (
              <p className="text-sm text-slate-600">No abuse reports.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs space-y-2">
                {abuseReports.map((r) => (
                  <li key={r.id} className="pt-2">
                    <p className="font-semibold">{r.hostname} ({r.category}) — {r.status}</p>
                    <p className="text-slate-600">{r.details}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="space-y-2">
            <h2 className="font-semibold text-navy-900 text-sm">Recent Webhooks</h2>
            {webhooks.map((w) => (
              <p key={w.id} className="text-xs text-slate-600 truncate">
                [{w.state}] {w.eventType} ({w.externalEventId})
              </p>
            ))}
          </Card>
          <Card className="space-y-2">
            <h2 className="font-semibold text-navy-900 text-sm">Outbox / Worker Jobs</h2>
            {outbox.map((o) => (
              <p key={o.id} className="text-xs text-slate-600 truncate">
                [{o.state}] {o.kind} (attempts: {o.attempts})
              </p>
            ))}
          </Card>
          <Card className="space-y-2">
            <h2 className="font-semibold text-navy-900 text-sm">Recent Audit Events</h2>
            {audits.slice(0, 12).map((a) => (
              <p key={a.id} className="text-xs text-slate-600 truncate">
                {a.actorType}: {a.action} ({a.targetType})
              </p>
            ))}
          </Card>
        </div>
      </main>
    </div>
  );
}
