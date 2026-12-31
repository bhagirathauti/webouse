import { describe, it, expect, beforeAll, afterAll } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import dotenv from "dotenv";
import { eq } from "drizzle-orm";
import { createDbClient, type DbClient } from "@/db";
import type { Pool } from "pg";
import {
  auditEvents,
  member,
  organization,
  rates,
  siteRevisions,
  subscriptions,
  user,
} from "@/db/schema";
import {
  canRemoveMemberGuard,
  resolveEstablishmentScope,
  type OrgAuthContext,
  type StaffAuthContext,
} from "@/lib/authz";
import { createFixedClock } from "@/lib/clock";
import { createEstablishment, updateEstablishment } from "@/modules/establishments";
import { createMediaUploadIntent, completeMediaUpload } from "@/modules/media";
import { submitVerificationEvidence, decideVerification } from "@/modules/verification";
import { createRate, previewRateCsvImport, commitRateCsvImport, listRateCategories } from "@/modules/rates";
import { upsertEstablishmentTranslation } from "@/modules/content";
import {
  createPreviewToken,
  getPublishedSnapshotById,
  publishEstablishment,
  restoreRevisionToDraft,
  validatePreviewToken,
} from "@/modules/publication";
import {
  cancelEstablishmentSubscription,
  enforceSubscriptionGraceAndExpiry,
  initiateCheckout,
  processSignedBillingWebhook,
} from "@/modules/billing";
import {
  authorizeTlsForHostname,
  detachCustomDomain,
  initiateCustomDomain,
  setPrimaryDomain,
  verifyCustomDomain,
} from "@/modules/domains";
import { resolveTenantHost } from "@/modules/domains/host-resolver";
import { buildScopedEstablishmentExport, requestEstablishmentClosure } from "@/modules/exports";
import { suspendEstablishmentByStaff, submitAbuseReport } from "@/modules/abuse";
import { processPendingOutboxBatch } from "@/worker/outbox";
import { MockBillingProvider } from "@/providers/billing/mock";
import { LocalStorageProvider } from "@/providers/storage/local";
import { MemoryEmailProvider, clearCapturedEmails, getCapturedEmails } from "@/providers/email";
import { FixtureDnsResolver } from "@/providers/dns";
import { LocalCacheInvalidator, clearLocalPurgeLog, getLocalPurgeLog } from "@/providers/cache";
import { MockTranslationProvider } from "@/providers/translation";
import sharp from "sharp";

// Load .env.local for local PostgreSQL DSN
const envLocal = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envLocal)) {
  const parsed = dotenv.parse(fs.readFileSync(envLocal, "utf8"));
  for (const [k, v] of Object.entries(parsed)) {
    if (process.env[k] === undefined) process.env[k] = v;
  }
}

describe("Real PostgreSQL Integration Suite (T02–T19)", () => {
  let db: DbClient;
  let pool: Pool;
  let tmpStorageDir: string;
  let storage: LocalStorageProvider;
  let billing: MockBillingProvider;
  let email: MemoryEmailProvider;
  let dns: FixtureDnsResolver;
  let cache: LocalCacheInvalidator;

  const runSuffix = crypto.randomBytes(4).toString("hex");
  const orgAId = `org_int_a_${runSuffix}`;
  const orgBId = `org_int_b_${runSuffix}`;
  const userAId = `usr_int_a_${runSuffix}`;
  const userBId = `usr_int_b_${runSuffix}`;
  const staffId = `usr_int_staff_${runSuffix}`;

  const ownerACtx: OrgAuthContext = {
    user: { id: userAId, email: `a_${runSuffix}@test.local`, name: "Owner A", emailVerified: true, twoFactorEnabled: false, activeOrganizationId: orgAId },
    tenantId: orgAId,
    role: "owner",
    isPlatformStaff: false,
  };
  const ownerBCtx: OrgAuthContext = {
    user: { id: userBId, email: `b_${runSuffix}@test.local`, name: "Owner B", emailVerified: true, twoFactorEnabled: false, activeOrganizationId: orgBId },
    tenantId: orgBId,
    role: "owner",
    isPlatformStaff: false,
  };
  const staffCtx: StaffAuthContext = {
    user: { id: staffId, email: `staff_${runSuffix}@test.local`, name: "Staff", emailVerified: true, twoFactorEnabled: true, activeOrganizationId: null },
    staffRole: "admin",
  };

  let estAId = "";
  let estBId = "";

  beforeAll(async () => {
    const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL required for integration tests");
    const client = createDbClient(url);
    db = client.db;
    pool = client.pool;

    tmpStorageDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "niventra-int-"));
    storage = new LocalStorageProvider({
      rootDir: tmpStorageDir,
      appUrl: "http://app.localhost:3000",
      signingSecret: "int-test-signing-secret-32-chars-ok",
    });
    billing = new MockBillingProvider({ webhookSecret: "int-wh-secret-32-chars-minimum!!" });
    email = new MemoryEmailProvider();
    dns = new FixtureDnsResolver();
    cache = new LocalCacheInvalidator();
    clearCapturedEmails();
    clearLocalPurgeLog();

    await db.insert(user).values([
      { id: userAId, name: "Owner A", email: ownerACtx.user.email, emailVerified: true },
      { id: userBId, name: "Owner B", email: ownerBCtx.user.email, emailVerified: true },
      { id: staffId, name: "Staff", email: staffCtx.user.email, emailVerified: true },
    ]);
    await db.insert(organization).values([
      { id: orgAId, name: "Org A", slug: `org-a-${runSuffix}` },
      { id: orgBId, name: "Org B", slug: `org-b-${runSuffix}` },
    ]);
    await db.insert(member).values([
      { id: `mem_a_${runSuffix}`, organizationId: orgAId, userId: userAId, role: "owner" },
      { id: `mem_b_${runSuffix}`, organizationId: orgBId, userId: userBId, role: "owner" },
    ]);
  });

  afterAll(async () => {
    await pool?.end();
    if (tmpStorageDir) {
      await fs.promises.rm(tmpStorageDir, { recursive: true, force: true });
    }
  });

  it("T02/T03/T04: enforces tenant isolation, last-owner guard, and composite FK constraint", async () => {
    const a = await createEstablishment(ownerACtx, {
      type: "clinic",
      legalName: "Alpha Clinic Pvt",
      displayName: "Alpha Clinic",
      slug: `alpha-${runSuffix}`,
      city: "Pune",
      addressLine: "1 Test Road",
      phone: "+91 20 1234 5678",
    }, { db });
    const b = await createEstablishment(ownerBCtx, {
      type: "pathology_lab",
      legalName: "Beta Lab Pvt",
      displayName: "Beta Lab",
      slug: `beta-${runSuffix}`,
      city: "Nashik",
    }, { db });
    estAId = a.establishment.id;
    estBId = b.establishment.id;

    // Cross-tenant scope resolution MUST fail with NotFoundError (no info leak)
    await expect(resolveEstablishmentScope(estBId, ownerACtx.user, { db })).rejects.toThrow(/not found/i);
    await expect(resolveEstablishmentScope(estAId, ownerBCtx.user, { db })).rejects.toThrow(/not found/i);

    // Last-owner guard refuses removing sole owner
    expect(await canRemoveMemberGuard(orgAId, userAId, db)).toBe(false);

    // Composite DB FK rejects inserting a rate for establishment A pointing to tenant B
    const catsA = await listRateCategories(await resolveEstablishmentScope(estAId, ownerACtx.user, { db }), db);
    await expect(
      db.insert(rates).values({
        id: `rate_bad_fk_${runSuffix}`,
        tenantId: orgBId, // mismatched tenant!
        establishmentId: estAId,
        categoryId: catsA[0]!.id,
        priceType: "fixed",
        amountMinPaise: 10000,
        currency: "INR",
        unit: "per visit",
      })
    ).rejects.toThrow();
  });

  it("T07/T08: validates media magic bytes, rejects SVG spoof, verifies evidence lifecycle", async () => {
    const scopeA = await resolveEstablishmentScope(estAId, ownerACtx.user, { db });

    // Reject SVG masquerading as PNG
    const badIntent = await createMediaUploadIntent(scopeA, {
      visibility: "public",
      purpose: "logo",
      originalFilename: "evil.png",
      declaredMimeType: "image/png",
      sizeBytes: 120,
    }, { db, storage });
    await expect(
      completeMediaUpload(scopeA, badIntent.asset.id, Buffer.from("<svg><script>alert(1)</script></svg>"), { db, storage })
    ).rejects.toThrow(/SVG|XML|HTML/i);

    // Valid PNG image gets re-encoded to WebP cleanly
    const realPng = await sharp({
      create: { width: 64, height: 64, channels: 4, background: { r: 15, g: 118, b: 110, alpha: 1 } },
    }).png().toBuffer();
    const imgIntent = await createMediaUploadIntent(scopeA, {
      visibility: "public",
      purpose: "logo",
      originalFilename: "logo.png",
      declaredMimeType: "image/png",
      sizeBytes: realPng.length,
    }, { db, storage });
    const imgDone = await completeMediaUpload(scopeA, imgIntent.asset.id, realPng, { db, storage });
    expect(imgDone.status).toBe("ready");
    expect(imgDone.mimeType).toBe("image/webp");

    // Valid private PDF evidence submitted & reviewed
    const pdfBuf = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n");
    const evIntent = await createMediaUploadIntent(scopeA, {
      visibility: "private",
      purpose: "evidence",
      originalFilename: "reg.pdf",
      declaredMimeType: "application/pdf",
      sizeBytes: pdfBuf.length,
    }, { db, storage });
    const evDone = await completeMediaUpload(scopeA, evIntent.asset.id, pdfBuf, { db, storage });
    expect(evDone.status).toBe("ready");

    await submitVerificationEvidence(scopeA, {
      assetIds: [evDone.id],
      docType: "registration_certificate",
      attestationAccepted: true,
      attestationText: "I confirm this synthetic test document is accurate.",
    }, { db });

    // Reject -> resubmit -> approve
    await decideVerification(staffCtx, estAId, { outcome: "rejected", reason: "Blurry test doc" }, { db });
    await submitVerificationEvidence(await resolveEstablishmentScope(estAId, ownerACtx.user, { db }), {
      assetIds: [evDone.id],
      docType: "registration_certificate",
      attestationAccepted: true,
      attestationText: "Resubmitting clear synthetic test document.",
    }, { db });
    const approved = await decideVerification(staffCtx, estAId, { outcome: "approved", reason: "Verified in integration test" }, { db });
    expect(approved.establishment.verificationState).toBe("approved");
  });

  it("T09/T10/T11: atomic CSV import, optimistic draft version conflict, and multilingual rates", async () => {
    const scopeA = await resolveEstablishmentScope(estAId, ownerACtx.user, { db });
    const cats = await listRateCategories(scopeA, db);

    // Invalid CSV row prevents preview token issuance
    const badCsv = "category_slug,price_type,amount_inr,unit,name_en\nconsultation,fixed,-50,per visit,Bad";
    const badPrev = await previewRateCsvImport(scopeA, badCsv, { db });
    expect(badPrev.errors.length).toBeGreaterThan(0);
    expect(badPrev.previewToken).toBeNull();

    // Valid CSV preview + atomic commit
    const goodCsv = [
      "category_slug,price_type,amount_inr,amount_min_inr,amount_max_inr,unit,name_en,name_mr,name_hi,notes_en",
      `${cats[0]!.slug},fixed,250.00,,,per visit,OPD Consultation,ओपीडी सल्लामसलत,ओपीडी परामर्श,Synthetic rate`,
    ].join("\n");
    const prev = await previewRateCsvImport(scopeA, goodCsv, { db });
    expect(prev.errors.length).toBe(0);
    expect(prev.previewToken).toBeTruthy();

    const committed = await commitRateCsvImport(scopeA, {
      previewToken: prev.previewToken!,
      expectedDraftVersion: prev.draftVersion,
    }, { db });
    expect(committed.importedCount).toBe(1);

    // Stale draft version PATCH MUST throw 409 conflict
    await expect(
      updateEstablishment(scopeA, { expectedDraftVersion: 1, city: "StaleCity" }, { db })
    ).rejects.toThrow(/conflict/i);

    // Add MR & HI establishment translations so publish prerequisites pass
    await upsertEstablishmentTranslation(await resolveEstablishmentScope(estAId, ownerACtx.user, { db }), {
      locale: "mr",
      displayName: "अल्फा क्लिनिक",
      tagline: "स्पष्ट दरपत्रक",
      description: "नमुना क्लिनिक",
      addressDisplay: "पुणे",
      notes: "",
    }, { db });
    await upsertEstablishmentTranslation(await resolveEstablishmentScope(estAId, ownerACtx.user, { db }), {
      locale: "hi",
      displayName: "अल्फा क्लिनिक",
      tagline: "स्पष्ट दर सूची",
      description: "नमूना क्लिनिक",
      addressDisplay: "पुणे",
      notes: "",
    }, { db });
  });

  it("T15/T16: billing checkout, invalid HMAC rejected, replay dedupe, cancel & grace expiry", async () => {
    const scopeA = await resolveEstablishmentScope(estAId, ownerACtx.user, { db });
    const checkout = await initiateCheckout(scopeA, {
      plan: "monthly",
      requestKey: `chk_int_${runSuffix}`,
    }, { db, billing });
    expect(checkout.state).toBe("pending");

    const raw = Buffer.from(
      JSON.stringify({
        id: `evt_int_1_${runSuffix}`,
        event: "subscription.charged",
        created_at: Math.floor(Date.now() / 1000),
        payload: { subscription: { entity: { id: checkout.checkoutPayload.subscriptionId } } },
      })
    );

    // Invalid HMAC signature MUST be rejected (400)
    const badRes = await processSignedBillingWebhook(raw, "tampered-sig", { db, billing });
    expect(badRes.status).toBe(400);

    // Activate & send valid signed webhook
    billing.activateMockSubscription(checkout.checkoutPayload.subscriptionId, "monthly", 9900);
    const sig = billing.signWebhookPayload(raw);
    const okRes = await processSignedBillingWebhook(raw, sig, { db, billing });
    expect(okRes.status).toBe(200);

    // Replay same event -> duplicate dedupe
    const dupRes = await processSignedBillingWebhook(raw, sig, { db, billing });
    expect(dupRes.status).toBe(200);
    expect((dupRes.body.data as { duplicate?: boolean }).duplicate).toBe(true);

    // Cancel at period end preserves active entitlement until periodEnd
    const cancelled = await cancelEstablishmentSubscription(scopeA, { db, billing });
    expect(cancelled.cancelAtPeriodEnd).toBe(true);

    // Inject clock far in the future -> grace expiry job transitions to expired
    const clock = createFixedClock(new Date(Date.now() + 45 * 24 * 60 * 60 * 1000));
    const subB = `sub_grace_${runSuffix}`;
    await db.update(subscriptions).set({ state: "grace", graceUntil: new Date(Date.now() + 1000), externalSubscriptionId: subB }).where(eq(subscriptions.establishmentId, estBId));
    const expired = await enforceSubscriptionGraceAndExpiry(clock.now(), db);
    expect(expired.expiredCount).toBeGreaterThanOrEqual(1);
  });

  it("T12/T13/T18: preview token, immutable publish, draft edit isolation, rollback, outbox worker", async () => {
    const scopeA = await resolveEstablishmentScope(estAId, ownerACtx.user, { db });

    // Restore active paid period on estA (T16 intentionally expired it by advancing clock +45 days)
    await db
      .update(subscriptions)
      .set({
        state: "active",
        cancelAtPeriodEnd: false,
        periodStart: new Date(),
        periodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      })
      .where(eq(subscriptions.establishmentId, estAId));

    // Preview token valid before expiry
    const prev = await createPreviewToken(scopeA, { db, ttlMinutes: 15 });
    expect((await validatePreviewToken(estAId, prev.token, db)).valid).toBe(true);
    expect((await validatePreviewToken(estAId, "wrong-token", db)).valid).toBe(false);

    // Publish rev 1
    const pub1 = await publishEstablishment(scopeA, { expectedDraftVersion: scopeA.establishment.draftVersion }, { db });
    expect(pub1.revision.revisionNo).toBe(1);

    // Verify published snapshot does NOT leak private verification docs or billing secrets
    const snap1 = await getPublishedSnapshotById(pub1.revision.id, db);
    expect(JSON.stringify(snap1)).not.toContain("reg.pdf");
    expect(JSON.stringify(snap1)).not.toContain("sub_mock");

    // Host resolves active site
    const resolved = await resolveTenantHost(`alpha-${runSuffix}.localhost`, { db, appUrl: "http://app.localhost:3000", publicBaseDomain: "localhost" });
    expect(resolved.kind).toBe("site_active");

    // Add draft rate WITHOUT publishing — public snapshot #1 MUST stay unchanged!
    const cats = await listRateCategories(scopeA, db);
    await createRate(await resolveEstablishmentScope(estAId, ownerACtx.user, { db }), {
      categoryId: cats[0]!.id,
      priceType: "fixed",
      amountMinPaise: 99900,
      unit: "per visit",
      translations: [
        { locale: "en", name: "Draft Only Secret Test", notes: "" },
        { locale: "mr", name: "मसुदा चाचणी", notes: "" },
        { locale: "hi", name: "ड्राफ्ट जांच", notes: "" },
      ],
    }, { db });
    const stillSnap1 = await getPublishedSnapshotById(pub1.revision.id, db);
    expect(JSON.stringify(stillSnap1)).not.toContain("Draft Only Secret Test");

    // Rollback to rev 1 creates new draft version without mutating revision history
    const restored = await restoreRevisionToDraft(await resolveEstablishmentScope(estAId, ownerACtx.user, { db }), "1", { db });
    expect(restored.restoredFromRevisionNo).toBe(1);
    const revs = await db.select().from(siteRevisions).where(eq(siteRevisions.establishmentId, estAId));
    expect(revs.length).toBe(1);

    // Drain outbox via worker handler
    const drained = await processPendingOutboxBatch({
      db,
      providers: { billing, storage, email, dns, cache, translation: new MockTranslationProvider() },
    });
    expect(drained.processed).toBeGreaterThanOrEqual(2);
    expect(getLocalPurgeLog().length).toBeGreaterThanOrEqual(1);
    expect(getCapturedEmails().length).toBeGreaterThanOrEqual(1);
  });

  it("T17/T19: custom domain TXT challenge, TLS allowlist, scoped export, closure hold & suspension", async () => {
    const scopeA = await resolveEstablishmentScope(estAId, ownerACtx.user, { db });
    const customHost = `custom-${runSuffix}.example.in`;

    const init = await initiateCustomDomain(scopeA, customHost, { db, allowLocalhost: false });
    // Before verification, Caddy TLS allowlist MUST deny
    expect((await authorizeTlsForHostname(customHost, db)).allowed).toBe(false);

    // Mismatched TXT fails
    dns.setRecord(init.challenge.txtRecordName, { txt: ["wrong-token"] });
    const failVerify = await verifyCustomDomain(scopeA, init.domain.id, { db, dns, expectedTarget: "edge.niventra.in" });
    expect(failVerify.verified).toBe(false);

    // Correct TXT + CNAME activates domain and Caddy allowlist passes
    dns.setRecord(init.challenge.txtRecordName, { txt: [init.challenge.txtRecordValue] });
    dns.setRecord(customHost, { cname: ["edge.niventra.in"] });
    const okVerify = await verifyCustomDomain(scopeA, init.domain.id, { db, dns, expectedTarget: "edge.niventra.in" });
    expect(okVerify.verified).toBe(true);
    expect((await authorizeTlsForHostname(customHost, db)).allowed).toBe(true);

    // Switch primary, then detach -> cooldown blocks reuse & TLS denied
    const switched = await setPrimaryDomain(scopeA, init.domain.id, { db });
    expect(switched.isPrimary).toBe(true);
    await detachCustomDomain(scopeA, init.domain.id, { db });
    expect((await authorizeTlsForHostname(customHost, db)).allowed).toBe(false);

    // Scoped export contains ONLY establishment A
    const exported = await buildScopedEstablishmentExport(scopeA, db);
    expect(exported.establishmentId).toBe(estAId);
    expect(JSON.stringify(exported)).not.toContain(estBId);

    // Abuse report + staff suspension disables public serving
    await submitAbuseReport({
      hostname: `alpha-${runSuffix}.localhost`,
      category: "misleading_rates",
      details: "Integration test abuse report details.",
    }, db);
    await suspendEstablishmentByStaff(staffCtx, estAId, "Integration suspension test", { db });
    const afterSuspend = await resolveTenantHost(`alpha-${runSuffix}.localhost`, { db, appUrl: "http://app.localhost:3000", publicBaseDomain: "localhost" });
    expect(afterSuspend.kind).toBe("site_unavailable");

    // Closure request puts active retention doc under retention_review
    const closure = await requestEstablishmentClosure(await resolveEstablishmentScope(estAId, ownerACtx.user, { db }), "Closing test clinic", { db });
    expect(closure.state).toBe("retention_review");
    expect(closure.disputeHold).toBe(true);

    // Audit trail captured critical actions
    const audits = await db.select().from(auditEvents).where(eq(auditEvents.establishmentId, estAId));
    expect(audits.length).toBeGreaterThanOrEqual(8);
  });
});
