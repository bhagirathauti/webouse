import crypto from "node:crypto";
import type {
  BillingPlanCode,
  BillingProvider,
  CheckoutCreateInput,
  CheckoutCreateResult,
  NormalizedSubscriptionState,
  ParsedWebhookEvent,
  ProviderInvoiceItem,
  ProviderSubscriptionSnapshot,
} from "@/providers/contracts";
import { verifyHmacSha256Signature, hmacSha256Hex } from "@/lib/security";

export interface MockBillingStore {
  subscriptions: Map<string, ProviderSubscriptionSnapshot>;
  invoices: Map<string, ProviderInvoiceItem[]>;
}

const defaultStore: MockBillingStore = {
  subscriptions: new Map(),
  invoices: new Map(),
};

export function resetMockBillingStore(): void {
  defaultStore.subscriptions.clear();
  defaultStore.invoices.clear();
}

export class MockBillingProvider implements BillingProvider {
  readonly name = "mock" as const;
  private readonly webhookSecret: string;
  private readonly store: MockBillingStore;
  private readonly now: () => Date;

  constructor(options?: {
    webhookSecret?: string;
    store?: MockBillingStore;
    now?: () => Date;
  }) {
    this.webhookSecret = options?.webhookSecret || "dev-mock-webhook-secret-change-me-32";
    this.store = options?.store ?? defaultStore;
    this.now = options?.now ?? (() => new Date());
  }

  getWebhookSecret(): string {
    return this.webhookSecret;
  }

  signWebhookPayload(rawBody: string | Buffer): string {
    return hmacSha256Hex(rawBody, this.webhookSecret);
  }

  seedSubscription(snapshot: ProviderSubscriptionSnapshot, invoices: ProviderInvoiceItem[] = []): void {
    this.store.subscriptions.set(snapshot.externalSubscriptionId, snapshot);
    this.store.invoices.set(snapshot.externalSubscriptionId, invoices);
  }

  async createSubscriptionCheckout(input: CheckoutCreateInput): Promise<CheckoutCreateResult> {
    const extId = `sub_mock_${crypto.createHash("sha256").update(input.requestKey).digest("hex").slice(0, 16)}`;
    const existing = this.store.subscriptions.get(extId);
    if (!existing) {
      this.store.subscriptions.set(extId, {
        externalSubscriptionId: extId,
        plan: input.plan,
        state: "pending",
        periodStart: null,
        periodEnd: null,
        cancelAtPeriodEnd: false,
        providerUpdatedAt: this.now(),
      });
    }

    return {
      externalSubscriptionId: extId,
      state: existing?.state ?? "pending",
      checkoutPayload: {
        provider: "mock",
        subscriptionId: extId,
        amountPaise: input.amountPaise,
        currency: input.currency,
        plan: input.plan,
        description: `Niventra Health ${input.plan} plan (LOCAL MOCK — no real charge)`,
      },
    };
  }

  activateMockSubscription(
    externalSubscriptionId: string,
    plan: BillingPlanCode,
    amountPaise: number,
    options?: { taxPaise?: number; periodDays?: number; invoiceId?: string }
  ): { snapshot: ProviderSubscriptionSnapshot; invoice: ProviderInvoiceItem } {
    const now = this.now();
    const periodDays = options?.periodDays ?? (plan === "annual" ? 365 : 30);
    const periodEnd = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);
    const snapshot: ProviderSubscriptionSnapshot = {
      externalSubscriptionId,
      plan,
      state: "active",
      periodStart: now,
      periodEnd,
      cancelAtPeriodEnd: false,
      providerUpdatedAt: now,
    };
    this.store.subscriptions.set(externalSubscriptionId, snapshot);

    const taxPaise = options?.taxPaise ?? 0;
    const invoice: ProviderInvoiceItem = {
      providerInvoiceId: options?.invoiceId ?? `inv_mock_${crypto.randomBytes(6).toString("hex")}`,
      currency: "INR",
      netPaise: amountPaise,
      taxPaise,
      totalPaise: amountPaise + taxPaise,
      state: "paid",
      billedAt: now,
      receiptRef: `MOCK-${now.getUTCFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
    };
    const existing = this.store.invoices.get(externalSubscriptionId) ?? [];
    existing.unshift(invoice);
    this.store.invoices.set(externalSubscriptionId, existing);

    return { snapshot, invoice };
  }

  setMockState(externalSubscriptionId: string, state: NormalizedSubscriptionState, updatedAt?: Date): void {
    const existing = this.store.subscriptions.get(externalSubscriptionId);
    if (!existing) return;
    this.store.subscriptions.set(externalSubscriptionId, {
      ...existing,
      state,
      providerUpdatedAt: updatedAt ?? this.now(),
    });
  }

  async fetchSubscription(externalSubscriptionId: string): Promise<ProviderSubscriptionSnapshot> {
    const snap = this.store.subscriptions.get(externalSubscriptionId);
    if (!snap) {
      return {
        externalSubscriptionId,
        plan: "monthly",
        state: "pending",
        periodStart: null,
        periodEnd: null,
        cancelAtPeriodEnd: false,
        providerUpdatedAt: this.now(),
      };
    }
    return { ...snap };
  }

  async cancelSubscription(
    externalSubscriptionId: string,
    atPeriodEnd: boolean
  ): Promise<ProviderSubscriptionSnapshot> {
    const existing = await this.fetchSubscription(externalSubscriptionId);
    const updated: ProviderSubscriptionSnapshot = {
      ...existing,
      cancelAtPeriodEnd: atPeriodEnd,
      state: atPeriodEnd ? existing.state : "cancelled",
      providerUpdatedAt: this.now(),
    };
    this.store.subscriptions.set(externalSubscriptionId, updated);
    return updated;
  }

  verifyAndParseWebhook(rawBody: Buffer, signature: string | null): ParsedWebhookEvent | null {
    if (!verifyHmacSha256Signature(rawBody, signature, this.webhookSecret)) {
      return null;
    }
    try {
      const parsed = JSON.parse(rawBody.toString("utf8")) as {
        id?: string;
        event?: string;
        created_at?: number;
        payload?: {
          subscription?: { entity?: { id?: string; status?: string; plan?: string; current_start?: number; current_end?: number } };
          invoice?: { entity?: ProviderInvoiceItem };
        };
      };
      if (!parsed.id || !parsed.event) return null;
      return {
        externalEventId: parsed.id,
        eventType: parsed.event,
        externalSubscriptionId: parsed.payload?.subscription?.entity?.id ?? null,
        eventOccurredAt: parsed.created_at ? new Date(parsed.created_at * 1000) : this.now(),
        invoice: parsed.payload?.invoice?.entity,
      };
    } catch {
      return null;
    }
  }

  async listInvoices(externalSubscriptionId: string): Promise<ProviderInvoiceItem[]> {
    return [...(this.store.invoices.get(externalSubscriptionId) ?? [])];
  }
}
