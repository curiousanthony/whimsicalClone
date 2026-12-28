import { expect, test, type Page } from "@playwright/test";

const pill = (page: Page) => page.getByTestId("version-pill");
const banner = (page: Page) => page.getByTestId("update-banner");
const status = (page: Page) => page.getByTestId("update-status");

async function home(page: Page, query = "") {
  await page.goto("/" + query);
  await page.waitForFunction(() => !!window.__wclib);
}

test("web build without the updater shows no version pill", async ({ page }) => {
  await home(page);
  await expect(page.getByRole("button", { name: "New board" })).toBeVisible();
  await expect(pill(page)).toHaveCount(0);
  await expect(banner(page)).toHaveCount(0);
});

test("startup check finds an update and shows the banner; dismiss hides it", async ({ page }) => {
  await home(page, "?updaterMock=available");
  await expect(pill(page)).toContainText("v0.1.3");
  await expect(banner(page)).toHaveAttribute("data-phase", "available", { timeout: 10_000 });
  await expect(banner(page)).toContainText("Update available (v0.1.7)");
  await expect(banner(page).getByRole("button", { name: "Update & restart" })).toBeVisible();
  await page.getByRole("button", { name: "Dismiss update" }).click();
  await expect(banner(page)).toHaveCount(0);
  // the sidebar still says an update is available, and clicking it brings the banner back
  await expect(pill(page)).toContainText("Update available");
  await pill(page).getByRole("button").click();
  await expect(banner(page)).toBeVisible();
});

test("manual check: checking, then up to date", async ({ page }) => {
  await home(page, "?updaterMock=uptodate");
  await pill(page).getByRole("button", { name: "Check for updates" }).click();
  await expect(status(page)).toHaveAttribute("data-phase", "checking");
  await expect(status(page)).toContainText("Checking for updates…");
  await expect(status(page)).toHaveAttribute("data-phase", "upToDate");
  await expect(status(page)).toContainText("You're up to date");
  await expect(pill(page)).toContainText("You're up to date");
  await expect(banner(page)).toHaveCount(0);
});

test("manual check while offline reports it without blocking the app", async ({ page }) => {
  await home(page, "?updaterMock=offline");
  // background check fails silently
  await page.waitForTimeout(5200);
  await expect(status(page)).toHaveCount(0);
  await expect(pill(page)).toHaveAttribute("data-phase", "idle");
  await pill(page).getByRole("button").click();
  await expect(status(page)).toHaveAttribute("data-phase", "error");
  await expect(status(page)).toContainText("Couldn't check for updates");
  // still usable
  await page.getByRole("button", { name: "New board" }).click();
  await expect(page.getByTestId("board-canvas")).toBeVisible();
});

test("Update & restart downloads with progress, then restarts", async ({ page }) => {
  await home(page, "?updaterMock=available");
  await expect(banner(page)).toHaveAttribute("data-phase", "available", { timeout: 10_000 });
  await banner(page).getByRole("button", { name: "Update & restart" }).click();
  await expect(banner(page)).toHaveAttribute("data-phase", "downloading");
  const bar = banner(page).getByRole("progressbar", { name: "Download progress" });
  await expect(bar).toBeVisible();
  await expect
    .poll(async () => Number(await bar.getAttribute("aria-valuenow")), { timeout: 5000 })
    .toBeGreaterThan(0);
  await expect(banner(page)).toHaveAttribute("data-phase", "restarting", { timeout: 10_000 });
  await expect(banner(page)).toContainText("Restarting…");
});

test("a download failure returns to the banner with Try again", async ({ page }) => {
  await home(page, "?updaterMock=download-error");
  await expect(banner(page)).toHaveAttribute("data-phase", "available", { timeout: 10_000 });
  await banner(page).getByRole("button", { name: "Update & restart" }).click();
  await expect(banner(page)).toHaveAttribute("data-phase", "available", { timeout: 10_000 });
  await expect(banner(page)).toContainText("Couldn't reach the update server");
  await expect(banner(page).getByRole("button", { name: "Try again" })).toBeVisible();
});

test("on a board, ⌘K › Check for updates shows the banner under the title bar", async ({ page }) => {
  await home(page, "?updaterMock=uptodate");
  await page.getByRole("button", { name: "New board" }).click();
  await expect(page.getByTestId("board-canvas")).toBeVisible();
  await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
  const menu = page.getByRole("dialog", { name: "Command menu" });
  await expect(menu).toBeVisible();
  await menu.getByRole("combobox").fill("check for updates");
  await expect(menu.getByRole("option", { name: "Check for updates" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(status(page)).toContainText("You're up to date");
});
