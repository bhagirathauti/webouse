import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const OUT_ROOT = path.resolve("demo-video");
const RAW_DIR = path.join(OUT_ROOT, "raw-webm");
const CLIPS_DIR = path.join(OUT_ROOT, "clips");
const ASSETS_DIR = path.join(OUT_ROOT, "assets");
const FFMPEG = fs.existsSync("C:\\ffmpeg\\bin\\ffmpeg.exe") ? "C:\\ffmpeg\\bin\\ffmpeg.exe" : "ffmpeg";

fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(CLIPS_DIR, { recursive: true });
fs.mkdirSync(ASSETS_DIR, { recursive: true });

const VIEWPORT = { width: 1280, height: 720 };

async function smoothScroll(page, toY, steps = 12, delayMs = 55) {
  const startY = await page.evaluate(() => window.scrollY);
  for (let i = 1; i <= steps; i++) {
    const y = Math.round(startY + ((toY - startY) * i) / steps);
    await page.evaluate((pos) => window.scrollTo(0, pos), y);
    await page.waitForTimeout(delayMs);
  }
}

function encodeToMp4(webmPath, mp4Path) {
  execFileSync(
    FFMPEG,
    [
      "-y",
      "-i",
      webmPath,
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "23",
      "-pix_fmt",
      "yuv420p",
      "-r",
      "30",
      "-movflags",
      "+faststart",
      mp4Path,
    ],
    { stdio: "inherit" }
  );
}

async function loginAsOwner(page) {
  await page.goto("http://app.localhost:3000/login", { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill("owner.alpha@demo.niventra.test");
  await page.getByLabel("Password").fill("DemoPass@12345");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard", { timeout: 60000 });
  await page.waitForLoadState("networkidle");
}

async function warmRoutes() {
  console.log("[record] Pre-warming dev routes so clips are snappy...");
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: VIEWPORT });
  const page = await ctx.newPage();
  try {
    await page.goto("http://app.localhost:3000", { waitUntil: "networkidle", timeout: 60000 });
    await page.goto("http://app.localhost:3000/pricing", { waitUntil: "networkidle", timeout: 60000 });
    await loginAsOwner(page);
    await page.getByRole("link", { name: /Manage website/i }).first().click();
    await page.waitForLoadState("networkidle", { timeout: 60000 });
    console.log("[record] Routes pre-warmed.");
  } finally {
    await ctx.close();
    await browser.close();
  }
}

async function recordClip(name, fn) {
  console.log(`[record] Starting ${name}...`);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: VIEWPORT,
    recordVideo: { dir: RAW_DIR, size: VIEWPORT },
  });
  const page = await context.newPage();
  const video = page.video();
  try {
    await fn(page);
  } finally {
    await page.waitForTimeout(300);
    await context.close();
    await browser.close();
  }
  const webmPath = await video.path();
  const mp4Path = path.join(CLIPS_DIR, `${name}.mp4`);
  encodeToMp4(webmPath, mp4Path);
  console.log(`[record] Saved ${mp4Path}`);
  return mp4Path;
}

async function main() {
  await warmRoutes();

  const clip1 = path.join(CLIPS_DIR, "01-public-sites.mp4");
  const mp4s = [];

  if (fs.existsSync(clip1)) {
    console.log("[record] Reusing existing 01-public-sites.mp4");
    mp4s.push(clip1);
  } else {
    mp4s.push(
      await recordClip("01-public-sites", async (page) => {
        await page.goto("http://saihospital.localhost:3000/en", { waitUntil: "networkidle" });
        await page.screenshot({ path: path.join(ASSETS_DIR, "hospital-hero-en.png") });
        await page.waitForTimeout(1600);
        await smoothScroll(page, 620);
        await page.waitForTimeout(1400);
        await smoothScroll(page, 0);
        await page.getByRole("link", { name: "मराठी" }).click();
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(1800);
        await page.getByRole("link", { name: "हिन्दी" }).click();
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(1800);
        await page.goto("http://patilclinic.localhost:3000/en", { waitUntil: "networkidle" });
        await page.waitForTimeout(1800);
        await page.goto("http://citylab.localhost:3000/en/rates", { waitUntil: "networkidle" });
        await page.waitForTimeout(1200);
        await page.locator("#rate-search").pressSequentially("CBC", { delay: 140 });
        await page.waitForTimeout(1800);
      })
    );
  }

  // Clip 2: Marketing -> Login -> Dashboard -> Preview -> Rates & CSV -> Doctors -> Languages
  mp4s.push(
    await recordClip("02-dashboard-rates", async (page) => {
      await page.goto("http://app.localhost:3000", { waitUntil: "networkidle" });
      await page.screenshot({ path: path.join(ASSETS_DIR, "marketing-hero.png") });
      await page.waitForTimeout(1800);
      await loginAsOwner(page);
      await page.waitForTimeout(1600);
      await page.getByRole("link", { name: /Manage website/i }).first().click();
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1800);

      const previewBtn = page.getByRole("button", { name: /Generate 15m preview/i });
      if (await previewBtn.isVisible()) {
        await previewBtn.click();
        await page.waitForTimeout(2000);
      }

      await page.getByRole("tab", { name: /Rates & CSV/i }).click();
      await page.waitForTimeout(1800);
      await smoothScroll(page, 480);
      await page.waitForTimeout(2000);
      await smoothScroll(page, 0);

      await page.getByRole("tab", { name: /Doctors/i }).click();
      await page.waitForTimeout(1500);
      await page.getByRole("tab", { name: /Profile & Languages/i }).click();
      await page.waitForTimeout(1500);
    })
  );

  // Clip 3: Verification, Domains, Billing, Export & Closure
  mp4s.push(
    await recordClip("03-verification-billing-domains", async (page) => {
      await loginAsOwner(page);
      await page.getByRole("link", { name: /Manage website/i }).first().click();
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(800);

      await page.getByRole("tab", { name: /Verification/i }).click();
      await page.waitForTimeout(2200);
      await page.getByRole("tab", { name: /Domains/i }).click();
      await page.waitForTimeout(2200);
      await page.getByRole("tab", { name: /Billing/i }).click();
      await page.waitForTimeout(2200);
      await page.getByRole("tab", { name: /Export & Closure/i }).click();
      await page.waitForTimeout(1800);
    })
  );

  // Clip 4: Pricing page
  mp4s.push(
    await recordClip("04-pricing", async (page) => {
      await page.goto("http://app.localhost:3000/pricing", { waitUntil: "networkidle" });
      await page.waitForTimeout(2200);
      await smoothScroll(page, 240);
      await page.waitForTimeout(2000);
      await page.screenshot({ path: path.join(ASSETS_DIR, "pricing-card.png") });
    })
  );

  // Stitch into single seamless MP4
  const concatList = path.join(CLIPS_DIR, "concat.txt");
  fs.writeFileSync(
    concatList,
    mp4s.map((p) => `file '${p.replace(/\\/g, "/")}'`).join("\n"),
    "utf8"
  );
  const fullOut = path.join(CLIPS_DIR, "niventra-full-walkthrough.mp4");
  execFileSync(
    FFMPEG,
    ["-y", "-f", "concat", "-safe", "0", "-i", concatList, "-c", "copy", fullOut],
    { stdio: "inherit" }
  );
  fs.unlinkSync(concatList);
  console.log(`[record] DONE — stitched walkthrough saved to ${fullOut}`);
}

main().catch((err) => {
  console.error("[record] FAILED:", err);
  process.exit(1);
});
