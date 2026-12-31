import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { and, eq, or, sql, like } from "drizzle-orm";
import { createDbClient } from "../src/db";
import {
  establishments,
  siteRevisions,
  siteSettings,
} from "../src/db/schema";
import { INDIAN_SCHEDULED_LOCALES, LOCALES } from "../src/lib/i18n/locales";
import { canonicalJsonStringify, sha256Hex } from "../src/lib/security";
import { getEnv } from "../src/lib/env";
import { createProviders } from "../src/providers";
import { buildDraftSnapshot } from "../src/modules/publication";
import { runAutoTranslateEstablishment } from "../src/modules/translation";

if (process.env.APP_ENV !== "production" && process.env.NODE_ENV !== "production") {
  const envLocalPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envLocalPath)) {
    const parsed = dotenv.parse(fs.readFileSync(envLocalPath, "utf8"));
    for (const [k, v] of Object.entries(parsed)) {
      if (process.env[k] === undefined) process.env[k] = v;
    }
  }
}

async function run() {
  if (process.env.APP_ENV === "production" || process.env.NODE_ENV === "production") {
    console.error("[demo:translate-all] REFUSED: Do not run demo bulk script in production.");
    process.exit(1);
  }

  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) {
    console.error("[demo:translate-all] ERROR: MIGRATION_DATABASE_URL or DATABASE_URL is required");
    process.exit(1);
  }

  const env = getEnv();
  const providers = createProviders(env);
  const { db, pool } = createDbClient(url);

  try {
    // Select all synthetic demo sites (isDemo = true or GEM template demo slugs)
    const demoSites = await db
      .select({
        id: establishments.id,
        tenantId: establishments.tenantId,
        slug: establishments.slug,
        displayName: establishments.displayName,
        siteState: establishments.siteState,
      })
      .from(establishments)
      .where(or(eq(establishments.isDemo, true), like(establishments.slug, "gem-%")));

    if (demoSites.length === 0) {
      console.log("[demo:translate-all] No demo sites found.");
      return;
    }

    console.log(
      `[demo:translate-all] Upgrading ${demoSites.length} demo site(s) to all 23 locales using provider='${providers.translation.name}'...`
    );

    const enabledList = [...LOCALES];
    const targetList = [...INDIAN_SCHEDULED_LOCALES];

    for (const site of demoSites) {
      // 1. Enable all 23 locales in site_settings
      const existingSettings = await db
        .select({ id: siteSettings.id })
        .from(siteSettings)
        .where(
          and(
            eq(siteSettings.tenantId, site.tenantId),
            eq(siteSettings.establishmentId, site.id)
          )
        )
        .limit(1);

      if (existingSettings[0]) {
        await db
          .update(siteSettings)
          .set({ enabledLocales: enabledList, updatedAt: new Date() })
          .where(eq(siteSettings.id, existingSettings[0].id));
      } else {
        await db.insert(siteSettings).values({
          id: `set_${crypto.randomUUID()}`,
          tenantId: site.tenantId,
          establishmentId: site.id,
          enabledLocales: enabledList,
        });
      }

      // 2. Populate missing/stale translations across all 22 scheduled Indian languages
      //    (preserves curated human translations such as existing mr/hi rows!)
      const trRes = await runAutoTranslateEstablishment({
        tenantId: site.tenantId,
        establishmentId: site.id,
        targetLocales: targetList,
        force: false,
        db,
        provider: providers.translation,
      });

      // 3. If the demo site is published, mint a NEW immutable revision snapshot
      //    so the live public website immediately exposes all 23 languages.
      let revLabel = "draft-only";
      if (site.siteState === "published") {
        const built = await buildDraftSnapshot(site.tenantId, site.id, db);
        const maxRevRows = await db
          .select({ maxNo: sql<number>`coalesce(max(${siteRevisions.revisionNo}), 0)::int` })
          .from(siteRevisions)
          .where(eq(siteRevisions.establishmentId, site.id));
        const revisionNo = Number(maxRevRows[0]?.maxNo ?? 0) + 1;
        const revisionId = `rev_${crypto.randomUUID()}`;
        const hash = sha256Hex(canonicalJsonStringify(built.snapshot));

        await db.insert(siteRevisions).values({
          id: revisionId,
          tenantId: site.tenantId,
          establishmentId: site.id,
          revisionNo,
          schemaVersion: 1,
          snapshotJson: built.snapshot as unknown as Record<string, unknown>,
          hash,
          createdBy: "system:demo-upgrade",
          publishedAt: new Date(built.snapshot.publishedAt),
        });

        await db
          .update(establishments)
          .set({ publishedRevisionId: revisionId, updatedAt: new Date() })
          .where(
            and(eq(establishments.id, site.id), eq(establishments.tenantId, site.tenantId))
          );

        revLabel = `rev #${revisionNo}`;
      }

      console.log(
        `  - ${site.slug} (${revLabel}): translatedLocales=${trRes.translatedLocales}, updatedRows=${trRes.updatedRows}, skippedRows=${trRes.skippedRows}`
      );
    }

    console.log("[demo:translate-all] Completed upgrading all demo sites.");
  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error("[demo:translate-all] FAILED:", err);
  process.exit(1);
});
