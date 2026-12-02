import { expect, test } from "@playwright/test";

test("marketing page loads with the product promise", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /know when it breaks/i })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start monitoring" })).toHaveAttribute("href", "/dashboard");
});

test("unauthenticated dashboard access redirects to login", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
});

test("registration form renders required account fields", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Workspace name" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
});
