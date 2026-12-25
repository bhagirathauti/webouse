import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { member, organization } from "@/db/schema";
import { assertSameOriginMutation, listUserOrganizations, requireSession } from "@/lib/authz";
import { fail, getRequestId, handleApiError, ok } from "@/lib/errors";
import { logger } from "@/lib/logging";
import { slugSchema } from "@/lib/validation";
import { recordAudit } from "@/modules/audit";

export const dynamic = "force-dynamic";

const createOrgSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: slugSchema,
});

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const user = await requireSession(req.headers);
    const memberships = await listUserOrganizations(user.id);
    const db = getDb();
    const orgs = [];
    for (const m of memberships) {
      const rows = await db
        .select()
        .from(organization)
        .where(eq(organization.id, m.organizationId))
        .limit(1);
      if (rows[0]) {
        orgs.push({ ...rows[0], role: m.role });
      }
    }
    return ok(orgs);
  } catch (err) {
    return handleApiError(err, requestId, (m) => logger.error("GET /api/organisations failed", m));
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    assertSameOriginMutation(req);
    const user = await requireSession(req.headers);
    const body = await req.json();
    const parsed = createOrgSchema.parse(body);
    const db = getDb();

    const existing = await db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.slug, parsed.slug))
      .limit(1);
    if (existing[0]) {
      return fail("CONFLICT", "Organisation slug is already taken", 409, requestId);
    }

    const orgId = `org_${crypto.randomUUID()}`;
    const [created] = await db.transaction(async (tx) => {
      const [org] = await tx
        .insert(organization)
        .values({
          id: orgId,
          name: parsed.name,
          slug: parsed.slug,
        })
        .returning();

      await tx.insert(member).values({
        id: `mem_${crypto.randomUUID()}`,
        organizationId: orgId,
        userId: user.id,
        role: "owner",
      });

      await recordAudit(tx as unknown as ReturnType<typeof getDb>, {
        tenantId: orgId,
        actorId: user.id,
        actorType: "user",
        action: "organisation.created",
        targetType: "organisation",
        targetId: orgId,
        after: { name: parsed.name, slug: parsed.slug },
        requestId,
      });

      return [org!];
    });

    return ok(created, { status: 201 });
  } catch (err) {
    return handleApiError(err, requestId, (m) => logger.error("POST /api/organisations failed", m));
  }
}
