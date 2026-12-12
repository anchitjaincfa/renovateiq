import { expect, test, type Page } from "@playwright/test";

function captureBrowserErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test("sample dashboard is explainable, private, and exportable", async ({ page, baseURL }) => {
  const browserErrors = captureBrowserErrors(page);
  const forbiddenRequests: string[] = [];
  const expectedOrigin = new URL(baseURL ?? "http://127.0.0.1:3000").origin;

  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) {
      forbiddenRequests.push(`${request.method()} ${request.url()}`);
    }
    if (url.origin !== expectedOrigin) {
      forbiddenRequests.push(`cross-origin ${request.url()}`);
    }
  });

  await page.addInitScript(() => {
    window.print = () => {
      document.documentElement.dataset.printCalled = "true";
    };
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: /harborlight hotel/i })).toBeVisible();
  await expect(page.getByText(/synthetic sample data/i)).toBeVisible();
  await expect(page.getByTestId("recommendation-card")).toHaveCount(6);
  await expect(page.getByText(/loose stair handrail/i).first()).toBeVisible();

  await page.getByRole("button", { name: /view evidence/i }).first().click();
  const evidence = page.getByRole("dialog");
  await expect(evidence).toBeVisible();
  await expect(evidence).toContainText(/review|evidence/i);
  await page.keyboard.press("Escape");
  await expect(evidence).toBeHidden();

  const budget = page.getByRole("spinbutton", { name: /renovation budget/i });
  await budget.fill("20000");
  await budget.press("Enter");
  await expect(page.getByTestId("planned-spend")).toContainText("$18,000");

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /export plan/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/renovate.*\.csv$/i);

  await page.getByRole("button", { name: /print plan/i }).click();
  await expect(page.locator("html")).toHaveAttribute("data-print-called", "true");

  expect(forbiddenRequests).toEqual([]);
  expect(browserErrors).toEqual([]);
});

test("mobile layout keeps the main decision flow usable", async ({ page }) => {
  const browserErrors = captureBrowserErrors(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /harborlight hotel/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /import data/i })).toBeVisible();

  const firstRecommendation = page.getByTestId("recommendation-card").first();
  await firstRecommendation.getByRole("button", { name: /view evidence/i }).click();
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
  await expect(page.getByRole("dialog", { name: /import|analyze/i })).toBeVisible();
});
