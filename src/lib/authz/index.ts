import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { getDb, type DbClient } from "@/db";
import { establishments, member, platformStaff, user } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import { ForbiddenError, NotFoundError, UnauthorizedError } from "@/lib/errors";
import { isAllowedMutationOrigin } from "@/lib/security";

export type OrgRole = "owner" | "editor" | "admin";
export type StaffRole = "reviewer" | "admin";

export interface AuthSessionUser {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  activeOrganizationId: string | null;
}

export interface OrgAuthContext {
  user: AuthSessionUser;
  tenantId: string;
  role: "owner" | "editor";
  isPlatformStaff: boolean;
}

export interface EstablishmentScope {
  user: AuthSessionUser;
  tenantId: string;
  establishmentId: string;
  role: "owner" | "editor";
  establishment: typeof establishments.$inferSelect;
}

export interface StaffAuthContext {
  user: AuthSessionUser;
  staffRole: StaffRole;
}

export function normalizeMemberRole(role: string): "owner" | "editor" {
  return role === "owner" || role === "admin" ? "owner" : "editor";
}

export function assertSameOriginMutation(req: Request): void {
  const appUrl = process.env.APP_URL || "http://app.localhost:3000";
  if (isAllowedMutationOrigin(req, appUrl)) return;
  if (process.env.APP_ENV !== "production") {
    const port = new URL(appUrl).port;
    const portSuffix = port ? `:${port}` : "";
    if (
      isAllowedMutationOrigin(req, `http://localhost${portSuffix}`) ||
      isAllowedMutationOrigin(req, `http://127.0.0.1${portSuffix}`)
    ) {
      return;
    }
  }
  throw new ForbiddenError("Cross-origin state-changing request rejected");
}

export async function getOptionalSession(reqHeaders?: Headers): Promise<AuthSessionUser | null> {
  const h = reqHeaders ?? (await headers());
  const auth = getAuth();
  const res = await auth.api.getSession({ headers: h });
  if (!res?.user) return null;

  return {
    id: res.user.id,
    email: res.user.email,
    name: res.user.name,
    emailVerified: Boolean(res.user.emailVerified),
    twoFactorEnabled: Boolean((res.user as { twoFactorEnabled?: boolean }).twoFactorEnabled),
    activeOrganizationId:
      (res.session as { activeOrganizationId?: string | null }).activeOrganizationId ?? null,
  };
}

export async function requireSession(reqHeaders?: Headers): Promise<AuthSessionUser> {
  const session = await getOptionalSession(reqHeaders);
  if (!session) throw new UnauthorizedError();
  return session;
}

export async function requireOrgMember(
  tenantId: string,
  sessionUser: AuthSessionUser,
  db: DbClient = getDb()
): Promise<OrgAuthContext> {
  const rows = await db
    .select({ role: member.role })
    .from(member)
    .where(and(eq(member.organizationId, tenantId), eq(member.userId, sessionUser.id)))
    .limit(1);

  const membership = rows[0];
  if (!membership) {
    throw new ForbiddenError("You do not belong to this organisation");
  }

  return {
    user: sessionUser,
    tenantId,
    role: normalizeMemberRole(membership.role),
    isPlatformStaff: false,
  };
}

export async function requireOrgOwner(
  tenantId: string,
  sessionUser: AuthSessionUser,
  db: DbClient = getDb()
): Promise<OrgAuthContext> {
  const ctx = await requireOrgMember(tenantId, sessionUser, db);
  if (ctx.role !== "owner") {
    throw new ForbiddenError("Organisation owner role is required");
  }
  return ctx;
}

export async function resolveEstablishmentScope(
  establishmentId: string,
  sessionUser: AuthSessionUser,
  options?: { requireOwner?: boolean; db?: DbClient }
): Promise<EstablishmentScope> {
  const db = options?.db ?? getDb();

  // Derive accessible org memberships for the authenticated user first
  const memberships = await db
    .select({
      organizationId: member.organizationId,
      role: member.role,
    })
    .from(member)
    .where(eq(member.userId, sessionUser.id));

  if (memberships.length === 0) {
    throw new NotFoundError("Establishment not found");
  }

  const rows = await db
    .select()
    .from(establishments)
    .where(eq(establishments.id, establishmentId))
    .limit(1);

  const est = rows[0];
  if (!est) {
    throw new NotFoundError("Establishment not found");
  }

  const membership = memberships.find((m) => m.organizationId === est.tenantId);
  if (!membership) {
    // Return 404 to prevent confirming existence of another tenant's establishment ID
    throw new NotFoundError("Establishment not found");
  }

  const role = normalizeMemberRole(membership.role);
  if (options?.requireOwner && role !== "owner") {
    throw new ForbiddenError("Organisation owner role is required");
  }

  return {
    user: sessionUser,
    tenantId: est.tenantId,
    establishmentId: est.id,
    role,
    establishment: est,
  };
}

export async function getStaffProfile(
  userId: string,
  db: DbClient = getDb()
): Promise<{ role: StaffRole; status: string } | null> {
  const rows = await db
    .select({ role: platformStaff.role, status: platformStaff.status })
    .from(platformStaff)
    .where(and(eq(platformStaff.userId, userId), eq(platformStaff.status, "active")))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return { role: row.role as StaffRole, status: row.status };
}

export async function requireStaff(
  sessionUser: AuthSessionUser,
  options?: { adminOnly?: boolean; requireMfaInProd?: boolean; db?: DbClient }
): Promise<StaffAuthContext> {
  const db = options?.db ?? getDb();
  const profile = await getStaffProfile(sessionUser.id, db);
  if (!profile) {
    throw new ForbiddenError("Platform staff privileges required");
  }
  if (options?.adminOnly && profile.role !== "admin") {
    throw new ForbiddenError("Platform administrator privileges required");
  }

  const requireMfa = options?.requireMfaInProd ?? process.env.APP_ENV === "production";
  if (requireMfa && !sessionUser.twoFactorEnabled) {
    throw new ForbiddenError("Multi-factor authentication must be enabled for platform staff");
  }

  return {
    user: sessionUser,
    staffRole: profile.role,
  };
}

export async function listUserOrganizations(userId: string, db: DbClient = getDb()) {
  return db
    .select({
      organizationId: member.organizationId,
      role: member.role,
    })
    .from(member)
    .where(eq(member.userId, userId));
}

export async function canRemoveMemberGuard(
  tenantId: string,
  targetUserId: string,
  db: DbClient = getDb()
): Promise<boolean> {
  const rows = await db
    .select({ userId: member.userId, role: member.role })
    .from(member)
    .where(eq(member.organizationId, tenantId));

  const owners = rows.filter((r) => normalizeMemberRole(r.role) === "owner");
  const targetIsOwner = owners.some((o) => o.userId === targetUserId);
  if (targetIsOwner && owners.length <= 1) {
    return false;
  }
  return true;
}

export async function getUserByEmail(email: string, db: DbClient = getDb()) {
  const rows = await db
    .select({ id: user.id, email: user.email, name: user.name, emailVerified: user.emailVerified })
    .from(user)
    .where(eq(user.email, email.trim().toLowerCase()))
    .limit(1);
  return rows[0] ?? null;
}
