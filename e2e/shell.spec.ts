import { expect, test } from "@playwright/test";

test("opens on the home screen and enters a board shell", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Recent" })).toBeVisible();
  await expect(page).toHaveTitle("Whimsy");
  await expect(page.locator(".brand")).toHaveText("Whimsy");
  await page.getByRole("button", { name: "New board" }).click();
  await expect(page.getByRole("navigation", { name: "Tools" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Zoom" })).toBeVisible();
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect(page.getByRole("heading", { name: "Recent" })).toBeVisible();
});

test("makes no network request outside the app origin", async ({ page }) => {
  const external: string[] = [];
  await page.goto("/");
  const origin = new URL(page.url()).origin;
  page.on("request", (r) => {
    if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) external.push(r.url());
  });
  await page.getByRole("button", { name: "New board" }).click();
  await page.waitForLoadState("networkidle");
  expect(external).toEqual([]);
});
