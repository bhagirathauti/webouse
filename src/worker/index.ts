import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import PgBoss from "pg-boss";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/logging";
import { closeDbPool } from "@/db";
import { processPendingOutboxBatch } from "./outbox";
import { enforceSubscriptionGraceAndExpiry } from "@/modules/billing";

// Load .env.local in non-production environments so `pnpm worker` matches `pnpm dev`
if (process.env.APP_ENV !== "production" && process.env.NODE_ENV !== "production") {
  const envLocalPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envLocalPath)) {
    const parsed = dotenv.parse(fs.readFileSync(envLocalPath, "utf8"));
    for (const [k, v] of Object.entries(parsed)) {
      if (process.env[k] === undefined) process.env[k] = v;
    }
  }
}

async function startWorker() {
  const env = getEnv();
  const boss = new PgBoss({
    connectionString: env.DATABASE_URL,
    schema: "pgboss",
    migrate: false,
  });

  boss.on("error", (err) => {
    logger.error("pg-boss error", { error: err.message });
  });

  await boss.start();
  logger.info("Niventra Health worker started", {
    concurrency: env.JOB_CONCURRENCY,
    appEnv: env.APP_ENV,
  });

  // Queues and schedules are created during `pnpm db:migrate` under the migrator role
  await boss.work("outbox-dispatch", async () => {
    const res = await processPendingOutboxBatch({ limit: env.JOB_CONCURRENCY * 5 });
    if (res.processed > 0 || res.failed > 0) {
      logger.info("Processed outbox batch", res);
    }
  });

  await boss.work("billing-grace-check", async () => {
    const res = await enforceSubscriptionGraceAndExpiry();
    if (res.expiredCount > 0) {
      logger.info("Expired grace/cancelled subscriptions", res);
    }
  });

  // Run one immediate drain on startup
  await processPendingOutboxBatch({ limit: 25 }).catch((err) =>
    logger.warn("Initial outbox drain error", { error: err })
  );

  const shutdown = async () => {
    logger.info("Shutting down worker gracefully...");
    await boss.stop({ graceful: true, timeout: 10000 });
    await closeDbPool();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

startWorker().catch((err) => {
  logger.error("Worker fatal startup error", { error: err });
  process.exit(1);
});
