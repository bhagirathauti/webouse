import { desc } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { auditEvents, establishments, outboxEvents, webhookEvents } from "@/db/schema";
import { getOptionalSession, requireStaff } from "@/lib/authz";
import { listVerificationQueue } from "@/modules/verification";
import { listAbuseReports } from "@/modules/abuse";
import { PlatformConsoleClient } from "@/components/dashboard/PlatformConsoleClient";

export const dynamic = "force-dynamic";

export default async function PlatformAdminPage() {
  const session = await getOptionalSession();
  if (!session) redirect("/login");

  let staff;
  try {
    staff = await requireStaff(session);
  } catch {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
          <h1 className="text-xl font-bold text-navy-900">Access denied</h1>
          <p className="text-sm text-slate-600">
            Active platform staff privileges (and MFA in production) are required to view this console.
          </p>
        </div>
      </main>
    );
  }

  const db = getDb();
  const [queue, allEsts, abuseReports, webhooks, outbox, audits] = await Promise.all([
    listVerificationQueue(db),
    db.select().from(establishments).orderBy(desc(establishments.updatedAt)).limit(50),
    listAbuseReports(db),
    db.select().from(webhookEvents).orderBy(desc(webhookEvents.receivedAt)).limit(15),
    db.select().from(outboxEvents).orderBy(desc(outboxEvents.createdAt)).limit(15),
    db.select().from(auditEvents).orderBy(desc(auditEvents.createdAt)).limit(20),
  ]);

  return (
    <PlatformConsoleClient
      staffRole={staff.staffRole}
      queue={queue.map((e) => ({
        id: e.id,
        displayName: e.displayName,
        slug: e.slug,
        city: e.city,
        verificationState: e.verificationState,
      }))}
      establishments={allEsts.map((e) => ({
        id: e.id,
        displayName: e.displayName,
        slug: e.slug,
        siteState: e.siteState,
        verificationState: e.verificationState,
      }))}
      abuseReports={abuseReports.map((r) => ({
        id: r.id,
        hostname: r.hostname,
        category: r.category,
        details: r.details,
        status: r.status,
      }))}
      webhooks={webhooks.map((w) => ({
        id: w.id,
        eventType: w.eventType,
        state: w.state,
        externalEventId: w.externalEventId,
      }))}
      outbox={outbox.map((o) => ({
        id: o.id,
        kind: o.kind,
        state: o.state,
        attempts: o.attempts,
        lastError: o.lastError,
      }))}
      audits={audits.map((a) => ({
        id: a.id,
        action: a.action,
        actorType: a.actorType,
        targetType: a.targetType,
        createdAt: a.createdAt.toISOString(),
      }))}
    />
  );
}
