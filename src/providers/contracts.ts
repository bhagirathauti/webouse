export type BillingPlanCode = "monthly" | "annual";

export type NormalizedSubscriptionState =
  | "none"
  | "pending"
  | "active"
  | "past_due"
  | "grace"
  | "expired"
  | "cancelled";

export interface CheckoutCreateInput {
  tenantId: string;
  establishmentId: string;
  plan: BillingPlanCode;
  amountPaise: number;
  currency: "INR";
  requestKey: string;
  customerEmail: string;
  customerName: string;
}

export interface CheckoutCreateResult {
  externalSubscriptionId: string;
  checkoutPayload: {
    provider: "mock" | "razorpay";
    keyId?: string;
    subscriptionId: string;
    amountPaise: number;
    currency: "INR";
    plan: BillingPlanCode;
    description: string;
  };
  state: NormalizedSubscriptionState;
}

export interface ProviderSubscriptionSnapshot {
  externalSubscriptionId: string;
  plan: BillingPlanCode;
  state: NormalizedSubscriptionState;
  periodStart: Date | null;
  periodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  providerUpdatedAt: Date;
}

export interface ProviderInvoiceItem {
  providerInvoiceId: string;
  currency: "INR";
  netPaise: number;
  taxPaise: number;
  totalPaise: number;
  state: "issued" | "paid" | "failed" | "refunded" | "cancelled";
  billedAt: Date;
  receiptRef?: string;
}

export interface ParsedWebhookEvent {
  externalEventId: string;
  eventType: string;
  externalSubscriptionId: string | null;
  eventOccurredAt: Date;
  invoice?: ProviderInvoiceItem;
}

export interface BillingProvider {
  readonly name: "mock" | "razorpay";
  createSubscriptionCheckout(input: CheckoutCreateInput): Promise<CheckoutCreateResult>;
  fetchSubscription(externalSubscriptionId: string): Promise<ProviderSubscriptionSnapshot>;
  cancelSubscription(externalSubscriptionId: string, atPeriodEnd: boolean): Promise<ProviderSubscriptionSnapshot>;
  verifyAndParseWebhook(rawBody: Buffer, signature: string | null): ParsedWebhookEvent | null;
  listInvoices(externalSubscriptionId: string): Promise<ProviderInvoiceItem[]>;
}

export type StorageVisibility = "public" | "private";

export interface UploadIntentResult {
  key: string;
  uploadUrl?: string;
  expiresAt: Date;
  mode: "local" | "presigned_put";
}

export interface StorageObjectMetadata {
  sizeBytes: number;
  contentType: string;
  exists: boolean;
}

export interface StorageProvider {
  readonly name: "local" | "r2";
  createUploadIntent(params: {
    key: string;
    visibility: StorageVisibility;
    mimeType: string;
    maxBytes: number;
    expiresInSeconds: number;
  }): Promise<UploadIntentResult>;
  putObject(params: {
    key: string;
    visibility: StorageVisibility;
    body: Buffer;
    contentType: string;
  }): Promise<void>;
  getObject(params: { key: string; visibility: StorageVisibility }): Promise<Buffer>;
  headObject(params: { key: string; visibility: StorageVisibility }): Promise<StorageObjectMetadata>;
  deleteObject(params: { key: string; visibility: StorageVisibility }): Promise<void>;
  getSignedDownloadUrl(params: {
    key: string;
    visibility: StorageVisibility;
    expiresInSeconds: number;
    downloadFilename?: string;
  }): Promise<string>;
  getPublicUrl(key: string): string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  tag?: string;
}

export interface EmailProvider {
  readonly name: "local_smtp" | "memory" | "smtp";
  send(message: EmailMessage): Promise<{ messageId: string; accepted: boolean }>;
}

export interface DnsLookupResult {
  txtRecords: string[];
  cnameRecords: string[];
  aRecords: string[];
}

export interface DnsResolver {
  readonly name: "node" | "fixture";
  lookupTxt(hostname: string): Promise<string[]>;
  lookupRouting(hostname: string): Promise<Pick<DnsLookupResult, "cnameRecords" | "aRecords">>;
}

export interface CacheInvalidator {
  readonly name: "local" | "cloudflare" | "none_origin_only";
  purgeEstablishment(params: {
    establishmentId: string;
    urls: string[];
    tags: string[];
  }): Promise<{ ok: boolean; purgedCount: number; error?: string }>;
}

export interface DomainTlsProvider {
  readonly name: "local" | "caddy";
  getExpectedStatus(hostname: string): Promise<{ tlsState: "pending_tls" | "active" | "failed" }>;
}

export interface TranslateBatchParams {
  texts: string[];
  sourceLocale: Locale;
  targetLocale: Locale;
}

export interface TranslateBatchResult {
  translations: string[];
  model: string;
  provider: "mock" | "indictrans2" | "disabled";
}

export interface TranslationProvider {
  readonly name: "mock" | "indictrans2" | "disabled";
  translateBatch(params: TranslateBatchParams): Promise<TranslateBatchResult>;
}

import type { Locale } from "@/lib/i18n/locales";
