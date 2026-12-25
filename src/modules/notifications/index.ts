import crypto from "node:crypto";
import type { DbClient } from "@/db";
import { outboxEvents } from "@/db/schema";

export async function enqueueEmail(
  db: DbClient,
  params: {
    tenantId?: string | null;
    establishmentId?: string | null;
    to: string;
    subject: string;
    text: string;
    html: string;
    tag: string;
    dedupeKey: string;
  }
) {
  await db
    .insert(outboxEvents)
    .values({
      id: `obx_${crypto.randomUUID()}`,
      tenantId: params.tenantId ?? null,
      establishmentId: params.establishmentId ?? null,
      kind: "email_send",
      payload: {
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
        tag: params.tag,
      },
      dedupeKey: params.dedupeKey,
      state: "pending",
    })
    .onConflictDoNothing();
}
