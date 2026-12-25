// Lightweight repeatable origin benchmark using node:http (preserves custom Host header)
// Usage: node tests/load/public-site.mjs [baseUrl] [hostHeader] [requests] [concurrency]

import http from "node:http";

const baseUrl = new URL(process.argv[2] || "http://127.0.0.1:3000");
const hostHeader = process.argv[3] || "saihospital.localhost:3000";
const totalRequests = Number(process.argv[4] || 100);
const concurrency = Number(process.argv[5] || 10);

const latencies = [];
let errors = 0;
let completed = 0;

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

function requestOnce() {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const req = http.request(
      {
        hostname: baseUrl.hostname,
        port: Number(baseUrl.port || 80),
        path: "/en/rates",
        method: "GET",
        headers: { Host: hostHeader },
      },
      (res) => {
        if ((res.statusCode || 500) >= 400) errors += 1;
        res.resume();
        res.on("end", () => {
          latencies.push(performance.now() - t0);
          resolve();
        });
      }
    );
    req.on("error", () => {
      errors += 1;
      latencies.push(performance.now() - t0);
      resolve();
    });
    req.end();
  });
}

async function worker() {
  while (true) {
    const i = completed++;
    if (i >= totalRequests) return;
    await requestOnce();
  }
}

const started = performance.now();
await Promise.all(Array.from({ length: concurrency }, worker));
const elapsedMs = performance.now() - started;

latencies.sort((a, b) => a - b);
console.log(
  JSON.stringify(
    {
      target: `${baseUrl.origin}/en/rates (Host: ${hostHeader})`,
      totalRequests,
      concurrency,
      errors,
      elapsedMs: Math.round(elapsedMs),
      rps: Number(((totalRequests / elapsedMs) * 1000).toFixed(1)),
      p50Ms: Number(percentile(latencies, 50).toFixed(1)),
      p95Ms: Number(percentile(latencies, 95).toFixed(1)),
      p99Ms: Number(percentile(latencies, 99).toFixed(1)),
    },
    null,
    2
  )
);
