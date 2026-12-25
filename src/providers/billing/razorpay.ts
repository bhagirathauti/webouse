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
import { verifyHmacSha256Signature } from "@/lib/security";

export interface RazorpayConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  monthlyPlanId: string;
  annualPlanId?: string;
  annualEnabled: boolean;
  monthlyPricePaise: number;
  annualPricePaise: number;
  timeoutMs: number;
  baseUrl?: string;
}

interface RazorpaySubscriptionResponse {
  id: string;
  plan_id: string;
  status: string;
  current_start?: number | null;
  current_end?: number | null;
  ended_at?: number | null;
  charge_at?: number | null;
  updated_at?: number | null;
}

interface RazorpayPlanResponse {
  id: string;
  item?: {
    amount?: number;
    currency?: string;
  };
}

interface RazorpayInvoiceListResponse {
  items?: Array<{
    id: string;
    currency: string;
    amount: number;
    tax_amount?: number;
    status: string;
    issued_at?: number;
    short_url?: string;
  }>;
}

export function mapRazorpayStatus(status: string): NormalizedSubscriptionState {
  switch (status) {
    case "created":
    case "authenticated":
      return "pending";
    case "active":
      return "active";
    case "pending":
      return "past_due";
    case "halted":
      return "grace";
    case "cancelled":
      return "cancelled";
    case "completed":
    case "expired":
      return "expired";
    default:
      return "pending";
  }
}

export class RazorpayBillingProvider implements BillingProvider {
  readonly name = "razorpay" as const;
  private readonly cfg: RazorpayConfig;
  private readonly baseUrl: string;

  constructor(cfg: RazorpayConfig) {
    this.cfg = cfg;
    this.baseUrl = (cfg.baseUrl || "https://api.razorpay.com/v1").replace(/\/+$/, "");
  }

  private getAuthHeader(): string {
    return `Basic ${Buffer.from(`${this.cfg.keyId}:${this.cfg.keySecret}`, "utf8").toString("base64")}`;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        method,
        signal: controller.signal,
        headers: {
          Authorization: this.getAuthHeader(),
          "Content-Type": "application/json",
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Razorpay API ${method} ${path} failed (${res.status}): ${text.slice(0, 200)}`);
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  private planIdFor(plan: BillingPlanCode): string {
    if (plan === "annual") {
      if (!this.cfg.annualEnabled || !this.cfg.annualPlanId) {
        throw new Error("Annual plan is not enabled or configured");
      }
      return this.cfg.annualPlanId;
    }
    return this.cfg.monthlyPlanId;
  }

  private expectedAmountFor(plan: BillingPlanCode): number {
    return plan === "annual" ? this.cfg.annualPricePaise : this.cfg.monthlyPricePaise;
  }

  async verifyConfiguredPlan(plan: BillingPlanCode): Promise<void> {
    const planId = this.planIdFor(plan);
    const expectedAmount = this.expectedAmountFor(plan);
    const remote = await this.request<RazorpayPlanResponse>("GET", `/plans/${encodeURIComponent(planId)}`);
    if (remote.item?.currency !== "INR" || remote.item?.amount !== expectedAmount) {
      throw new Error(
        `Razorpay plan ${planId} mismatch: expected INR ${expectedAmount} paise, got ${remote.item?.currency} ${remote.item?.amount}`
      );
    }
  }

  async createSubscriptionCheckout(input: CheckoutCreateInput): Promise<CheckoutCreateResult> {
    const planId = this.planIdFor(input.plan);
    await this.verifyConfiguredPlan(input.plan);

    const created = await this.request<RazorpaySubscriptionResponse>("POST", "/subscriptions", {
      plan_id: planId,
      total_count: input.plan === "annual" ? 10 : 120,
      customer_notify: 1,
      notes: {
        tenant_id: input.tenantId,
        establishment_id: input.establishmentId,
        request_key: input.requestKey,
      },
    });

    return {
      externalSubscriptionId: created.id,
      state: mapRazorpayStatus(created.status),
      checkoutPayload: {
        provider: "razorpay",
        keyId: this.cfg.keyId,
        subscriptionId: created.id,
        amountPaise: input.amountPaise,
        currency: "INR",
        plan: input.plan,
        description: `Niventra Health ${input.plan} website subscription`,
      },
    };
  }

  async fetchSubscription(externalSubscriptionId: string): Promise<ProviderSubscriptionSnapshot> {
    const sub = await this.request<RazorpaySubscriptionResponse>(
      "GET",
      `/subscriptions/${encodeURIComponent(externalSubscriptionId)}`
    );
    const plan: BillingPlanCode =
      this.cfg.annualPlanId && sub.plan_id === this.cfg.annualPlanId ? "annual" : "monthly";
    return {
      externalSubscriptionId: sub.id,
      plan,
      state: mapRazorpayStatus(sub.status),
      periodStart: sub.current_start ? new Date(sub.current_start * 1000) : null,
      periodEnd: sub.current_end ? new Date(sub.current_end * 1000) : null,
      cancelAtPeriodEnd: Boolean(sub.ended_at && sub.status === "active"),
      providerUpdatedAt: sub.updated_at ? new Date(sub.updated_at * 1000) : new Date(),
    };
  }

  async cancelSubscription(
    externalSubscriptionId: string,
    atPeriodEnd: boolean
  ): Promise<ProviderSubscriptionSnapshot> {
    const sub = await this.request<RazorpaySubscriptionResponse>(
      "POST",
      `/subscriptions/${encodeURIComponent(externalSubscriptionId)}/cancel`,
      { cancel_at_cycle_end: atPeriodEnd ? 1 : 0 }
    );
    const plan: BillingPlanCode =
      this.cfg.annualPlanId && sub.plan_id === this.cfg.annualPlanId ? "annual" : "monthly";
    return {
      externalSubscriptionId: sub.id,
      plan,
      state: mapRazorpayStatus(sub.status),
      periodStart: sub.current_start ? new Date(sub.current_start * 1000) : null,
      periodEnd: sub.current_end ? new Date(sub.current_end * 1000) : null,
      cancelAtPeriodEnd: atPeriodEnd,
      providerUpdatedAt: new Date(),
    };
  }

  verifyAndParseWebhook(rawBody: Buffer, signature: string | null): ParsedWebhookEvent | null {
    if (!verifyHmacSha256Signature(rawBody, signature, this.cfg.webhookSecret)) {
      return null;
    }
    try {
      const parsed = JSON.parse(rawBody.toString("utf8")) as {
        event?: string;
        created_at?: number;
        payload?: {
          subscription?: { entity?: { id?: string } };
          invoice?: {
            entity?: {
              id?: string;
              currency?: string;
              amount?: number;
              tax_amount?: number;
              status?: string;
              issued_at?: number;
              short_url?: string;
            };
          };
        };
      };
      if (!parsed.event) return null;
      const eventId =
        parsed.payload?.invoice?.entity?.id && parsed.event.includes("invoice")
          ? `${parsed.event}:${parsed.payload.invoice.entity.id}`
          : `${parsed.event}:${parsed.payload?.subscription?.entity?.id ?? "unknown"}:${parsed.created_at ?? 0}`;

      const inv = parsed.payload?.invoice?.entity;
      let invoice: ProviderInvoiceItem | undefined;
      if (inv?.id && typeof inv.amount === "number") {
        const taxPaise = inv.tax_amount ?? 0;
        invoice = {
          providerInvoiceId: inv.id,
          currency: "INR",
          netPaise: Math.max(0, inv.amount - taxPaise),
          taxPaise,
          totalPaise: inv.amount,
          state:
            inv.status === "paid"
              ? "paid"
              : inv.status === "cancelled"
                ? "cancelled"
                : inv.status === "issued"
                  ? "issued"
                  : "failed",
          billedAt: inv.issued_at ? new Date(inv.issued_at * 1000) : new Date(),
          receiptRef: inv.id,
        };
      }

      return {
        externalEventId: eventId,
        eventType: parsed.event,
        externalSubscriptionId: parsed.payload?.subscription?.entity?.id ?? null,
        eventOccurredAt: parsed.created_at ? new Date(parsed.created_at * 1000) : new Date(),
        invoice,
      };
    } catch {
      return null;
    }
  }

  async listInvoices(externalSubscriptionId: string): Promise<ProviderInvoiceItem[]> {
    const res = await this.request<RazorpayInvoiceListResponse>(
      "GET",
      `/invoices?subscription_id=${encodeURIComponent(externalSubscriptionId)}`
    );
    return (res.items ?? []).map((inv) => {
      const taxPaise = inv.tax_amount ?? 0;
      return {
        providerInvoiceId: inv.id,
        currency: "INR",
        netPaise: Math.max(0, inv.amount - taxPaise),
        taxPaise,
        totalPaise: inv.amount,
        state:
          inv.status === "paid"
            ? "paid"
            : inv.status === "cancelled"
              ? "cancelled"
              : inv.status === "issued"
                ? "issued"
                : "failed",
        billedAt: inv.issued_at ? new Date(inv.issued_at * 1000) : new Date(),
        receiptRef: inv.id,
      };
    });
  }
}
