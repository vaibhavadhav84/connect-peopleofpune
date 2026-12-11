import { checkSocialBrowser } from "./check-social-browser.mjs";
import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

export async function checkMemberBrowser(origin, auth) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  async function requestCode(email) {
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Send code", exact: true }).click();
    await expect(page.getByLabel("Verification code")).toBeVisible();
    const code = auth.codeFor(email);
    assert.ok(code);
    return code;
  }
  async function verifyCode(code) {
    await page.getByLabel("Verification code").fill(code);
    await page.getByRole("button", { name: "Verify code", exact: true }).click();
  }
  try {
    await page.goto(`${origin}/account`);
    const code = await requestCode("walking-member@example.test");
    await verifyCode("000000");
    await expect(page.getByRole("alert")).toBeVisible();
    await verifyCode(code);
    await page.getByLabel("Display name").fill("Monsoon Walker");
    await page.getByLabel("Headline").fill("Designing in Hinjewadi");
    await page.getByRole("radio", { name: /monsoon/i }).check();
    await page.getByLabel("List me in the people directory").check();
    await page.getByRole("button", { name: "Create profile", exact: true }).click();
    await expect(page.getByRole("button", { name: "Save changes", exact: true })).toBeVisible();
    await page.getByRole("button", {name:"People directory"}).click();
    await page.getByLabel("Search by name or headline").fill("reader");
    await page.getByRole("button", {name:"Search people"}).click();
    await page.getByText("Reader", {exact:true}).click();
    await expect(page.getByRole("img",{name:"banyan avatar"})).toBeVisible();
    await page.getByLabel("Search by name or headline").fill("Nobody matches");
    await page.getByRole("button", {name:"Search people"}).click();
    await expect(page.getByText("No matching members.")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Display name")).toHaveValue("Monsoon Walker");
    await expect(page.getByRole("radio", { name: /monsoon/i })).toBeChecked();
    await expect.poll(auth.refreshCount).toBeGreaterThan(0);
    await page.getByLabel("Headline").fill("Building community");
    await page.getByLabel("List me in the people directory").uncheck();
    await page.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect(page.getByText("Profile saved.", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Headline")).toHaveValue("Building community");
    await expect(page.getByLabel("List me in the people directory")).not.toBeChecked();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByLabel("Email address")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Email address")).toBeVisible();
    await verifyCode(await requestCode("second-member@example.test"));
    await expect(page.getByRole("button", { name: "Create profile", exact: true })).toBeVisible();
    await expect(page.getByLabel("Display name")).toHaveValue("");
    await expect(page.getByLabel("Headline")).toHaveValue("");
    await expect(page.getByLabel("List me in the people directory")).not.toBeChecked();
    // A failed provider logout must also clear the persisted tab session.
    await page.route("**/auth/v1/logout**", (route) => route.fulfill({
      status: 400, contentType: "application/json", body: JSON.stringify({ message: "Unavailable" }),
    }));
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByLabel("Email address")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Email address")).toBeVisible();
    await checkSocialBrowser(browser,origin,auth);
    console.log("Passed browser OTP, refresh, avatar selection, persistent edit, sign-out and account switching.");
  } finally {
    await browser.close();
  }
}
