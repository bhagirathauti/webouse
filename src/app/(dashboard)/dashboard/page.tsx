import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { organization } from "@/db/schema";
import { listUserOrganizations, requireSession } from "@/lib/authz";
import { listEstablishmentsForUser } from "@/modules/establishments";
import { DashboardHome } from "@/components/dashboard/DashboardHome";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await requireSession();
  const memberships = await listUserOrganizations(session.id);
  const db = getDb();

  const orgs = [];
  for (const m of memberships) {
    const rows = await db
      .select()
      .from(organization)
      .where(eq(organization.id, m.organizationId))
      .limit(1);
    if (rows[0]) {
      orgs.push({
        id: rows[0].id,
        name: rows[0].name,
        slug: rows[0].slug,
        role: m.role,
      });
    }
  }

  const establishments = await listEstablishmentsForUser(memberships, db);
  const baseDomain = process.env.PUBLIC_BASE_DOMAIN || "localhost";

  return (
    <DashboardHome
      orgs={orgs}
      establishments={establishments.map((e) => ({
        id: e.id,
        tenantId: e.tenantId,
        displayName: e.displayName,
        slug: e.slug,
        type: e.type,
        city: e.city,
        verificationState: e.verificationState,
        siteState: e.siteState,
        draftVersion: e.draftVersion,
        isDemo: e.isDemo,
      }))}
      baseDomain={baseDomain}
    />
  );
}
