import "dotenv/config";
import PgBoss from "pg-boss";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/logging";
import { closeDbPool } from "@/db";
import { processPendingOutboxBatch } from "./outbox";
import { enforceSubscriptionGraceAndExpiry } from "@/modules/billing";

async function startWorker() {
  const env = getEnv();
  const boss = new PgBoss({
    connectionString: env.DATABASE_URL,
    schema: "pgboss",
  });

  boss.on("error", (err) => {
    logger.error("pg-boss error", { error: err.message });
  });

  await boss.start();
  logger.info("Niventra Health worker started", {
    concurrency: env.JOB_CONCURRENCY,
    appEnv: env.APP_ENV,
  });

  await boss.createQueue("outbox-dispatch");
  await boss.createQueue("billing-grace-check");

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

  // Schedule recurring maintenance jobs
  await boss.schedule("outbox-dispatch", "* * * * *");
  await boss.schedule("billing-grace-check", "0 * * * *");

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
