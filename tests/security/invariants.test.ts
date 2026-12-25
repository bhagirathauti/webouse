import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";
import { GET as tlsAuthorizeGet } from "@/app/api/internal/tls-authorize/route";
import { POST as mockCompletePost } from "@/app/api/establishments/[id]/subscriptions/mock-complete/route";

describe("Security boundary tests (T05, T06, T20)", () => {
  it("blocks direct external requests to /site-render/* with 404", () => {
    const req = new NextRequest("http://app.localhost:3000/site-render/saihospital.localhost/en", {
      headers: { host: "app.localhost:3000" },
    });
    const res = middleware(req);
    expect(res.status).toBe(404);
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("blocks reserved platform subdomains with 404", () => {
    const req = new NextRequest("http://admin.localhost:3000/en", {
      headers: { host: "admin.localhost:3000" },
    });
    const res = middleware(req);
    expect(res.status).toBe(404);
  });

  it("blocks central dashboard and auth routes on tenant hostnames", () => {
    for (const p of ["/dashboard", "/platform", "/login", "/api/auth/session", "/api/organisations"]) {
      const req = new NextRequest(`http://saihospital.localhost:3000${p}`, {
        headers: { host: "saihospital.localhost:3000" },
      });
      const res = middleware(req);
      expect(res.status).toBe(404);
    }
  });

  it("rejects unauthorized calls to /api/internal/tls-authorize without valid secret", async () => {
    process.env.INTERNAL_TLS_AUTH_SECRET = "correct-internal-secret-32-chars!!";
    const req = new NextRequest("http://app.localhost:3000/api/internal/tls-authorize?domain=example.in");
    const res = await tlsAuthorizeGet(req);
    expect(res.status).toBe(403);
  });

  it("disables mock-complete billing endpoint strictly in production mode", async () => {
    const prevEnv = process.env.APP_ENV;
    const prevBill = process.env.BILLING_PROVIDER;
    try {
      process.env.APP_ENV = "production";
      process.env.BILLING_PROVIDER = "razorpay";
      const req = new NextRequest("http://app.localhost:3000/api/establishments/est_1/subscriptions/mock-complete", {
        method: "POST",
        body: JSON.stringify({ externalSubscriptionId: "sub_mock_1", plan: "monthly" }),
      });
      const res = await mockCompletePost(req, { params: Promise.resolve({ id: "est_1" }) });
      expect(res.status).toBe(404);
    } finally {
      process.env.APP_ENV = prevEnv;
      process.env.BILLING_PROVIDER = prevBill;
    }
  });
});
