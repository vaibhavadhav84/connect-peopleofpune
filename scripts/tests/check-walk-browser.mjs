import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

export async function checkWalkBrowser(origin, auth) {
  let ready=0;
  let release;
  const bothReady=new Promise(resolve=>{release=resolve;});
  async function atSpawn(){
    if(++ready===2)release();
    let timeout;
    try {
      await Promise.race([bothReady,new Promise((_,reject)=>{
        timeout=setTimeout(()=>reject(new Error("Second walker did not reach spawn")),45000);
      })]);
    } finally {clearTimeout(timeout);}
  }
  await Promise.all([false,true].map(async touch=>{
    const browser=await chromium.launch({ executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
      args:["--enable-unsafe-swiftshader"] });
    try {
      const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1440,height:900},
        isMobile:touch,hasTouch:touch,reducedMotion:"reduce"});
      await walkRoute(context,origin,auth,touch,atSpawn);
    } finally {await browser.close();}
  }));
}

async function walkRoute(context, origin, auth, touch, atSpawn) {
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error(error.message));
  const cdp = await context.newCDPSession(page);
  const url = `${origin}/hinjewadi`;
  const enter = page.getByRole("button", {name:"Enter 3D walk"});
  const location = page.locator(".walk-location");
  await page.addInitScript(() => {
    const hook = new EventTarget();
    window.__THREE_DEVTOOLS__ = hook;
    hook.addEventListener("observe", ({detail:scene}) => {
      if (!scene.isScene) return;
      scene.onAfterRender = (renderer, _scene, camera) => {
        const peer = scene.children.find(node=>node.name.startsWith("member-"));
        if (!peer) return;
        const pos = peer.position.clone();
        pos.y += .4;
        pos.project(camera);
        const box = renderer.domElement.getBoundingClientRect();
        window.peerPoint = {x:box.left+(pos.x+1)*box.width/2,y:box.top+(1-pos.y)*box.height/2};
      };
    });
  });
  await page.goto(url);
  await enter.click();
  await expect(page.getByText("Sign in and complete your profile to enter the walk.")).toBeVisible();
  if(touch) await page.getByRole("link",{name:"Member account"}).click();
  else {
    await page.goto(origin);
    await page.getByRole("button",{name:"Log in",exact:true}).click();
    const login=page.getByRole("dialog",{name:"Member login"});
    await expect(login.getByRole("button",{name:"Continue with Google"})).toBeVisible();
    await login.getByRole("button",{name:"Continue with email"}).click();
  }
  const email = `walk-${touch ? "touch" : "keys"}@example.test`;
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button",{name:"Send code",exact:true}).click();
  await expect(page.getByLabel("Verification code")).toBeVisible();
  await page.getByLabel("Verification code").fill(auth.codeFor(email));
  await page.getByRole("button",{name:"Verify code",exact:true}).click();
  await expect(page.getByRole("button",{name:"Create profile"})).toBeVisible();
  await page.goto(url);
  await enter.click();
  await expect(page.getByText("Complete your member profile to enter the walk.")).toBeVisible();
  await page.getByRole("link",{name:"Member account"}).click();
  await page.getByLabel("Display name").fill("Promenade Walker");
  await page.getByRole("button",{name:"Create profile"}).click();
  await expect(page.getByRole("link",{name:"Explore Hinjewadi"})).toBeVisible();

  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", {cacheDisabled:true});
  await cdp.send("Network.emulateNetworkConditions", {
    offline:false,latency:80,downloadThroughput:1_250_000,uploadThroughput:1_250_000,
  });
  await page.goto(url);
  await enter.click();
  await expect(location).toHaveText("Promenade",{timeout:45000});
  const entryMs = await page.evaluate(() => Math.round(performance.now()));
  const transfer = await page.evaluate(() => performance.getEntriesByType("resource")
    .reduce((sum, resource) => sum + resource.encodedBodySize, 0));
  await page.evaluate(() => {
    window.walkFrameTimes = [];
    let last = performance.now();
    function sample(time) {
      window.walkFrameTimes.push(time-last);
      last=time;
      if (window.walkFrameTimes.length<1000) requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  await atSpawn();
  await expect(page.getByLabel("Other walkers")).toContainText("Promenade");
  const stage = page.getByRole("application",{name:"Hinjewadi walking controls"});
  await stage.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>window.peerPoint);
  const point = await page.evaluate(()=>window.peerPoint);
  if(touch) await page.touchscreen.tap(point.x,point.y);
  else {
    await expect(page.getByRole("button",{name:"E View profile"})).toBeVisible();
    await stage.press("e");
  }
  const card = page.getByRole("dialog",{name:"Walker profile"});
  await expect(card.getByRole("heading",{name:"Promenade Walker"})).toBeVisible();
  await card.getByRole("button",{name:"Back to walk"}).click();
  await expect(card).toHaveCount(0);
  if (touch) {
    const pad = page.getByRole("group",{name:"Touch movement pad"});
    const box = await pad.boundingBox();
    assert.ok(box);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:box.x+box.width/2,y:box.y+10}]});
  } else {
    await stage.focus();
    await page.keyboard.down("w");
  }
  for (const mark of ["Campus gate","Tea stall","Transit stop"]) {
    await expect(location).toHaveText(mark,{timeout:20000});
    if(mark==="Tea stall")await expect(page.getByLabel("Other walkers")).toContainText("Tea stall",{timeout:5000});
  }
  if (touch) await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  else await page.keyboard.up("w");
  const p95 = await page.evaluate(() => {
    const values = window.walkFrameTimes.filter((v) => v>0).sort((a,b) => a-b);
    return Math.round(values[Math.ceil(.95*values.length)-1]*10)/10;
  });
  console.log(JSON.stringify({input:touch?"touch emulation":"keyboard", chromium:context.browser().version(),
    coldEntryMs:entryMs,resourceBodyBytes:transfer,frameIntervalP95Ms:p95}));
  await page.getByRole("button",{name:"Leave walk"}).click();
  await expect(enter).toBeFocused();
  await enter.click();
  await expect(location).toHaveText("Promenade",{timeout:30000});
  await page.locator(".walk-stage canvas").evaluate((canvas) => canvas.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext());
  await expect(page.getByText(/The 3D view is unavailable/)).toBeVisible();
  await expect(page.getByRole("heading",{name:"Landmark guide"})).toBeVisible();

  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
      return kind === "webgl2" ? null : getContext.call(this,kind,...args);
    };
  });
  await page.reload();
  await enter.click();
  await expect(page.getByText(/The 3D view is unavailable/)).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByRole("link",{name:"Member account"}).click();
  await expect(page.getByLabel("Display name")).toHaveValue("Promenade Walker");
}
