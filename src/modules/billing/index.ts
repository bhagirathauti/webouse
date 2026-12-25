import crypto from "node:crypto";
import { and, desc, eq, lt } from "drizzle-orm";
import { getDb, type DbClient } from "@/db";
import {
  checkoutAttempts,
  invoices,
  subscriptions,
  webhookEvents,
} from "@/db/schema";
import { BusinessRuleError, ConflictError } from "@/lib/errors";
import { sha256Hex } from "@/lib/security";
import type { EstablishmentScope } from "@/lib/authz";
import { getProviders } from "@/providers";
import type { BillingPlanCode, BillingProvider, ProviderSubscriptionSnapshot } from "@/providers/contracts";
import { recordAudit } from "@/modules/audit";

export function getPlanConfig(plan: BillingPlanCode): { amountPaise: number; enabled: boolean } {
  if (plan === "annual") {
    return {
      amountPaise: Number(process.env.BILLING_ANNUAL_PRICE_PAISE || 99900),
      enabled: process.env.BILLING_ANNUAL_ENABLED === "true",
    };
  }
  return {
    amountPaise: Number(process.env.BILLING_MONTHLY_PRICE_PAISE || 9900),
    enabled: true,
  };
}

export async function initiateCheckout(
  scope: EstablishmentScope,
  input: { plan: BillingPlanCode; requestKey: string },
  options?: { db?: DbClient; billing?: BillingProvider; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const billing = options?.billing ?? getProviders().billing;
  const planCfg = getPlanConfig(input.plan);

  if (!planCfg.enabled) {
    throw new BusinessRuleError("PLAN_DISABLED", `The '${input.plan}' plan is not currently enabled.`);
  }

  // Idempotent lookup by requestKey
  const existingAttempt = await db
    .select()
    .from(checkoutAttempts)
    .where(eq(checkoutAttempts.requestKey, input.requestKey))
    .limit(1);

  if (existingAttempt[0]) {
    if (existingAttempt[0].establishmentId !== scope.establishmentId) {
      throw new ConflictError("Idempotency key already used for another resource");
    }
    if (existingAttempt[0].providerRef) {
      const snap = await billing.fetchSubscription(existingAttempt[0].providerRef);
      return {
        attempt: existingAttempt[0],
        checkoutPayload: {
          provider: billing.name,
          subscriptionId: existingAttempt[0].providerRef,
          amountPaise: existingAttempt[0].amountPaise,
          currency: "INR" as const,
          plan: existingAttempt[0].plan as BillingPlanCode,
          description: `Niventra Health ${existingAttempt[0].plan} plan`,
        },
        state: snap.state,
      };
    }
  }

  const attemptId = `chk_${crypto.randomUUID()}`;
  const [attempt] = await db
    .insert(checkoutAttempts)
    .values({
      id: attemptId,
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      requestKey: input.requestKey,
      plan: input.plan,
      amountPaise: planCfg.amountPaise,
      state: "created",
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    })
    .returning();

  const created = await billing.createSubscriptionCheckout({
    tenantId: scope.tenantId,
    establishmentId: scope.establishmentId,
    plan: input.plan,
    amountPaise: planCfg.amountPaise,
    currency: "INR",
    requestKey: input.requestKey,
    customerEmail: scope.user.email,
    customerName: scope.user.name,
  });

  await db.transaction(async (tx) => {
    await tx
      .update(checkoutAttempts)
      .set({ providerRef: created.externalSubscriptionId, state: "pending" })
      .where(eq(checkoutAttempts.id, attemptId));

    const existingSub = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.establishmentId, scope.establishmentId))
      .limit(1);

    if (existingSub[0]) {
      await tx
        .update(subscriptions)
        .set({
          provider: billing.name,
          externalSubscriptionId: created.externalSubscriptionId,
          plan: input.plan,
          state: existingSub[0].state === "active" ? "active" : created.state,
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.id, existingSub[0].id));
    } else {
      await tx.insert(subscriptions).values({
        id: `sub_${crypto.randomUUID()}`,
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        provider: billing.name,
        externalSubscriptionId: created.externalSubscriptionId,
        plan: input.plan,
        state: created.state,
      });
    }

    await recordAudit(tx as unknown as DbClient, {
      tenantId: scope.tenantId,
      establishmentId: scope.establishmentId,
      actorId: scope.user.id,
      actorType: "user",
      action: "billing.checkout_initiated",
      targetType: "subscription",
      targetId: created.externalSubscriptionId,
      after: { plan: input.plan, amountPaise: planCfg.amountPaise, provider: billing.name },
      requestId: options?.requestId,
    });
  });

  return {
    attempt: { ...attempt!, providerRef: created.externalSubscriptionId, state: "pending" },
    checkoutPayload: created.checkoutPayload,
    state: created.state,
  };
}

/**
 * Apply authoritative provider snapshot strictly ignoring stale/out-of-order updates.
 */
export async function reconcileSubscriptionState(
  externalSubscriptionId: string,
  options?: { db?: DbClient; billing?: BillingProvider; now?: Date; graceDays?: number }
) {
  const db = options?.db ?? getDb();
  const billing = options?.billing ?? getProviders().billing;
  const now = options?.now ?? new Date();
  const graceDays = options?.graceDays ?? Number(process.env.BILLING_GRACE_DAYS || 15);

  const subRows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.externalSubscriptionId, externalSubscriptionId))
    .limit(1);
  const sub = subRows[0];
  if (!sub) return null;

  const snap: ProviderSubscriptionSnapshot = await billing.fetchSubscription(externalSubscriptionId);

  // Guard against out-of-order / late stale events overriding newer state
  if (
    sub.providerUpdatedAt &&
    snap.providerUpdatedAt.getTime() < sub.providerUpdatedAt.getTime()
  ) {
    return { skipped: true, reason: "stale_snapshot", subscription: sub };
  }

  let graceUntil = sub.graceUntil;
  if (snap.state === "past_due" || snap.state === "grace") {
    if (!graceUntil) {
      graceUntil = new Date(now.getTime() + graceDays * 24 * 60 * 60 * 1000);
    }
  } else if (snap.state === "active") {
    graceUntil = null;
  }

  const [updated] = await db
    .update(subscriptions)
    .set({
      plan: snap.plan,
      state: snap.state,
      periodStart: snap.periodStart,
      periodEnd: snap.periodEnd,
      cancelAtPeriodEnd: snap.cancelAtPeriodEnd,
      graceUntil,
      providerUpdatedAt: snap.providerUpdatedAt,
      updatedAt: now,
    })
    .where(eq(subscriptions.id, sub.id))
    .returning();

  // Upsert invoices from provider
  const providerInvoices = await billing.listInvoices(externalSubscriptionId);
  for (const inv of providerInvoices) {
    await db
      .insert(invoices)
      .values({
        id: `inv_${crypto.randomUUID()}`,
        tenantId: sub.tenantId,
        establishmentId: sub.establishmentId,
        providerInvoiceId: inv.providerInvoiceId,
        currency: inv.currency,
        netPaise: inv.netPaise,
        taxPaise: inv.taxPaise,
        totalPaise: inv.totalPaise,
        state: inv.state,
        billedAt: inv.billedAt,
        receiptRef: inv.receiptRef ?? null,
      })
      .onConflictDoNothing({ target: invoices.providerInvoiceId });
  }

  return { skipped: false, subscription: updated! };
}

export async function processSignedBillingWebhook(
  rawBody: Buffer,
  signature: string | null,
  options?: { db?: DbClient; billing?: BillingProvider; now?: Date }
): Promise<{ status: number; body: Record<string, unknown> }> {
  const db = options?.db ?? getDb();
  const billing = options?.billing ?? getProviders().billing;

  const parsed = billing.verifyAndParseWebhook(rawBody, signature);
  if (!parsed) {
    return {
      status: 400,
      body: { error: { code: "INVALID_SIGNATURE", message: "Webhook signature verification failed" } },
    };
  }

  const payloadHash = sha256Hex(rawBody);

  // Durable idempotent dedupe
  const inserted = await db
    .insert(webhookEvents)
    .values({
      id: `whe_${crypto.randomUUID()}`,
      provider: billing.name,
      externalEventId: parsed.externalEventId,
      eventType: parsed.eventType,
      payloadHash,
      state: "received",
      attempts: 1,
    })
    .onConflictDoNothing()
    .returning();

  if (!inserted[0]) {
    return { status: 200, body: { data: { duplicate: true, eventId: parsed.externalEventId } } };
  }

  const eventRowId = inserted[0].id;
  try {
    if (parsed.externalSubscriptionId) {
      await reconcileSubscriptionState(parsed.externalSubscriptionId, {
        db,
        billing,
        now: options?.now,
      });
    }

    await db
      .update(webhookEvents)
      .set({ state: "processed", processedAt: new Date() })
      .where(eq(webhookEvents.id, eventRowId));

    return { status: 200, body: { data: { processed: true, eventId: parsed.externalEventId } } };
  } catch (err) {
    await db
      .update(webhookEvents)
      .set({
        state: "failed",
        lastError: err instanceof Error ? err.message : "Reconciliation error",
      })
      .where(eq(webhookEvents.id, eventRowId));
    return { status: 500, body: { error: { code: "WEBHOOK_PROCESSING_FAILED", message: "Retry later" } } };
  }
}

export async function cancelEstablishmentSubscription(
  scope: EstablishmentScope,
  options?: { db?: DbClient; billing?: BillingProvider; requestId?: string }
) {
  const db = options?.db ?? getDb();
  const billing = options?.billing ?? getProviders().billing;
  const rows = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.tenantId, scope.tenantId),
        eq(subscriptions.establishmentId, scope.establishmentId)
      )
    )
    .limit(1);
  const sub = rows[0];
  if (!sub || !sub.externalSubscriptionId) {
    throw new BusinessRuleError("NO_ACTIVE_SUBSCRIPTION", "No active subscription found to cancel");
  }

  const snap = await billing.cancelSubscription(sub.externalSubscriptionId, true);
  const [updated] = await db
    .update(subscriptions)
    .set({
      cancelAtPeriodEnd: true,
      state: snap.state,
      providerUpdatedAt: snap.providerUpdatedAt,
      updatedAt: new Date(),
    })
    .where(eq(subscriptions.id, sub.id))
    .returning();

  await recordAudit(db, {
    tenantId: scope.tenantId,
    establishmentId: scope.establishmentId,
    actorId: scope.user.id,
    actorType: "user",
    action: "billing.cancel_at_period_end",
    targetType: "subscription",
    targetId: sub.id,
    after: { cancelAtPeriodEnd: true, periodEnd: snap.periodEnd },
    requestId: options?.requestId,
  });

  return updated!;
}

/**
 * Scheduled job: transition expired grace periods to 'expired' and cancelled paid periods past periodEnd.
 */
export async function enforceSubscriptionGraceAndExpiry(
  now: Date = new Date(),
  db: DbClient = getDb()
): Promise<{ expiredCount: number }> {
  const graceExpired = await db
    .update(subscriptions)
    .set({ state: "expired", updatedAt: now })
    .where(and(eq(subscriptions.state, "grace"), lt(subscriptions.graceUntil, now)))
    .returning({ id: subscriptions.id });

  const cancelExpired = await db
    .update(subscriptions)
    .set({ state: "expired", updatedAt: now })
    .where(and(eq(subscriptions.cancelAtPeriodEnd, true), lt(subscriptions.periodEnd, now)))
    .returning({ id: subscriptions.id });

  return { expiredCount: graceExpired.length + cancelExpired.length };
}

export async function getSubscriptionAndInvoices(scope: EstablishmentScope, db: DbClient = getDb()) {
  const [subRows, invRows] = await Promise.all([
    db
      .select()
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.tenantId, scope.tenantId),
          eq(subscriptions.establishmentId, scope.establishmentId)
        )
      )
      .limit(1),
    db
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.tenantId, scope.tenantId),
          eq(invoices.establishmentId, scope.establishmentId)
        )
      )
      .orderBy(desc(invoices.billedAt)),
  ]);

  return {
    subscription: subRows[0] ?? null,
    invoices: invRows,
  };
}
