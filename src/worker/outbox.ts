import { and, asc, eq, lte, sql } from "drizzle-orm";
import { getDb, type DbClient } from "@/db";
import { outboxEvents } from "@/db/schema";
import { getProviders, type ProviderRegistry } from "@/providers";
import { enforceSubscriptionGraceAndExpiry } from "@/modules/billing";
import { runAutoTranslateEstablishment, type AutoTranslateJobPayload } from "@/modules/translation";
import { logger } from "@/lib/logging";

const MAX_ATTEMPTS = 5;

export async function processPendingOutboxBatch(options?: {
  db?: DbClient;
  providers?: ProviderRegistry;
  limit?: number;
  now?: Date;
}): Promise<{ processed: number; failed: number }> {
  const db = options?.db ?? getDb();
  const providers = options?.providers ?? getProviders();
  const limit = options?.limit ?? 25;
  const now = options?.now ?? new Date();

  const items = await db
    .select()
    .from(outboxEvents)
    .where(and(eq(outboxEvents.state, "pending"), lte(outboxEvents.nextAttemptAt, now)))
    .orderBy(asc(outboxEvents.createdAt))
    .limit(limit);

  let processed = 0;
  let failed = 0;

  for (const item of items) {
    // Claim optimistically
    const claimed = await db
      .update(outboxEvents)
      .set({
        state: "processing",
        attempts: sql`${outboxEvents.attempts} + 1`,
      })
      .where(and(eq(outboxEvents.id, item.id), eq(outboxEvents.state, "pending")))
      .returning();

    if (!claimed[0]) continue;

    try {
      if (item.kind === "cache_purge") {
        const p = item.payload as { establishmentId: string; urls?: string[]; tags?: string[] };
        const res = await providers.cache.purgeEstablishment({
          establishmentId: p.establishmentId,
          urls: p.urls ?? [],
          tags: p.tags ?? [],
        });
        if (!res.ok) {
          throw new Error(res.error || "Cache purge returned failure");
        }
      } else if (item.kind === "email_send") {
        const p = item.payload as {
          to: string;
          subject: string;
          text: string;
          html: string;
          tag?: string;
        };
        await providers.email.send({
          to: p.to,
          subject: p.subject,
          text: p.text,
          html: p.html,
          tag: p.tag,
        });
      } else if (item.kind === "billing_reconcile") {
        await enforceSubscriptionGraceAndExpiry(now, db);
      } else if (item.kind === "auto_translate") {
        const p = item.payload as unknown as AutoTranslateJobPayload;
        const res = await runAutoTranslateEstablishment({
          tenantId: p.tenantId,
          establishmentId: p.establishmentId,
          targetLocales: p.targetLocales,
          force: p.force,
          db,
          provider: providers.translation,
        });
        logger.info("Auto-translated establishment content", {
          establishmentId: p.establishmentId,
          ...res,
        });
      }

      await db
        .update(outboxEvents)
        .set({ state: "done", processedAt: new Date(), lastError: null })
        .where(eq(outboxEvents.id, item.id));
      processed += 1;
    } catch (err) {
      const attemptCount = claimed[0].attempts;
      const errMsg = err instanceof Error ? err.message : String(err);
      const isDead = attemptCount >= MAX_ATTEMPTS;
      const backoffSec = Math.min(3600, Math.pow(2, attemptCount) * 15);
      await db
        .update(outboxEvents)
        .set({
          state: isDead ? "dead_letter" : "pending",
          lastError: errMsg.slice(0, 500),
          nextAttemptAt: new Date(Date.now() + backoffSec * 1000),
        })
        .where(eq(outboxEvents.id, item.id));
      logger.warn("Outbox event processing failed", {
        eventId: item.id,
        kind: item.kind,
        attempts: attemptCount,
        deadLetter: isDead,
        error: errMsg,
      });
      failed += 1;
    }
  }

  return { processed, failed };
}
