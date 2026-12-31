"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Building2, ArrowRight } from "lucide-react";
import { Alert, Badge, Button, Card, Input, Label, Select } from "@/components/ui";
import { TemplatePicker } from "@/components/dashboard/TemplatePicker";
import type { TemplateId } from "@/lib/templates";

interface OrgSummary {
  id: string;
  name: string;
  slug: string;
  role: string;
}

interface EstSummary {
  id: string;
  tenantId: string;
  displayName: string;
  slug: string;
  type: string;
  city: string;
  verificationState: string;
  siteState: string;
  draftVersion: number;
  isDemo: boolean;
}

export function DashboardHome({
  orgs,
  establishments,
  baseDomain,
}: {
  orgs: OrgSummary[];
  establishments: EstSummary[];
  baseDomain: string;
}) {
  const router = useRouter();
  const [selectedOrgId, setSelectedOrgId] = useState(orgs[0]?.id || "");
  const [showOrgForm, setShowOrgForm] = useState(orgs.length === 0);
  const [showEstForm, setShowEstForm] = useState(false);

  const [orgName, setOrgName] = useState("");
  const [orgSlug, setOrgSlug] = useState("");
  const [estForm, setEstForm] = useState({
    type: "clinic",
    legalName: "",
    displayName: "",
    slug: "",
    city: "",
    addressLine: "",
    phone: "",
    whatsappNumber: "",
    publicRegistrationNumber: "",
    authority: "",
    templateId: "clinical-calm" as TemplateId,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/organisations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: orgName, slug: orgSlug }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message || "Failed to create organisation");
      } else {
        setSelectedOrgId(json.data.id);
        setShowOrgForm(false);
        setOrgName("");
        setOrgSlug("");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateEst(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrgId) {
      setError("Create or select an organisation first.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/organisations/${selectedOrgId}/establishments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(estForm),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message || "Failed to create establishment");
      } else {
        router.push(`/dashboard/establishments/${json.data.establishment.id}`);
      }
    } finally {
      setBusy(false);
    }
  }

  const visibleEsts = selectedOrgId
    ? establishments.filter((e) => e.tenantId === selectedOrgId)
    : establishments;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Your Establishments</h1>
          <p className="text-sm text-slate-600">
            Manage clinics, hospitals, dental clinics, and diagnostic labs under your organisation.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setShowOrgForm((v) => !v)}>
            + New organisation
          </Button>
          {orgs.length > 0 && (
            <Button size="sm" onClick={() => setShowEstForm((v) => !v)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New establishment
            </Button>
          )}
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {orgs.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <Label htmlFor="org-select" className="mb-0">
            Organisation:
          </Label>
          <Select
            id="org-select"
            className="w-auto min-w-56"
            value={selectedOrgId}
            onChange={(e) => setSelectedOrgId(e.target.value)}
          >
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.role})
              </option>
            ))}
          </Select>
        </div>
      )}

      {showOrgForm && (
        <Card className="space-y-4 border-brand-200">
          <h2 className="font-semibold text-navy-900">Create Organisation</h2>
          <form onSubmit={handleCreateOrg} className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="org-name">Organisation name</Label>
              <Input
                id="org-name"
                required
                placeholder="e.g. Sahyadri Care Group"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="org-slug">Organisation slug</Label>
              <Input
                id="org-slug"
                required
                placeholder="sahyadri-care"
                value={orgSlug}
                onChange={(e) => setOrgSlug(e.target.value.toLowerCase())}
              />
            </div>
            <div className="sm:col-span-2 flex gap-2">
              <Button type="submit" disabled={busy}>
                Create organisation
              </Button>
              {orgs.length > 0 && (
                <Button type="button" variant="secondary" onClick={() => setShowOrgForm(false)}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </Card>
      )}

      {showEstForm && (
        <Card className="space-y-4 border-brand-200">
          <h2 className="font-semibold text-navy-900">Onboard New Establishment</h2>
          <form onSubmit={handleCreateEst} className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="est-type">Establishment type</Label>
              <Select
                id="est-type"
                value={estForm.type}
                onChange={(e) => setEstForm({ ...estForm, type: e.target.value })}
              >
                <option value="hospital">Hospital</option>
                <option value="clinic">Clinic</option>
                <option value="dental_clinic">Dental Clinic</option>
                <option value="pathology_lab">Pathology Lab</option>
                <option value="diagnostic_centre">Diagnostic Centre</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="est-slug">Subdomain slug</Label>
              <Input
                id="est-slug"
                required
                placeholder="myclinic"
                value={estForm.slug}
                onChange={(e) => setEstForm({ ...estForm, slug: e.target.value.toLowerCase() })}
              />
              <p className="text-xs text-slate-500 mt-1">
                Preview URL: {estForm.slug || "slug"}.{baseDomain}
              </p>
            </div>
            <div>
              <Label htmlFor="est-display">Display name</Label>
              <Input
                id="est-display"
                required
                value={estForm.displayName}
                onChange={(e) => setEstForm({ ...estForm, displayName: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="est-legal">Registered legal name</Label>
              <Input
                id="est-legal"
                required
                value={estForm.legalName}
                onChange={(e) => setEstForm({ ...estForm, legalName: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="est-city">City</Label>
              <Input
                id="est-city"
                value={estForm.city}
                onChange={(e) => setEstForm({ ...estForm, city: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="est-phone">Public phone (floating red Call button)</Label>
              <Input
                id="est-phone"
                placeholder="+91 98000 00000"
                value={estForm.phone}
                onChange={(e) => setEstForm({ ...estForm, phone: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="est-wa">WhatsApp number (optional, defaults to phone)</Label>
              <Input
                id="est-wa"
                placeholder="+91 98000 00000"
                value={estForm.whatsappNumber}
                onChange={(e) => setEstForm({ ...estForm, whatsappNumber: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="est-reg">Public registration number (optional)</Label>
              <Input
                id="est-reg"
                value={estForm.publicRegistrationNumber}
                onChange={(e) => setEstForm({ ...estForm, publicRegistrationNumber: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="est-auth">Issuing authority (optional)</Label>
              <Input
                id="est-auth"
                value={estForm.authority}
                onChange={(e) => setEstForm({ ...estForm, authority: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2 pt-2 space-y-2">
              <Label>Choose your design template (10 generic templates — switch anytime, same data works everywhere)</Label>
              <TemplatePicker
                value={estForm.templateId}
                onChange={(tpl) => setEstForm({ ...estForm, templateId: tpl.id })}
              />
            </div>
            <div className="sm:col-span-2 flex gap-2">
              <Button type="submit" disabled={busy}>
                Create establishment draft
              </Button>
              <Button type="button" variant="secondary" onClick={() => setShowEstForm(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      {visibleEsts.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <Building2 className="h-8 w-8 mx-auto text-slate-400" aria-hidden="true" />
          <p className="font-medium text-navy-900">No establishments yet</p>
          <p className="text-sm text-slate-600">
            Create an organisation and add your first clinic, hospital, or lab to get started.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleEsts.map((est) => (
            <Card key={est.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={est.siteState === "published" ? "success" : est.siteState === "suspended" ? "danger" : "neutral"}>
                    {est.siteState}
                  </Badge>
                  <Badge tone={est.verificationState === "approved" ? "brand" : est.verificationState === "rejected" ? "danger" : "warning"}>
                    verif: {est.verificationState}
                  </Badge>
                  {est.isDemo && <Badge tone="neutral">Demo</Badge>}
                </div>
                <h3 className="font-semibold text-lg text-navy-900">{est.displayName}</h3>
                <p className="text-xs text-slate-600 capitalize">
                  {est.type.replace(/_/g, " ")} {est.city ? `• ${est.city}` : ""}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {est.slug}.{baseDomain} • Draft v{est.draftVersion}
                </p>
              </div>
              <Link
                href={`/dashboard/establishments/${est.id}`}
                className="inline-flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-navy-900 hover:bg-slate-50"
              >
                Manage website
                <ArrowRight className="h-4 w-4 text-slate-500" aria-hidden="true" />
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
