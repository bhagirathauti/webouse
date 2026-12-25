import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    // Verify core table exists (indicates migrations ran)
    const tableCheck = await db.execute(
      sql`SELECT to_regclass('public.establishments') AS tbl`
    );
    const tbl = (tableCheck.rows[0] as { tbl?: string | null } | undefined)?.tbl;
    if (!tbl) {
      return NextResponse.json(
        { status: "not_ready", reason: "migrations_pending" },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        status: "ready",
        db: "ok",
        ts: new Date().toISOString(),
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch {
    return NextResponse.json(
      { status: "not_ready", db: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
