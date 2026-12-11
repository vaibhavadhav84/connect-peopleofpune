import { expect } from "@playwright/test";
export async function checkSocialBrowser(browser, origin, auth) {
  const contexts = await Promise.all([browser.newContext(), browser.newContext()]);
  try {
    const [first, second] = await Promise.all(
      contexts.map(async (ctx, i) => {
        await ctx.addInitScript(()=>{
          const get=HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext=function(kind,...args){return String(kind).startsWith("webgl")?null:get.call(this,kind,...args);};
        });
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
    await first.getByRole("button",{name:"Report message"}).click();
    await first.getByLabel("Report details").fill("Review this message.");
    await first.getByRole("button",{name:"Submit report"}).click();
    await expect(first.getByText(/Report received/)).toBeVisible();
    const blockResult=first.waitForResponse(r=>r.request().method()==="PUT" && r.url().includes("/me/blocks/"));
    await first.getByRole("button",{name:"Block member",exact:true}).click();
    expect((await blockResult).status()).toBe(204);
    await expect(second.getByLabel("Private messages")).toHaveCount(0, { timeout: 20000 });
    await first.getByRole("button",{name:"Member safety"}).click();
    await first.getByRole("button",{name:"Unblock member"}).click();
    await expect(first.getByText("No blocked members on this page.")).toBeVisible();
    const moderator=await browser.newContext();
    try{
      const email="staff-safety@example.test",code=auth.enrollFixtureFactor(email);
      const page=await moderator.newPage();page.setDefaultTimeout(12000);
      await page.goto(origin+"/account");
      await page.getByLabel("Email address").fill(email);
      await page.getByRole("button",{name:"Send code",exact:true}).click();
      await expect(page.getByLabel("Verification code")).toBeVisible();
      await page.getByLabel("Verification code").fill(auth.codeFor(email));
      await page.getByRole("button",{name:"Verify code",exact:true}).click();
      await page.getByRole("button",{name:"Member safety"}).click();
      await page.getByRole("button",{name:"Moderator review"}).click();
      await page.getByLabel("Moderator authenticator code").fill(code);
      await page.getByRole("button",{name:"Verify moderator session"}).click();
      await page.getByRole("button",{name:/^harassment ·/}).click();
      await expect(page.getByText("See you at the tea stall",{exact:true})).toBeVisible();
      await page.getByLabel("Reason",{exact:true}).fill("Reviewed the reported message.");
      await page.getByRole("button",{name:"Resolve case"}).click();
      await expect(page.getByText("dismiss · Reviewed the reported message.")).toBeVisible();
    }finally{await moderator.close();}
    console.log("Passed member block/report without WebGL and moderator fixture MFA review.");
    console.log("Passed two-browser requests, acceptance, private replies and thread closure.");
  } finally {
    await Promise.all(contexts.map((ctx) => ctx.close()));
  }
}
