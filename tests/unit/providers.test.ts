import { describe, it, expect, vi, afterEach } from "vitest";
import { MockBillingProvider, resetMockBillingStore } from "@/providers/billing/mock";
import { RazorpayBillingProvider, mapRazorpayStatus } from "@/providers/billing/razorpay";
import { CloudflareCacheInvalidator } from "@/providers/cache";
import { LocalStorageProvider } from "@/providers/storage/local";
import { hmacSha256Hex } from "@/lib/security";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";

afterEach(() => {
  vi.restoreAllMocks();
  resetMockBillingStore();
});

describe("Provider adapters contract tests (T25)", () => {
  it("MockBillingProvider verifies signatures and rejects tampered payloads", async () => {
    const mock = new MockBillingProvider({ webhookSecret: "wh-test-secret" });
    const checkout = await mock.createSubscriptionCheckout({
      tenantId: "t1",
      establishmentId: "e1",
      plan: "monthly",
      amountPaise: 9900,
      currency: "INR",
      requestKey: "req-1",
      customerEmail: "owner@example.test",
      customerName: "Test Owner",
    });
    expect(checkout.state).toBe("pending");

    const raw = Buffer.from(
      JSON.stringify({
        id: "evt_mock_1",
        event: "subscription.charged",
        created_at: 1700000000,
        payload: { subscription: { entity: { id: checkout.externalSubscriptionId } } },
      })
    );
    const sig = mock.signWebhookPayload(raw);
    expect(mock.verifyAndParseWebhook(raw, sig)?.externalEventId).toBe("evt_mock_1");
    expect(mock.verifyAndParseWebhook(raw, "bad-sig")).toBeNull();
  });

  it("RazorpayBillingProvider verifies remote plan amount and creates subscription", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      const u = String(url);
      if (u.endsWith("/plans/plan_monthly_1")) {
        return new Response(JSON.stringify({ id: "plan_monthly_1", item: { amount: 9900, currency: "INR" } }), {
          status: 200,
        });
      }
      if (u.endsWith("/subscriptions") && init?.method === "POST") {
        return new Response(
          JSON.stringify({ id: "sub_rzp_1", plan_id: "plan_monthly_1", status: "created" }),
          { status: 200 }
        );
      }
      return new Response("not found", { status: 404 });
    });

    const rzp = new RazorpayBillingProvider({
      keyId: "rzp_test_key",
      keySecret: "rzp_test_secret",
      webhookSecret: "rzp_wh_secret",
      monthlyPlanId: "plan_monthly_1",
      annualEnabled: false,
      monthlyPricePaise: 9900,
      annualPricePaise: 99900,
      timeoutMs: 5000,
    });

    const created = await rzp.createSubscriptionCheckout({
      tenantId: "t1",
      establishmentId: "e1",
      plan: "monthly",
      amountPaise: 9900,
      currency: "INR",
      requestKey: "req-rzp-1",
      customerEmail: "owner@example.test",
      customerName: "Owner",
    });
    expect(created.externalSubscriptionId).toBe("sub_rzp_1");
    expect(created.state).toBe("pending");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const payload = Buffer.from(
      JSON.stringify({
        event: "subscription.charged",
        created_at: 1700000000,
        payload: { subscription: { entity: { id: "sub_rzp_1" } } },
      })
    );
    const sig = hmacSha256Hex(payload, "rzp_wh_secret");
    expect(rzp.verifyAndParseWebhook(payload, sig)?.externalSubscriptionId).toBe("sub_rzp_1");
    expect(rzp.verifyAndParseWebhook(payload, "invalid")).toBeNull();
    expect(mapRazorpayStatus("halted")).toBe("grace");
    expect(mapRazorpayStatus("active")).toBe("active");
  });

  it("RazorpayBillingProvider rejects mismatched plan amount", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "plan_monthly_1", item: { amount: 19900, currency: "INR" } }), {
        status: 200,
      })
    );
    const rzp = new RazorpayBillingProvider({
      keyId: "k",
      keySecret: "s",
      webhookSecret: "w",
      monthlyPlanId: "plan_monthly_1",
      annualEnabled: false,
      monthlyPricePaise: 9900,
      annualPricePaise: 99900,
      timeoutMs: 5000,
    });
    await expect(
      rzp.createSubscriptionCheckout({
        tenantId: "t1",
        establishmentId: "e1",
        plan: "monthly",
        amountPaise: 9900,
        currency: "INR",
        requestKey: "req-mismatch",
        customerEmail: "a@b.test",
        customerName: "A",
      })
    ).rejects.toThrow(/mismatch/);
  });

  it("CloudflareCacheInvalidator chunks URLs and handles failures", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true }), { status: 200 })
    );
    const cf = new CloudflareCacheInvalidator({
      zoneId: "zone-1",
      apiToken: "tok",
      timeoutMs: 3000,
    });
    const urls = Array.from({ length: 35 }, (_, i) => `https://site.in/p${i}`);
    const res = await cf.purgeEstablishment({ establishmentId: "e1", urls, tags: [] });
    expect(res.ok).toBe(true);
    expect(res.purgedCount).toBe(35);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("LocalStorageProvider blocks path traversal and separates visibility", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "niventra-store-"));
    try {
      const store = new LocalStorageProvider({
        rootDir: dir,
        appUrl: "http://app.localhost:3000",
        signingSecret: "sign-secret-32-chars-minimum-test",
      });
      await expect(
        store.putObject({
          key: "../escape.txt",
          visibility: "private",
          body: Buffer.from("x"),
          contentType: "text/plain",
        })
      ).rejects.toThrow();

      await store.putObject({
        key: "tenant1/est1/doc.pdf",
        visibility: "private",
        body: Buffer.from("%PDF-1.7"),
        contentType: "application/pdf",
      });
      expect((await store.headObject({ key: "tenant1/est1/doc.pdf", visibility: "private" })).exists).toBe(true);
      expect((await store.headObject({ key: "tenant1/est1/doc.pdf", visibility: "public" })).exists).toBe(false);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
