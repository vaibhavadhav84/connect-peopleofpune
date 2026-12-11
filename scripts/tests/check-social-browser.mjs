import { expect } from "@playwright/test";
export async function checkSocialBrowser(browser, origin, auth) {
  const contexts = await Promise.all([browser.newContext(), browser.newContext()]);
  try {
    const [first, second] = await Promise.all(
      contexts.map(async (ctx, i) => {
        const page = await ctx.newPage();
        page.setDefaultTimeout(12000);
        const name = i ? "Second neighbour" : "First neighbour",
          email = `chat-browser-${i}@example.test`;
        await page.goto(origin + "/account");
        await page.getByLabel("Email address").fill(email);
        await page.getByRole("button", { name: "Send code", exact: true }).click();
        await expect(page.getByLabel("Verification code")).toBeVisible();
        await page.getByLabel("Verification code").fill(auth.codeFor(email));
        await page.getByRole("button", { name: "Verify code", exact: true }).click();
        await page.getByLabel("Display name").fill(name);
        await page.getByLabel("List me in the people directory").check();
        await page.getByRole("button", { name: "Create profile" }).click();
        await expect(page.getByRole("button", { name: "Connections and messages" })).toBeVisible();
        return page;
      }),
    );
    await second.getByRole("button", { name: "Connections and messages" }).click();
    await first.getByRole("button", { name: "People directory" }).click();
    await first.getByText("Second neighbour", { exact: true }).click();
    await first.getByRole("button", { name: "Send connection request" }).click();
    await second.getByRole("button", { name: "First neighbour · Received" }).click({ timeout: 20000 });
    await second.getByRole("button", { name: "Accept request" }).click();
    await second.getByLabel("Message", { exact: true }).fill("See you at the tea stall");
    await second.getByRole("button", { name: "Send message" }).click();
    await first.getByRole("button", { name: "People directory" }).click();
    await first.getByRole("button", { name: "Connections and messages" }).click();
    await first.getByRole("button", { name: "Second neighbour · Connected" }).click();
    await expect(first.getByText("See you at the tea stall", { exact: false })).toBeVisible();
    await first.getByLabel("Message", { exact: true }).fill("On my way");
    await first.getByRole("button", { name: "Send message" }).click();
    await expect(second.getByText("On my way", { exact: false })).toBeVisible({ timeout: 20000 });
    await first.getByRole("button", { name: "Disconnect", exact: true }).click();
    await expect(second.getByLabel("Private messages")).toHaveCount(0, { timeout: 20000 });
    console.log("Passed two-browser requests, acceptance, private replies and thread closure.");
  } finally {
    await Promise.all(contexts.map((ctx) => ctx.close()));
  }
}
