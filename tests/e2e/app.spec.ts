import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Niventra Health E2E & Accessibility (T14, T21, T23)", () => {
  test("marketing landing page renders cleanly and passes axe checks", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/healthcare website/i);
    await expect(page.getByText(/Local Demo Mode/i)).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(results.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);
  });

  test("pricing and legal draft pages render with draft disclosure banner", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByText("₹99")).toBeVisible();

    await page.goto("/legal/privacy");
    await expect(page.getByText(/Legal Review/i)).toBeVisible();
  });

  test("auth signup and login pages are accessible", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /Sign in/i })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();

    await page.goto("/signup");
    await expect(page.getByRole("heading", { name: /Create account/i })).toBeVisible();
  });

  test("three distinct synthetic tenant websites serve isolated content in EN/MR/HI", async ({ page }) => {
    const sites = [
      { host: "http://saihospital.localhost:3000", expectedName: "Sai Multispeciality Hospital", searchTerm: "General Physician" },
      { host: "http://patilclinic.localhost:3000", expectedName: "Patil Family Clinic", searchTerm: "Wound Dressing" },
      { host: "http://citylab.localhost:3000", expectedName: "City Pathology Lab", searchTerm: "CBC" },
    ];

    for (const site of sites) {
      await page.goto(`${site.host}/en`);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(site.expectedName);

      // Search rate card publicly without login
      const search = page.locator("#rate-search");
      await expect(search).toBeVisible();
      await search.fill(site.searchTerm);
      await expect(page.getByRole("table")).toContainText(site.searchTerm);

      // Verify Marathi & Hindi locale pages render cleanly
      await page.goto(`${site.host}/mr/rates`);
      await expect(page.locator("[lang='mr']").first()).toBeVisible();

      await page.goto(`${site.host}/hi/rates`);
      await expect(page.locator("[lang='hi']").first()).toBeVisible();

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();
      expect(results.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);
    }
  });

  test("unknown tenant host returns neutral 404", async ({ request }) => {
    const res = await request.get("http://doesnotexist.localhost:3000/en");
    expect(res.status()).toBe(404);
  });
});
