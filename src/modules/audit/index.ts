import crypto from "node:crypto";
import type { DbClient } from "@/db";
import { auditEvents } from "@/db/schema";
import { redactForLog } from "@/lib/logging";

export type ActorType = "user" | "staff" | "system" | "webhook";

export interface AuditInput {
  tenantId?: string | null;
  establishmentId?: string | null;
  actorId: string;
  actorType: ActorType;
  action: string;
  targetType: string;
  targetId: string;
  before?: unknown;
  after?: unknown;
  requestId?: string | null;
}

export async function recordAudit(db: DbClient, input: AuditInput): Promise<void> {
  await db.insert(auditEvents).values({
    id: `aud_${crypto.randomUUID()}`,
    tenantId: input.tenantId ?? null,
    establishmentId: input.establishmentId ?? null,
    actorId: input.actorId,
    actorType: input.actorType,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    beforeJson: input.before !== undefined ? (redactForLog(input.before) as Record<string, unknown>) : null,
    afterJson: input.after !== undefined ? (redactForLog(input.after) as Record<string, unknown>) : null,
    requestId: input.requestId ?? null,
  });
}
