"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Badge, Button, Card, Input, Label, Select, Textarea } from "@/components/ui";
import { TemplatePicker } from "@/components/dashboard/TemplatePicker";
import { getTemplate, type TemplateId } from "@/lib/templates";
import { formatPaiseToInr, parseInrToPaise } from "@/lib/validation";
import { LOCALES, LOCALE_META, type Locale } from "@/lib/i18n/locales";

type TabId =
  | "overview"
  | "design"
  | "profile"
  | "rates"
  | "doctors"
  | "verification"
  | "domains"
  | "billing"
  | "export";

interface WorkspaceProps {
  establishment: {
    id: string;
    tenantId: string;
    type: string;
    legalName: string;
    displayName: string;
    slug: string;
    addressLine: string;
    city: string;
    state: string;
    pincode: string;
    mapUrl: string;
    phone: string;
    whatsappNumber: string;
    email: string;
    contactVisibility: boolean;
    publicRegistrationNumber: string;
    authority: string;
    verificationState: string;
    siteState: string;
    draftVersion: number;
    publishedRevisionId: string | null;
  };
  siteSettings: {
    templateId: TemplateId;
    brandColor: string;
    secondaryColor: string;
    accentColor: string;
    enabledLocales?: Locale[];
  };
  role: "owner" | "editor";
  isDevMockBilling: boolean;
  baseDomain: string;
  checklist: {
    canPublish: boolean;
    blockers: Array<{ code: string; message: string }>;
    warnings: Array<{ code: string; message: string }>;
  };
  categories: Array<{
    id: string;
    slug: string;
    translations: Array<{ locale: string; name: string }>;
  }>;
  rates: Array<{
    id: string;
    categoryId: string;
    priceType: string;
    amountMinPaise: number | null;
    amountMaxPaise: number | null;
    unit: string;
    active: boolean;
    translations: Array<{ locale: string; name: string; notes: string }>;
  }>;
  doctors: Array<{
    id: string;
    name: string;
    qualification: string;
    speciality: string;
    registrationNumber: string;
    active: boolean;
  }>;
  revisions: Array<{
    id: string;
    revisionNo: number;
    hash: string;
    publishedAt: string;
  }>;
  domains: Array<{
    id: string;
    normalizedHostname: string;
    kind: string;
    verificationState: string;
    tlsState: string;
    isPrimary: boolean;
    lastError: string | null;
  }>;
  subscription: {
    id: string;
    plan: string;
    state: string;
    provider: string;
    externalSubscriptionId: string | null;
    cancelAtPeriodEnd: boolean;
    periodEnd: string | null;
    graceUntil: string | null;
  } | null;
  invoices: Array<{
    id: string;
    providerInvoiceId: string;
    totalPaise: number;
    state: string;
    billedAt: string;
    receiptRef: string | null;
  }>;
}

export function EstablishmentWorkspace(props: WorkspaceProps) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("overview");
  const [msg, setMsg] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewLink, setPreviewLink] = useState<string | null>(null);

  // Profile form state
  const [profile, setProfile] = useState({
    displayName: props.establishment.displayName,
    legalName: props.establishment.legalName,
    addressLine: props.establishment.addressLine,
    city: props.establishment.city,
    pincode: props.establishment.pincode,
    phone: props.establishment.phone,
    whatsappNumber: props.establishment.whatsappNumber,
    email: props.establishment.email,
    mapUrl: props.establishment.mapUrl,
    publicRegistrationNumber: props.establishment.publicRegistrationNumber,
    authority: props.establishment.authority,
  });

  // Template & 3-color theme state
  const [theme, setTheme] = useState({
    templateId: props.siteSettings.templateId,
    brandColor: props.siteSettings.brandColor,
    secondaryColor: props.siteSettings.secondaryColor,
    accentColor: props.siteSettings.accentColor,
  });

  // Translation form state (English-first + auto-translate to all 22 scheduled Indian languages)
  const [transLocale, setTransLocale] = useState<Locale>("en");
  const [autoTranslating, setAutoTranslating] = useState(false);
  const [transForm, setTransForm] = useState({
    displayName: "",
    tagline: "",
    description: "",
    addressDisplay: "",
  });

  // Rate form state
  const [newRate, setNewRate] = useState({
    categoryId: props.categories[0]?.id || "",
    priceType: "fixed" as "fixed" | "range" | "free",
    minInr: "",
    maxInr: "",
    unit: "per visit",
    nameEn: "",
    nameMr: "",
    nameHi: "",
    notesEn: "",
  });

  // CSV import state
  const [csvText, setCsvText] = useState("");
  const [csvPreview, setCsvPreview] = useState<{
    token: string | null;
    draftVersion: number;
    validCount: number;
    errors: Array<{ rowNumber: number; field: string; message: string }>;
  } | null>(null);

  // Doctor form state
  const [newDoc, setNewDoc] = useState({
    name: "",
    qualification: "",
    speciality: "",
    registrationNumber: "",
  });

  // Evidence upload state
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [attestation, setAttestation] = useState(false);

  // Domain state
  const [customHost, setCustomHost] = useState("");
  const [domainChallenge, setDomainChallenge] = useState<{
    txtRecordName: string;
    txtRecordValue: string;
    routingInstruction: string;
  } | null>(null);

  // Closure reason
  const [closureReason, setClosureReason] = useState("");

  const estId = props.establishment.id;
  const primaryDomain = props.domains.find((d) => d.isPrimary)?.normalizedHostname ?? `${props.establishment.slug}.${props.baseDomain}`;

  async function api(path: string, init?: RequestInit) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/establishments/${estId}${path}`, {
        ...init,
        headers:
          init?.body instanceof FormData
            ? init.headers
            : { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg({ tone: "error", text: json?.error?.message || `Request failed (${res.status})` });
        return null;
      }
      return json.data;
    } catch {
      setMsg({ tone: "error", text: "Network error — please retry." });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTheme(e: React.FormEvent) {
    e.preventDefault();
    const data = await api("/settings", {
      method: "PATCH",
      body: JSON.stringify(theme),
    });
    if (data) {
      setMsg({
        tone: "success",
        text: "Template and 3-color theme saved to draft. Generate a preview or publish to update the live site.",
      });
      router.refresh();
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const data = await api("", {
      method: "PATCH",
      body: JSON.stringify({
        expectedDraftVersion: props.establishment.draftVersion,
        ...profile,
      }),
    });
    if (data) {
      setMsg({
        tone: data.verificationResetNotice ? "info" : "success",
        text: data.verificationResetNotice || "Profile saved (draft updated).",
      });
      router.refresh();
    }
  }

  async function handleSaveTranslation(e: React.FormEvent) {
    e.preventDefault();
    const data = await api("/translations", {
      method: "PUT",
      body: JSON.stringify({ locale: transLocale, ...transForm, approved: true }),
    });
    if (data) {
      setMsg({
        tone: "success",
        text:
          transLocale === "en"
            ? "Saved English source. Automatic background translation has been queued."
            : `Saved manual override for ${LOCALE_META[transLocale].name}. Auto-translate will preserve your edit.`,
      });
      router.refresh();
    }
  }

  async function handleAutoTranslateAll(force = false) {
    setAutoTranslating(true);
    setMsg(null);
    try {
      const data = await api("/translate-all", {
        method: "POST",
        body: JSON.stringify({ enableAllIndianLanguages: true, force }),
      });
      if (data) {
        const res = data as { queued: boolean; targetCount: number; provider: string };
        setMsg({
          tone: "success",
          text: res.queued
            ? `Enabled all 22 official Indian languages and queued background translation (${res.provider}). Make sure pnpm worker is running.`
            : "All 22 official Indian languages are enabled (translation job already queued or disabled).",
        });
        router.refresh();
      }
    } finally {
      setAutoTranslating(false);
    }
  }

  async function handleCreateRate(e: React.FormEvent) {
    e.preventDefault();
    let amountMinPaise = 0;
    let amountMaxPaise: number | null = null;
    try {
      if (newRate.priceType !== "free") {
        amountMinPaise = parseInrToPaise(newRate.minInr);
        if (newRate.priceType === "range") {
          amountMaxPaise = parseInrToPaise(newRate.maxInr);
        }
      }
    } catch (err) {
      setMsg({ tone: "error", text: err instanceof Error ? err.message : "Invalid INR amount" });
      return;
    }

    const translations = [{ locale: "en", name: newRate.nameEn, notes: newRate.notesEn }];
    if (newRate.nameMr.trim()) translations.push({ locale: "mr", name: newRate.nameMr, notes: "" });
    if (newRate.nameHi.trim()) translations.push({ locale: "hi", name: newRate.nameHi, notes: "" });

    const data = await api("/rates", {
      method: "POST",
      body: JSON.stringify({
        categoryId: newRate.categoryId,
        priceType: newRate.priceType,
        amountMinPaise,
        amountMaxPaise,
        unit: newRate.unit,
        translations,
      }),
    });
    if (data) {
      setNewRate({ ...newRate, minInr: "", maxInr: "", nameEn: "", nameMr: "", nameHi: "", notesEn: "" });
      setMsg({ tone: "success", text: "Rate added to draft." });
      router.refresh();
    }
  }

  async function handleCsvPreview() {
    const data = await api("/rates/import/preview", {
      method: "POST",
      body: JSON.stringify({ csv: csvText }),
    });
    if (data) {
      setCsvPreview({
        token: data.previewToken,
        draftVersion: data.draftVersion,
        validCount: data.validCount,
        errors: data.errors,
      });
    }
  }

  async function handleCsvCommit() {
    if (!csvPreview?.token) return;
    const data = await api("/rates/import/commit", {
      method: "POST",
      body: JSON.stringify({
        previewToken: csvPreview.token,
        expectedDraftVersion: csvPreview.draftVersion,
      }),
    });
    if (data) {
      setCsvPreview(null);
      setCsvText("");
      setMsg({ tone: "success", text: `Imported ${data.importedCount} rates atomically.` });
      router.refresh();
    }
  }

  async function handleAddDoctor(e: React.FormEvent) {
    e.preventDefault();
    const data = await api("/doctors", {
      method: "POST",
      body: JSON.stringify(newDoc),
    });
    if (data) {
      setNewDoc({ name: "", qualification: "", speciality: "", registrationNumber: "" });
      setMsg({ tone: "success", text: "Doctor profile added." });
      router.refresh();
    }
  }

  async function handleEvidenceUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!evidenceFile || !attestation) {
      setMsg({ tone: "error", text: "Select a file and accept the attestation." });
      return;
    }
    const intentRes = await api("/media/upload-intent", {
      method: "POST",
      body: JSON.stringify({
        visibility: "private",
        purpose: "evidence",
        originalFilename: evidenceFile.name,
        declaredMimeType: evidenceFile.type || "application/pdf",
        sizeBytes: evidenceFile.size,
      }),
    });
    if (!intentRes) return;
    const formData = new FormData();
    formData.append("file", evidenceFile);
    const completeRes = await api(`/media/${intentRes.asset.id}/complete`, {
      method: "POST",
      body: formData,
    });
    if (!completeRes) return;
    const submitRes = await api("/verification", {
      method: "POST",
      body: JSON.stringify({
        assetIds: [completeRes.id],
        docType: "registration_certificate",
        attestationAccepted: true,
        attestationText: "I confirm this uploaded document accurately represents this establishment.",
      }),
    });
    if (submitRes) {
      setEvidenceFile(null);
      setAttestation(false);
      setMsg({ tone: "success", text: "Verification evidence submitted for platform review." });
      router.refresh();
    }
  }

  async function handlePreview() {
    const data = await api("/preview", { method: "POST", body: "{}" });
    if (data?.token && data?.primaryHost) {
      setPreviewLink(`http://${data.primaryHost}:3000/preview/${data.token}`);
    }
  }

  async function handlePublish() {
    const data = await api("/publish", {
      method: "POST",
      body: JSON.stringify({ expectedDraftVersion: props.establishment.draftVersion }),
    });
    if (data) {
      setMsg({ tone: "success", text: `Published revision #${data.revision.revisionNo}!` });
      router.refresh();
    }
  }

  async function handleUnpublish() {
    const data = await api("/unpublish", {
      method: "POST",
      body: JSON.stringify({ reason: "Owner unpublished from dashboard" }),
    });
    if (data) {
      setMsg({ tone: "info", text: "Website unpublished." });
      router.refresh();
    }
  }

  async function handleRestore(revisionNo: number) {
    const data = await api(`/revisions/${revisionNo}/restore`, { method: "POST", body: "{}" });
    if (data) {
      setMsg({ tone: "success", text: `Restored revision #${revisionNo} to draft v${data.newDraftVersion}. Republish to make live.` });
      router.refresh();
    }
  }

  async function handleAddDomain(e: React.FormEvent) {
    e.preventDefault();
    const data = await api("/domains", {
      method: "POST",
      body: JSON.stringify({ hostname: customHost }),
    });
    if (data) {
      setDomainChallenge(data.challenge);
      setCustomHost("");
      setMsg({ tone: "info", text: "Custom domain added. Configure the DNS TXT record below, then click Verify." });
      router.refresh();
    }
  }

  async function handleCheckout() {
    const data = await api("/subscriptions/checkout", {
      method: "POST",
      body: JSON.stringify({ plan: "monthly", requestKey: `chk_${estId}_${Date.now()}` }),
    });
    if (data) {
      setMsg({ tone: "info", text: `Checkout created (${data.checkoutPayload.subscriptionId}). Complete payment to activate.` });
      router.refresh();
    }
  }

  async function handleMockComplete() {
    if (!props.subscription?.externalSubscriptionId) return;
    const data = await api("/subscriptions/mock-complete", {
      method: "POST",
      body: JSON.stringify({
        externalSubscriptionId: props.subscription.externalSubscriptionId,
        plan: props.subscription.plan,
      }),
    });
    if (data) {
      setMsg({ tone: "success", text: "Local mock payment completed & signed webhook reconciled!" });
      router.refresh();
    }
  }

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "overview", label: "Overview & Publish" },
    { id: "design", label: "Design & Theme" },
    { id: "profile", label: "Profile & Languages" },
    { id: "rates", label: "Rates & CSV" },
    { id: "doctors", label: "Doctors" },
    { id: "verification", label: "Verification (Optional)" },
    ...(props.role === "owner"
      ? ([
          { id: "domains", label: "Domains" },
          { id: "billing", label: "Billing" },
          { id: "export", label: "Export & Closure" },
        ] as Array<{ id: TabId; label: string }>)
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link href="/dashboard" className="text-xs font-semibold text-brand-700 hover:underline">
            ← All establishments
          </Link>
          <h1 className="text-2xl font-bold text-navy-900">{props.establishment.displayName}</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge tone={props.establishment.siteState === "published" ? "success" : "neutral"}>
              site: {props.establishment.siteState}
            </Badge>
            <Badge tone={props.establishment.verificationState === "approved" ? "brand" : "warning"}>
              verification: {props.establishment.verificationState}
            </Badge>
            <Badge tone="neutral">draft v{props.establishment.draftVersion}</Badge>
            <span className="text-slate-600">{primaryDomain}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={handlePreview} disabled={busy}>
            Generate 15m preview
          </Button>
          {props.establishment.siteState === "published" && (
            <a
              href={`http://${primaryDomain}:3000/en`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-navy-900 hover:bg-slate-50"
            >
              Open live site ↗
            </a>
          )}
        </div>
      </div>

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      {previewLink && (
        <Alert tone="info">
          Draft preview link (expires in 15 min, <code>noindex</code>):{" "}
          <a href={previewLink} target="_blank" rel="noreferrer" className="underline font-semibold break-all">
            {previewLink}
          </a>
        </Alert>
      )}

      <div role="tablist" className="flex flex-wrap gap-1 border-b border-slate-200 pb-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium cursor-pointer ${
              tab === t.id
                ? "bg-navy-900 text-white"
                : "text-slate-700 hover:bg-slate-200/70"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-4">
            <h2 className="font-semibold text-navy-900">Publish Checklist</h2>
            {props.checklist.blockers.length === 0 ? (
              <Alert tone="success">All publish prerequisites are satisfied.</Alert>
            ) : (
              <ul className="space-y-2 text-sm text-red-800 list-disc pl-5">
                {props.checklist.blockers.map((b) => (
                  <li key={b.code}>{b.message}</li>
                ))}
              </ul>
            )}
            {props.checklist.warnings.map((w) => (
              <p key={w.code} className="text-xs text-amber-800">
                Warning: {w.message}
              </p>
            ))}
            <div className="flex flex-wrap gap-2 pt-2">
              <Button onClick={handlePublish} disabled={busy || !props.checklist.canPublish}>
                Publish draft v{props.establishment.draftVersion}
              </Button>
              {props.establishment.siteState === "published" && (
                <Button variant="danger" onClick={handleUnpublish} disabled={busy}>
                  Unpublish site
                </Button>
              )}
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="font-semibold text-navy-900">Revision History (Immutable)</h2>
            {props.revisions.length === 0 ? (
              <p className="text-sm text-slate-600">No published revisions yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {props.revisions.map((r) => (
                  <li key={r.id} className="flex items-center justify-between py-2 gap-2">
                    <div>
                      <p className="font-medium text-navy-900">Revision #{r.revisionNo}</p>
                      <p className="text-xs text-slate-500">
                        {new Date(r.publishedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} • {r.hash.slice(0, 10)}
                      </p>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => handleRestore(r.revisionNo)} disabled={busy}>
                      Restore to draft
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {tab === "design" && (
        <Card className="space-y-6">
          <div>
            <h2 className="font-semibold text-navy-900">Single-Page Website Template &amp; 3-Color Theme</h2>
            <p className="text-xs text-slate-600 mt-1">
              All templates are mobile responsive, use smooth-scrolling single-page section navigation, and include the pulsing red floating Call button (bottom-left) and green WhatsApp button (bottom-right).
            </p>
          </div>
          <form onSubmit={handleSaveTheme} className="space-y-6">
            <div>
              <Label>Select template</Label>
              <TemplatePicker
                value={theme.templateId}
                onChange={(tpl) =>
                  setTheme({
                    templateId: tpl.id,
                    brandColor: tpl.colors.primary,
                    secondaryColor: tpl.colors.secondary,
                    accentColor: tpl.colors.accent,
                  })
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3 pt-2 border-t border-slate-100">
              <div>
                <Label htmlFor="theme-primary">Primary color</Label>
                <div className="flex items-center gap-2">
                  <input
                    id="theme-primary-picker"
                    type="color"
                    value={theme.brandColor}
                    onChange={(e) => setTheme({ ...theme, brandColor: e.target.value })}
                    className="h-9 w-11 rounded border border-slate-300 cursor-pointer bg-white"
                  />
                  <Input
                    id="theme-primary"
                    value={theme.brandColor}
                    onChange={(e) => setTheme({ ...theme, brandColor: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="theme-secondary">Secondary color</Label>
                <div className="flex items-center gap-2">
                  <input
                    id="theme-secondary-picker"
                    type="color"
                    value={theme.secondaryColor}
                    onChange={(e) => setTheme({ ...theme, secondaryColor: e.target.value })}
                    className="h-9 w-11 rounded border border-slate-300 cursor-pointer bg-white"
                  />
                  <Input
                    id="theme-secondary"
                    value={theme.secondaryColor}
                    onChange={(e) => setTheme({ ...theme, secondaryColor: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="theme-accent">Accent color</Label>
                <div className="flex items-center gap-2">
                  <input
                    id="theme-accent-picker"
                    type="color"
                    value={theme.accentColor}
                    onChange={(e) => setTheme({ ...theme, accentColor: e.target.value })}
                    className="h-9 w-11 rounded border border-slate-300 cursor-pointer bg-white"
                  />
                  <Input
                    id="theme-accent"
                    value={theme.accentColor}
                    onChange={(e) => setTheme({ ...theme, accentColor: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>Save template &amp; colors</Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const preset = getTemplate(theme.templateId);
                  setTheme({
                    templateId: preset.id,
                    brandColor: preset.colors.primary,
                    secondaryColor: preset.colors.secondary,
                    accentColor: preset.colors.accent,
                  });
                }}
              >
                Reset to template defaults
              </Button>
            </div>
          </form>
        </Card>
      )}

      {tab === "profile" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-4">
            <h2 className="font-semibold text-navy-900">Establishment Details</h2>
            <p className="text-xs text-slate-600">
              Note: changing legal name, registration number, or authority triggers re-verification review.
            </p>
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <Label>Display name</Label>
                <Input value={profile.displayName} onChange={(e) => setProfile({ ...profile, displayName: e.target.value })} />
              </div>
              <div>
                <Label>Legal name</Label>
                <Input value={profile.legalName} onChange={(e) => setProfile({ ...profile, legalName: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>City</Label>
                  <Input value={profile.city} onChange={(e) => setProfile({ ...profile, city: e.target.value })} />
                </div>
                <div>
                  <Label>Pincode</Label>
                  <Input value={profile.pincode} onChange={(e) => setProfile({ ...profile, pincode: e.target.value })} />
                </div>
              </div>
              <div>
                <Label>Address line</Label>
                <Input value={profile.addressLine} onChange={(e) => setProfile({ ...profile, addressLine: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Phone (Call button)</Label>
                  <Input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
                </div>
                <div>
                  <Label>WhatsApp number (optional)</Label>
                  <Input
                    placeholder="Defaults to phone number"
                    value={profile.whatsappNumber}
                    onChange={(e) => setProfile({ ...profile, whatsappNumber: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label>Email</Label>
                <Input value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} />
              </div>
              <div>
                <Label>External map URL (https://...)</Label>
                <Input value={profile.mapUrl} onChange={(e) => setProfile({ ...profile, mapUrl: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Public registration no.</Label>
                  <Input
                    value={profile.publicRegistrationNumber}
                    onChange={(e) => setProfile({ ...profile, publicRegistrationNumber: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Authority</Label>
                  <Input value={profile.authority} onChange={(e) => setProfile({ ...profile, authority: e.target.value })} />
                </div>
              </div>
              <Button type="submit" disabled={busy}>Save profile draft</Button>
            </form>
          </Card>

          <Card className="space-y-4">
            <div className="space-y-1">
              <h2 className="font-semibold text-navy-900">Automatic Indian Languages (AI4Bharat IndicTrans2)</h2>
              <p className="text-xs text-slate-600">
                Enter your content in <strong>English</strong> once. Our background worker automatically translates it into all 22 official (Eighth Schedule) languages of India, including RTL scripts (Urdu, Kashmiri, Sindhi).
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-700">
                <span className="font-semibold">
                  {props.siteSettings.enabledLocales?.length ?? 3} language(s) enabled
                </span>{" "}
                — unchanged English text is hash-cached and never re-translated.
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || autoTranslating}
                  onClick={() => handleAutoTranslateAll(false)}
                >
                  {autoTranslating ? "Queueing…" : "Auto-translate all 22 Indian languages"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy || autoTranslating}
                  onClick={() => handleAutoTranslateAll(true)}
                >
                  Re-translate all
                </Button>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-3">
              <p className="text-xs text-slate-600">
                Edit your <strong>English</strong> source text below, or select any language to spot-edit a medical term manually (manual edits are never overwritten automatically).
              </p>
              <div>
                <Label htmlFor="trans-locale-select">Language</Label>
                <Select
                  id="trans-locale-select"
                  value={transLocale}
                  onChange={(e) => setTransLocale(e.target.value as Locale)}
                >
                  {LOCALES.map((loc) => (
                    <option key={loc} value={loc}>
                      {LOCALE_META[loc].name} — {LOCALE_META[loc].nativeName} ({loc.toUpperCase()})
                    </option>
                  ))}
                </Select>
              </div>
              <form onSubmit={handleSaveTranslation} className="space-y-3">
                <div>
                  <Label>Display name ({LOCALE_META[transLocale].name})</Label>
                  <Input
                    required
                    value={transForm.displayName}
                    onChange={(e) => setTransForm({ ...transForm, displayName: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Tagline ({LOCALE_META[transLocale].name})</Label>
                  <Input
                    value={transForm.tagline}
                    onChange={(e) => setTransForm({ ...transForm, tagline: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Description ({LOCALE_META[transLocale].name})</Label>
                  <Textarea
                    rows={3}
                    value={transForm.description}
                    onChange={(e) => setTransForm({ ...transForm, description: e.target.value })}
                  />
                </div>
                <Button type="submit" disabled={busy}>
                  {transLocale === "en"
                    ? "Save English source & auto-translate"
                    : `Save manual override (${LOCALE_META[transLocale].name})`}
                </Button>
              </form>
            </div>
          </Card>
        </div>
      )}

      {tab === "rates" && (
        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-navy-900">Published &amp; Draft Rates ({props.rates.length})</h2>
              <a
                href={`/api/establishments/${estId}/rates/export`}
                className="text-xs font-semibold text-brand-700 hover:underline"
              >
                Export CSV ↓
              </a>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse text-left">
                <thead className="bg-slate-50 text-xs text-slate-600 uppercase">
                  <tr>
                    <th className="p-2 border-b">Service (EN)</th>
                    <th className="p-2 border-b">Price</th>
                    <th className="p-2 border-b">Unit</th>
                    <th className="p-2 border-b">Locales</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {props.rates.map((r) => (
                    <tr key={r.id}>
                      <td className="p-2 font-medium">{r.translations.find((t) => t.locale === "en")?.name || "—"}</td>
                      <td className="p-2">
                        {r.priceType === "free"
                          ? "Free"
                          : r.priceType === "range"
                            ? `${formatPaiseToInr(r.amountMinPaise ?? 0)} – ${formatPaiseToInr(r.amountMaxPaise ?? 0)}`
                            : formatPaiseToInr(r.amountMinPaise ?? 0)}
                      </td>
                      <td className="p-2 text-slate-600">{r.unit}</td>
                      <td className="p-2 text-xs text-slate-600">
                        {r.translations.map((t) => t.locale.toUpperCase()).join(", ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-4">
              <h2 className="font-semibold text-navy-900">Add Rate Item</h2>
              <form onSubmit={handleCreateRate} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Category</Label>
                    <Select
                      value={newRate.categoryId}
                      onChange={(e) => setNewRate({ ...newRate, categoryId: e.target.value })}
                    >
                      {props.categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.translations.find((t) => t.locale === "en")?.name || c.slug}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label>Price type</Label>
                    <Select
                      value={newRate.priceType}
                      onChange={(e) =>
                        setNewRate({ ...newRate, priceType: e.target.value as "fixed" | "range" | "free" })
                      }
                    >
                      <option value="fixed">Fixed INR</option>
                      <option value="range">Range INR</option>
                      <option value="free">Free</option>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {newRate.priceType !== "free" && (
                    <div>
                      <Label>{newRate.priceType === "range" ? "Min INR" : "INR"}</Label>
                      <Input
                        required
                        placeholder="250.00"
                        value={newRate.minInr}
                        onChange={(e) => setNewRate({ ...newRate, minInr: e.target.value })}
                      />
                    </div>
                  )}
                  {newRate.priceType === "range" && (
                    <div>
                      <Label>Max INR</Label>
                      <Input
                        required
                        placeholder="500.00"
                        value={newRate.maxInr}
                        onChange={(e) => setNewRate({ ...newRate, maxInr: e.target.value })}
                      />
                    </div>
                  )}
                  <div>
                    <Label>Unit</Label>
                    <Input value={newRate.unit} onChange={(e) => setNewRate({ ...newRate, unit: e.target.value })} />
                  </div>
                </div>
                <div>
                  <Label>Service name (EN)</Label>
                  <Input required value={newRate.nameEn} onChange={(e) => setNewRate({ ...newRate, nameEn: e.target.value })} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Service name (MR)</Label>
                    <Input value={newRate.nameMr} onChange={(e) => setNewRate({ ...newRate, nameMr: e.target.value })} />
                  </div>
                  <div>
                    <Label>Service name (HI)</Label>
                    <Input value={newRate.nameHi} onChange={(e) => setNewRate({ ...newRate, nameHi: e.target.value })} />
                  </div>
                </div>
                <Button type="submit" disabled={busy}>Add rate</Button>
              </form>
            </Card>

            <Card className="space-y-4">
              <h2 className="font-semibold text-navy-900">Atomic CSV Import</h2>
              <p className="text-xs text-slate-600">
                Headers: <code>category_slug,price_type,amount_inr,amount_min_inr,amount_max_inr,unit,name_en,name_mr,name_hi,notes_en</code>
              </p>
              <Textarea
                rows={5}
                placeholder="Paste CSV rows here..."
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
              />
              <Button type="button" variant="secondary" onClick={handleCsvPreview} disabled={busy || !csvText.trim()}>
                Validate &amp; preview CSV
              </Button>
              {csvPreview && (
                <div className="space-y-2 text-xs">
                  <p>
                    Valid rows: <strong>{csvPreview.validCount}</strong> • Errors:{" "}
                    <strong>{csvPreview.errors.length}</strong>
                  </p>
                  {csvPreview.errors.length > 0 && (
                    <ul className="text-red-700 list-disc pl-4">
                      {csvPreview.errors.slice(0, 10).map((err, i) => (
                        <li key={i}>
                          Row {err.rowNumber} ({err.field}): {err.message}
                        </li>
                      ))}
                    </ul>
                  )}
                  {csvPreview.token && (
                    <Button type="button" size="sm" onClick={handleCsvCommit} disabled={busy}>
                      Commit {csvPreview.validCount} rows atomically
                    </Button>
                  )}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {tab === "doctors" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="font-semibold text-navy-900">Doctors ({props.doctors.length})</h2>
            {props.doctors.length === 0 ? (
              <p className="text-sm text-slate-600">No doctors listed (section stays hidden publicly).</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {props.doctors.map((d) => (
                  <li key={d.id} className="py-2">
                    <p className="font-medium text-navy-900">{d.name}</p>
                    <p className="text-xs text-slate-600">
                      {d.speciality} • {d.qualification} {d.registrationNumber ? `• ${d.registrationNumber}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="space-y-4">
            <h2 className="font-semibold text-navy-900">Add Doctor</h2>
            <form onSubmit={handleAddDoctor} className="space-y-3">
              <div>
                <Label>Doctor name</Label>
                <Input required value={newDoc.name} onChange={(e) => setNewDoc({ ...newDoc, name: e.target.value })} />
              </div>
              <div>
                <Label>Qualification</Label>
                <Input value={newDoc.qualification} onChange={(e) => setNewDoc({ ...newDoc, qualification: e.target.value })} />
              </div>
              <div>
                <Label>Speciality</Label>
                <Input value={newDoc.speciality} onChange={(e) => setNewDoc({ ...newDoc, speciality: e.target.value })} />
              </div>
              <div>
                <Label>Registration number</Label>
                <Input
                  value={newDoc.registrationNumber}
                  onChange={(e) => setNewDoc({ ...newDoc, registrationNumber: e.target.value })}
                />
              </div>
              <Button type="submit" disabled={busy}>Add doctor</Button>
            </form>
          </Card>
        </div>
      )}

      {tab === "verification" && (
        <Card className="max-w-xl space-y-4">
          <h2 className="font-semibold text-navy-900">Establishment Verification Evidence (Optional)</h2>
          <p className="text-sm text-slate-600">
            Status: <strong>{props.establishment.verificationState}</strong>. Platform approval is <strong>not required</strong> to publish your website. If you wish to submit private registration proof for review (PDF, JPEG, PNG, WebP — max 5 MiB), it is stored privately and never publicly accessible.
          </p>
          {props.role === "owner" ? (
            <form onSubmit={handleEvidenceUpload} className="space-y-4">
              <div>
                <Label htmlFor="evidence-file">Private evidence file</Label>
                <Input
                  id="evidence-file"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <label className="flex items-start gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={attestation}
                  onChange={(e) => setAttestation(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I attest that this document is authentic, relates to this establishment, and contains no patient medical records.
                </span>
              </label>
              <Button type="submit" disabled={busy}>
                Upload &amp; submit for review
              </Button>
            </form>
          ) : (
            <Alert tone="info">Only organisation owners can submit verification evidence.</Alert>
          )}
        </Card>
      )}

      {tab === "domains" && props.role === "owner" && (
        <div className="space-y-6">
          <Card className="space-y-3">
            <h2 className="font-semibold text-navy-900">Connected Domains</h2>
            <ul className="divide-y divide-slate-100 text-sm">
              {props.domains.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-medium text-navy-900">
                      {d.normalizedHostname}{" "}
                      {d.isPrimary && <Badge tone="brand">Primary</Badge>}
                    </p>
                    <p className="text-xs text-slate-500">
                      {d.kind} • status: {d.verificationState} • TLS: {d.tlsState}
                      {d.lastError ? ` • ${d.lastError}` : ""}
                    </p>
                  </div>
                  {d.kind === "custom" && d.verificationState !== "released" && (
                    <div className="flex gap-2">
                      {d.verificationState !== "active" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={async () => {
                            await api(`/domains/${d.id}/verify`, { method: "POST", body: "{}" });
                            router.refresh();
                          }}
                        >
                          Verify DNS
                        </Button>
                      )}
                      {d.verificationState === "active" && !d.isPrimary && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={async () => {
                            await api(`/domains/${d.id}/primary`, { method: "PATCH", body: "{}" });
                            router.refresh();
                          }}
                        >
                          Set primary
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={async () => {
                          await api(`/domains/${d.id}`, { method: "DELETE" });
                          router.refresh();
                        }}
                      >
                        Detach
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="max-w-xl space-y-4">
            <h2 className="font-semibold text-navy-900">Bring Your Own Custom Domain</h2>
            <form onSubmit={handleAddDomain} className="flex gap-2">
              <Input
                required
                placeholder="patilclinic.in"
                value={customHost}
                onChange={(e) => setCustomHost(e.target.value)}
              />
              <Button type="submit" disabled={busy}>Add</Button>
            </form>
            {domainChallenge && (
              <Alert tone="info">
                <p className="font-semibold">DNS Verification Instructions:</p>
                <p className="mt-1 text-xs">
                  Add TXT record <code>{domainChallenge.txtRecordName}</code> ={" "}
                  <code>{domainChallenge.txtRecordValue}</code>
                </p>
                <p className="mt-1 text-xs">{domainChallenge.routingInstruction}</p>
              </Alert>
            )}
          </Card>
        </div>
      )}

      {tab === "billing" && props.role === "owner" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-4">
            <h2 className="font-semibold text-navy-900">Subscription</h2>
            <p className="text-sm text-slate-700">
              State: <strong>{props.subscription?.state ?? "none"}</strong> • Plan:{" "}
              <strong>{props.subscription?.plan ?? "monthly"}</strong>
              {props.subscription?.cancelAtPeriodEnd ? " (cancelling at period end)" : ""}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={handleCheckout} disabled={busy}>
                Start monthly checkout (₹99/mo)
              </Button>
              {props.isDevMockBilling &&
                props.subscription?.externalSubscriptionId &&
                props.subscription.state !== "active" && (
                  <Button variant="navy" onClick={handleMockComplete} disabled={busy}>
                    Complete Mock Payment (Local Dev Only)
                  </Button>
                )}
              {props.subscription?.state === "active" && !props.subscription.cancelAtPeriodEnd && (
                <Button
                  variant="secondary"
                  onClick={async () => {
                    const d = await api("/subscriptions/cancel", { method: "POST", body: "{}" });
                    if (d) {
                      setMsg({ tone: "info", text: "Subscription set to cancel at end of paid period." });
                      router.refresh();
                    }
                  }}
                >
                  Cancel at period end
                </Button>
              )}
            </div>
          </Card>

          <Card className="space-y-3">
            <h2 className="font-semibold text-navy-900">Invoices</h2>
            {props.invoices.length === 0 ? (
              <p className="text-sm text-slate-600">No invoices yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {props.invoices.map((inv) => (
                  <li key={inv.id} className="flex justify-between py-2">
                    <span>{inv.receiptRef || inv.providerInvoiceId}</span>
                    <span className="font-semibold">
                      {formatPaiseToInr(inv.totalPaise)} ({inv.state})
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {tab === "export" && props.role === "owner" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="font-semibold text-navy-900">Data Portability Export</h2>
            <p className="text-sm text-slate-600">
              Download your establishment&apos;s scoped data (no unrelated tenants) in versioned JSON or CSV format.
            </p>
            <div className="flex gap-3">
              <a
                href={`/api/establishments/${estId}/export`}
                className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-800"
              >
                Download JSON export
              </a>
              <a
                href={`/api/establishments/${estId}/rates/export`}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-navy-900 hover:bg-slate-50"
              >
                Download rates CSV
              </a>
            </div>
          </Card>
          <Card className="space-y-3">
            <h2 className="font-semibold text-navy-900">Request Closure</h2>
            <p className="text-sm text-slate-600">
              Immediately unpublishes the site and queues retention review (verification documents under active retention/dispute hold are preserved for review).
            </p>
            <Textarea
              rows={3}
              placeholder="Reason for closure..."
              value={closureReason}
              onChange={(e) => setClosureReason(e.target.value)}
            />
            <Button
              variant="danger"
              disabled={busy || closureReason.trim().length < 5}
              onClick={async () => {
                const res = await api("/closure", {
                  method: "POST",
                  body: JSON.stringify({ reason: closureReason }),
                });
                if (res) {
                  setMsg({ tone: "info", text: `Closure request recorded (state: ${res.state}).` });
                  router.refresh();
                }
              }}
            >
              Submit closure request
            </Button>
          </Card>
        </div>
      )}
    </div>
  );
}
