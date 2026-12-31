import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { siteSettings } from "@/db/schema";
import { assertSameOriginMutation, requireSession, resolveEstablishmentScope } from "@/lib/authz";
import { getRequestId, handleApiError, ok } from "@/lib/errors";
import {
  INDIAN_SCHEDULED_LOCALES,
  LOCALES,
  isSupportedLocale,
  type Locale,
} from "@/lib/i18n/locales";
import { enqueueAutoTranslate } from "@/modules/translation";
import { bumpDraftVersion } from "@/modules/establishments";

export const dynamic = "force-dynamic";

const translateAllSchema = z.object({
  enableAllIndianLanguages: z.boolean().optional().default(true),
  targetLocales: z
    .array(z.enum(LOCALES))
    .max(LOCALES.length)
    .optional(),
  force: z.boolean().optional().default(false),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  try {
    assertSameOriginMutation(req);
    const { id } = await context.params;
    const user = await requireSession(req.headers);
    const scope = await resolveEstablishmentScope(id, user);

    const rawBody = await req.json().catch(() => ({}));
    const parsed = translateAllSchema.parse(rawBody);

    const db = getDb();
    const targetLocales: Locale[] = parsed.enableAllIndianLanguages
      ? [...INDIAN_SCHEDULED_LOCALES]
      : (parsed.targetLocales ?? []).filter((l): l is Locale => isSupportedLocale(l) && l !== "en");

    const nextEnabledLocales: Locale[] = parsed.enableAllIndianLanguages
      ? [...LOCALES]
      : (["en", ...new Set(targetLocales)] as Locale[]);

    const jobResult = await db.transaction(async (tx) => {
      if (parsed.enableAllIndianLanguages || parsed.targetLocales?.length) {
        const existing = await tx
          .select({ id: siteSettings.id })
          .from(siteSettings)
          .where(
            and(
              eq(siteSettings.tenantId, scope.tenantId),
              eq(siteSettings.establishmentId, scope.establishmentId)
            )
          )
          .limit(1);

        if (existing[0]) {
          await tx
            .update(siteSettings)
            .set({ enabledLocales: nextEnabledLocales, updatedAt: new Date() })
            .where(eq(siteSettings.id, existing[0].id));
        } else {
          await tx.insert(siteSettings).values({
            id: `set_${crypto.randomUUID()}`,
            tenantId: scope.tenantId,
            establishmentId: scope.establishmentId,
            enabledLocales: nextEnabledLocales,
          });
        }
        await bumpDraftVersion(tx as unknown as typeof db, scope.tenantId, scope.establishmentId);
      }

      return enqueueAutoTranslate(tx as unknown as typeof db, {
        tenantId: scope.tenantId,
        establishmentId: scope.establishmentId,
        targetLocales,
        force: parsed.force,
        reason: "manual_trigger",
      });
    });

    return ok(
      {
        queued: jobResult.queued,
        eventId: jobResult.eventId ?? null,
        enabledLocales: nextEnabledLocales,
        targetCount: targetLocales.length,
        provider: process.env.TRANSLATION_PROVIDER || "mock",
      },
      { status: 202 }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
