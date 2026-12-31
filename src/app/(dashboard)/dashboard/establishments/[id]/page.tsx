import { requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { listDoctors } from "@/modules/content";
import { listRateCategories, listRates } from "@/modules/rates";
import { buildDraftSnapshot, evaluatePublishChecklist, listRevisions } from "@/modules/publication";
import { listDomains } from "@/modules/domains";
import { getSubscriptionAndInvoices } from "@/modules/billing";
import { getTemplate, isValidTemplateId } from "@/lib/templates";
import { EstablishmentWorkspace } from "@/components/dashboard/EstablishmentWorkspace";

export const dynamic = "force-dynamic";

export default async function EstablishmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireSession();
  const scope = await resolveEstablishmentScope(id, session);

  const [built, categories, rates, doctors, revisions, domains, billingData] = await Promise.all([
    buildDraftSnapshot(scope.tenantId, scope.establishmentId),
    listRateCategories(scope),
    listRates(scope),
    listDoctors(scope),
    listRevisions(scope),
    scope.role === "owner" ? listDomains(scope) : Promise.resolve([]),
    scope.role === "owner"
      ? getSubscriptionAndInvoices(scope)
      : Promise.resolve({ subscription: null, invoices: [] }),
  ]);

  const checklist = evaluatePublishChecklist(built);
  const resolvedTpl = getTemplate(
    isValidTemplateId(built.snapshot.branding.templateId)
      ? built.snapshot.branding.templateId
      : "clinical-calm"
  );
  const isDevMockBilling =
    process.env.APP_ENV !== "production" && process.env.BILLING_PROVIDER !== "razorpay";

  return (
    <EstablishmentWorkspace
      establishment={{
        id: scope.establishment.id,
        tenantId: scope.establishment.tenantId,
        type: scope.establishment.type,
        legalName: scope.establishment.legalName,
        displayName: scope.establishment.displayName,
        slug: scope.establishment.slug,
        addressLine: scope.establishment.addressLine,
        city: scope.establishment.city,
        state: scope.establishment.state,
        pincode: scope.establishment.pincode,
        mapUrl: scope.establishment.mapUrl,
        phone: scope.establishment.phone,
        whatsappNumber: scope.establishment.whatsappNumber,
        email: scope.establishment.email,
        contactVisibility: scope.establishment.contactVisibility,
        publicRegistrationNumber: scope.establishment.publicRegistrationNumber,
        authority: scope.establishment.authority,
        verificationState: scope.establishment.verificationState,
        siteState: scope.establishment.siteState,
        draftVersion: scope.establishment.draftVersion,
        publishedRevisionId: scope.establishment.publishedRevisionId,
      }}
      siteSettings={{
        templateId: resolvedTpl.id,
        brandColor: built.snapshot.branding.brandColor || resolvedTpl.colors.primary,
        secondaryColor: built.snapshot.branding.secondaryColor || resolvedTpl.colors.secondary,
        accentColor: built.snapshot.branding.accentColor || resolvedTpl.colors.accent,
        enabledLocales: built.snapshot.branding.enabledLocales,
      }}
      role={scope.role}
      isDevMockBilling={isDevMockBilling}
      baseDomain={process.env.PUBLIC_BASE_DOMAIN || "localhost"}
      checklist={checklist}
      categories={categories}
      rates={rates}
      doctors={doctors}
      revisions={revisions.map((r) => ({
        id: r.id,
        revisionNo: r.revisionNo,
        hash: r.hash,
        publishedAt: r.publishedAt.toISOString(),
      }))}
      domains={domains.map((d) => ({
        id: d.id,
        normalizedHostname: d.normalizedHostname,
        kind: d.kind,
        verificationState: d.verificationState,
        tlsState: d.tlsState,
        isPrimary: d.isPrimary,
        lastError: d.lastError,
      }))}
      subscription={
        billingData.subscription
          ? {
              id: billingData.subscription.id,
              plan: billingData.subscription.plan,
              state: billingData.subscription.state,
              provider: billingData.subscription.provider,
              externalSubscriptionId: billingData.subscription.externalSubscriptionId,
              cancelAtPeriodEnd: billingData.subscription.cancelAtPeriodEnd,
              periodEnd: billingData.subscription.periodEnd?.toISOString() ?? null,
              graceUntil: billingData.subscription.graceUntil?.toISOString() ?? null,
            }
          : null
      }
      invoices={billingData.invoices.map((i) => ({
        id: i.id,
        providerInvoiceId: i.providerInvoiceId,
        totalPaise: i.totalPaise,
        state: i.state,
        billedAt: i.billedAt.toISOString(),
        receiptRef: i.receiptRef,
      }))}
    />
  );
}
