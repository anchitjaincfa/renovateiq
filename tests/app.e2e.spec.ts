import { expect, test, type Page } from "@playwright/test";

function captureBrowserErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

function watchImportNetwork(page: Page, baseURL?: string) {
  const forbidden: string[] = [];
  const expectedOrigin = new URL(baseURL ?? "http://127.0.0.1:3000").origin;
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) {
      forbidden.push(`${request.method()} ${request.url()}`);
    }
    if (url.origin !== expectedOrigin) {
      forbidden.push(`cross-origin ${request.url()}`);
    }
  });
  return forbidden;
}

test("sample dashboard is explainable, private, and exportable", async ({ page }) => {
  const browserErrors = captureBrowserErrors(page);

  await page.addInitScript(() => {
    window.print = () => {
      document.documentElement.dataset.printCalled = "true";
    };
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: /harborlight hotel/i })).toBeVisible();
  await expect(page.getByText(/synthetic sample data/i)).toBeVisible();
  expect(await page.getByTestId("recommendation-card").count()).toBeGreaterThanOrEqual(6);
  await expect(page.getByText(/loose stair handrail/i).first()).toBeVisible();

  await page.getByRole("button", { name: /view evidence/i }).first().click();
  const evidence = page.getByRole("dialog");
  await expect(evidence).toBeVisible();
  await expect(evidence).toContainText(/review|evidence/i);
  await page.keyboard.press("Escape");
  await expect(evidence).toBeHidden();

  const budget = page.getByRole("slider", { name: /renovation budget/i });
  await budget.fill("20000");
  await expect(page.getByTestId("planned-spend")).toContainText("$18,000");

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /export plan/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/renovate.*\.csv$/i);

  await page.getByRole("button", { name: /print plan/i }).click();
  await expect(page.locator("html")).toHaveAttribute("data-print-called", "true");
  expect(browserErrors).toEqual([]);
});

test("valid review and quote CSVs are analyzed without leaving the browser", async ({ page, baseURL }) => {
  const browserErrors = captureBrowserErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: /import data/i }).click();

  const reviewCsv = [
    "review_id,review_date,rating,rating_scale,review_text,source",
    'R-1,2026-12-01,2,5,"The shower never got hot.",Google',
    'R-2,2026-11-20,1,5,"There was no hot water.",TripAdvisor',
    'R-3,2026-10-14,2,5,"The water was cold.",Booking',
    'R-4,2026-09-05,2,5,"The shower went cold.",Google',
  ].join("\n");
  const quoteCsv = [
    "quote_id,issue_key,project_name,estimated_cost,vendor,quoted_date",
    "Q-1,showers:hot-water,Replace mixing valves,18000,Apex Plumbing,2026-11-20",
  ].join("\n");

  await page.getByLabel(/guest reviews csv/i).setInputFiles({
    name: "valid-import.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(reviewCsv),
  });
  await page.getByLabel(/contractor quotes csv/i).setInputFiles({
    name: "valid-quotes.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(quoteCsv),
  });

  const forbiddenRequests = watchImportNetwork(page, baseURL);
  await page.getByRole("button", { name: /analyze files/i }).click();

  await expect(page.getByRole("status")).toContainText("Imported 4 reviews and 1 quotes locally");
  await page.getByRole("button", { name: /close import/i }).click();
  await expect(page.getByRole("dialog", { name: /analyze your property/i })).toBeHidden();
  await expect(page.getByRole("heading", { name: "valid-import" })).toBeVisible();
  await expect(page.getByText(/your files were parsed and analyzed without being uploaded/i)).toBeVisible();
  expect(await page.getByTestId("recommendation-card").count()).toBeGreaterThanOrEqual(1);
  await expect(page.getByText(/showers \/ hot water/i).first()).toBeVisible();

  expect(forbiddenRequests).toEqual([]);
  expect(browserErrors).toEqual([]);
});

test("mixed valid and invalid review rows import safely with visible row reasons", async ({ page, baseURL }) => {
  const browserErrors = captureBrowserErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: /import data/i }).click();

  const mixedCsv = [
    "review_id,review_date,rating,rating_scale,review_text,source",
    'MIX-1,2026-12-01,2,5,"The shower never got hot.",Google',
    'MIX-2,2026-02-30,2,5,"There was no hot water.",TripAdvisor',
    'MIX-3,2026-11-15,6,5,"The water was cold.",Booking',
    'MIX-4,2026-10-10,2,5,"The shower went cold.",Google',
  ].join("\\n");

  await page.getByLabel(/guest reviews csv/i).setInputFiles({
    name: "mixed-import.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(mixedCsv),
  });

  const forbiddenRequests = watchImportNetwork(page, baseURL);
  await page.getByRole("button", { name: /analyze files/i }).click();

  await expect(page.getByRole("status")).toContainText(
    "Imported 2 reviews and 0 quotes locally. 2 rejected rows are listed below.",
  );
  const rejected = page.getByLabel("Rejected CSV rows");
  await expect(rejected).toContainText("reviews row 3: review_date must be a real YYYY-MM-DD date");
  await expect(rejected).toContainText("reviews row 4: rating must be greater than 0 and at most 5");

  await page.getByRole("button", { name: /close import/i }).click();
  await expect(page.getByRole("heading", { name: "mixed-import" })).toBeVisible();
  expect(await page.getByTestId("recommendation-card").count()).toBeGreaterThanOrEqual(1);

  expect(forbiddenRequests).toEqual([]);
  expect(browserErrors).toEqual([]);
});

test("invalid date and rating rows show an actionable error without losing the app", async ({ page }) => {
  const browserErrors = captureBrowserErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: /import data/i }).click();

  const invalidCsv = [
    "review_id,review_date,rating,rating_scale,review_text,source",
    'BAD-1,,not-a-rating,5,"The shower never got hot.",Google',
  ].join("\n");

  await page.getByLabel(/guest reviews csv/i).setInputFiles({
    name: "invalid-date-rating.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(invalidCsv),
  });
  await page.getByRole("button", { name: /analyze files/i }).click();

  await expect(page.locator("p.error")).toContainText(
    "No valid review rows were found. Your existing workspace was not changed.",
  );
  await expect(page.getByRole("dialog", { name: /analyze your property/i })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: /harborlight hotel/i })).toBeVisible();
  expect(await page.getByTestId("recommendation-card").count()).toBeGreaterThanOrEqual(6);
  expect(browserErrors).toEqual([]);
});

test("mobile layout keeps the main decision flow usable", async ({ page }) => {
  const browserErrors = captureBrowserErrors(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /harborlight hotel/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /import data/i })).toBeVisible();
  const firstRecommendation = page.getByTestId("recommendation-card").first();
  await firstRecommendation.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  expect(browserErrors).toEqual([]);
});

test("import entry point is keyboard reachable", async ({ page }) => {
  await page.goto("/");
  const importButton = page.getByRole("button", { name: /import data/i });
  await importButton.focus();
  await expect(importButton).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: /analyze your property/i })).toBeVisible();
});
