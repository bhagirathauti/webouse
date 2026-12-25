import { NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  auditEvents,
  domains,
  establishments,
  outboxEvents,
  subscriptions,
  webhookEvents,
} from "@/db/schema";
import { requireSession, requireStaff } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import { listAbuseReports } from "@/modules/abuse";
import { listVerificationQueue } from "@/modules/verification";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const user = await requireSession(req.headers);
    const staff = await requireStaff(user);
    const db = getDb();

    const [
      verificationQueue,
      allEstablishments,
      abuseReports,
      recentWebhooks,
      recentOutbox,
      recentAudits,
      domainHealth,
      subHealth,
    ] = await Promise.all([
      listVerificationQueue(db),
      db.select().from(establishments).orderBy(desc(establishments.updatedAt)).limit(100),
      listAbuseReports(db),
      db.select().from(webhookEvents).orderBy(desc(webhookEvents.receivedAt)).limit(30),
      db.select().from(outboxEvents).orderBy(desc(outboxEvents.createdAt)).limit(30),
      db.select().from(auditEvents).orderBy(desc(auditEvents.createdAt)).limit(50),
      db.select().from(domains).orderBy(desc(domains.createdAt)).limit(100),
      db.select().from(subscriptions).where(eq(subscriptions.state, "grace")).limit(50),
    ]);

    return ok({
      staffRole: staff.staffRole,
      verificationQueue,
      establishments: allEstablishments,
      abuseReports,
      recentWebhooks,
      recentOutbox,
      recentAudits,
      domains: domainHealth,
      graceSubscriptions: subHealth,
    });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
