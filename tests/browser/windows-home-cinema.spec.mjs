import fs from "node:fs";
import { test, expect } from "@playwright/test";

const art = process.env.VEGA_HOME_PREVIEW_ART;
const poster = process.env.VEGA_HOME_PREVIEW_POSTER;
const titles = ["The Morning Show", "12 12 12", "Stick"];
const features = titles.map((title, index) => ({
  title, link: "https://fixture.vega.example/screen-" + index,
  image: "/vega-home-feature.svg?slide="+index, type: "series",
}));
const catalog = [{ title: "Featured", filter: "featured", Posts: features }];
const vectorArt = '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs><linearGradient id="g"><stop stop-color="#396092"/><stop offset="1" stop-color="#161e36"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/><circle cx="980" cy="420" r="280" fill="#526b89"/></svg>';

test.use({viewport:{width:1440,height:920},userAgent:"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36"});
test.beforeEach(async ({page}) => {
  await page.route("**/vega-home-feature.svg?slide=*", route => route.fulfill(art ?
    {contentType:"image/jpeg", body:fs.readFileSync(art)} : {contentType:"image/svg+xml", body:vectorArt}));
  await page.route("**/vega-home-poster.svg", route => route.fulfill(poster ?
    {contentType:"image/jpeg", body:fs.readFileSync(poster)} : {contentType:"image/svg+xml", body:vectorArt}));
});
async function seed(page, native) {
  await page.addInitScript(({catalog,native})=>{
    const provider={value:"fullhero",display_name:"VEGA",version:"1.0.0",type:"global",installed:true,disabled:false,icon:"",source:{author:"fixture",url:"https://fixture.vega.example"}};
    localStorage.setItem("installedProviders",JSON.stringify([provider]));
    localStorage.setItem("providerModules",JSON.stringify([{value:"fullhero",sourceAuthor:"fixture",version:"1.0.0",cachedAt:Date.now(),modules:{catalog:"exports.catalog=[];",posts:"exports.getPosts=async()=>[];",meta:"exports.getMeta=async()=>({synopsis:'Behind the headlines, the rivalry is just getting started.'});"}}]));
    localStorage.setItem("content-storage",JSON.stringify({state:{provider,activeExtensionProvider:provider},version:0}));
    localStorage.setItem("cache_homeDatafullhero",JSON.stringify(catalog));
    localStorage.setItem("tvModeEnabled","false");
    localStorage.setItem("device-local-content-v1",JSON.stringify([{
      id:"fixture-local", name:"12 12 12", folderUri:"/fixture", rootUri:"/fixture", useMetadataTitles:true,
      metadata:{imdbId:"tt123456",type:"series",title:"12 12 12",poster:"/vega-home-poster.svg"},
      episodes:[{name:"Episode 1",uri:"/fixture/episode.mkv",folder:"Season 1",season:1,episode:1}],
      playback:{episodeUri:"/fixture/episode.mkv",position:120,duration:3540,updatedAt:Date.now()}
    }]));
    if(native){
      let n=0;
      window.__TAURI_INTERNALS__={
        metadata:{currentWindow:{label:"main"},currentWebview:{label:"main"}},
        transformCallback:()=>++n, unregisterCallback:()=>{}, convertFileSrc:()=>"", invoke:async cmd=>{
          if(cmd==="plugin:event|listen") return ++n;
          if(/list/i.test(cmd)) return [];
          return null;
        }
      };
      window.__TAURI_EVENT_PLUGIN_INTERNALS__={unregisterListener:()=>{}};
    }
  },{catalog,native});
}

test("Windows Home fills the right pane with one navigable carousel", async ({page})=>{
  await seed(page,true);
  await page.goto("/");
  const pane=page.locator(".layout-home-cinema");
  const hero=page.getByRole("region",{name:"Featured titles"});
  await expect(hero.getByRole("heading")).toBeVisible();
  await expect.poll(()=>pane.evaluate(element=>getComputedStyle(element).getPropertyValue("--vega-content-pane").trim())).toBe("#0c0d0f");
  await expect(hero.locator(".hero-vignette").last()).toHaveCSS("background-image",/linear-gradient\(to left, rgb\(12, 13, 15\)/);
  await expect(page.locator(".feature-preview")).toHaveCount(0);
  await expect(hero.locator(".hero-poster")).toHaveCount(0);
  const sameWidth=await hero.evaluate(element=>{
    const pane=element.closest(".layout-content");
    const a=element.getBoundingClientRect(),b=pane.getBoundingClientRect();
    return Math.abs(a.left-b.left)<=1 && Math.abs(a.right-(b.left+pane.clientWidth*(b.width/pane.offsetWidth)))<=3;
  });
  expect(sameWidth).toBe(true);
  const morning=hero.getByRole("button",{name:"Show The Morning Show"});
  await morning.click();
  await expect(hero.getByRole("heading",{name:"The Morning Show",exact:true})).toBeVisible();
  await page.mouse.move(0,0);
  if(process.env.VEGA_HOME_PREVIEW_DIR){
    await page.screenshot({path:process.env.VEGA_HOME_PREVIEW_DIR+"/actual-home.png",animations:"disabled"});
  }
  const save = hero.getByRole("button",{name:"Save to Library",exact:true});
  await save.click();
  await expect(page.locator('[data-slot="toast-title"]').filter({hasText:"Saved to Library"})).toBeVisible();
  await expect(hero.getByRole("button",{name:"Saved to Library",exact:true})).toBeDisabled();
  const saved = await page.evaluate(()=>JSON.parse(localStorage.getItem("watchlist") || "[]"));
  expect(saved).toEqual([expect.objectContaining({title:"The Morning Show",provider:"fullhero",link:"https://fixture.vega.example/screen-0"})]);
  const prior=await hero.getByRole("heading").innerText();
  const next=hero.getByRole("button",{name:"Next featured title"});
  await next.click();
  await expect(hero.getByRole("heading")).not.toHaveText(prior);
  await expect(hero.getByRole("button",{name:"Save to Library",exact:true})).toBeEnabled();
  await next.press("ArrowLeft");
  await expect(hero.getByRole("heading")).toHaveText(prior);
  await expect(hero.getByRole("button",{name:"Saved to Library",exact:true})).toBeDisabled();
  await page.getByRole("navigation",{name:"Main navigation"}).getByRole("button",{name:"Library",exact:true}).click();
  await expect(page.getByRole("button",{name:"Open The Morning Show",exact:true})).toBeVisible();
  await page.getByRole("navigation",{name:"Main navigation"}).getByRole("button",{name:"Downloads",exact:true}).click();
  await expect(page.locator(".layout-home-cinema")).toHaveCount(0);
  await expect(page.getByRole("heading",{name:"Recently Added"})).toBeVisible();
});

test("Windows Home accepts mouse drags in both directions and ignores clicks and vertical drags", async ({page}) => {
  await seed(page, true);
  await page.goto("/");
  const hero = page.getByRole("region", {name: "Featured titles"});
  const current = hero.getByRole("heading");
  const dots = hero.locator(".hero-dot");
  await expect(dots).toHaveCount(3);
  const labels = await dots.evaluateAll(nodes => nodes.map(node => node.getAttribute("aria-label").slice(5)));
  const start = labels.indexOf("The Morning Show");
  const nextTitle = labels[(start + 1) % labels.length];
  const previousTitle = labels[(start - 1 + labels.length) % labels.length];
  await hero.getByRole("button", {name: "Show The Morning Show"}).click();
  const box = await hero.boundingBox();
  const x = box.x + box.width * 0.6;
  const y = box.y + box.height * 0.3;
  const drag = async (dx, dy) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, {steps: 10});
    await page.mouse.up();
  };

  await drag(-180, 8);
  await expect(current).toHaveText(nextTitle);
  await drag(180, 5);
  await expect(current).toHaveText("The Morning Show");
  await drag(180, 0);
  await expect(current).toHaveText(previousTitle);
  await page.mouse.click(x, y);
  await drag(-12, 2);
  await drag(-18, 125);
  await expect(current).toHaveText(previousTitle);
  await hero.getByRole("button", {name: "Save to Library", exact: true}).click();
  await expect(hero.getByRole("button", {name: "Saved to Library", exact: true})).toBeDisabled();
  await expect(current).toHaveText(previousTitle);
});

test.describe("Windows touchscreen", () => {
  test.use({hasTouch: true});

  test("one and two-finger swipes move the Windows carousel in both directions", async ({page}) => {
    await seed(page, true);
    await page.goto("/");
    const hero = page.getByRole("region", {name: "Featured titles"});
    const dots = hero.locator(".hero-dot");
    await expect(dots).toHaveCount(3);
    const labels = await dots.evaluateAll(nodes => nodes.map(node => node.getAttribute("aria-label").slice(5)));
    const start = labels.indexOf("The Morning Show");
    const nextTitle = labels[(start + 1) % labels.length];
    await hero.getByRole("button", {name: "Show The Morning Show"}).click();
    await expect(hero).toHaveCSS("touch-action", "pan-y pinch-zoom");
    const box = await hero.boundingBox();
    const x = Math.round(box.x + box.width * 0.65);
    const y = Math.round(box.y + box.height * 0.32);
    const touch = await page.context().newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: [{x,y}]});
    for (const dx of [30, 70, 120, 170]) {
      await touch.send("Input.dispatchTouchEvent", {type: "touchMove", touchPoints: [{x: x - dx, y}]});
    }
    await touch.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
    await expect(hero.getByRole("heading")).toHaveText(nextTitle);
    for (const direction of [1, -1]) {
      const points = dx => [0, 1].map(id => ({id, x: x + dx * direction, y: y + id * 65}));
      await touch.send("Input.dispatchTouchEvent", {type:"touchStart", touchPoints:points(0)});
      for (const dx of [30, 70, 120, 170]) {
        await touch.send("Input.dispatchTouchEvent", {type:"touchMove", touchPoints:points(dx)});
      }
      await touch.send("Input.dispatchTouchEvent", {type:"touchEnd", touchPoints:[]});
      await expect(hero.getByRole("heading")).toHaveText(direction === 1 ? "The Morning Show" : nextTitle);
      await expect(hero).toHaveAttribute("data-slide-direction", direction === 1 ? "right" : "left");
    }
    await touch.detach();
  });
});

test("desktop browser shares Windows carousel and keeps compact Home on narrow screens", async ({page})=>{
  await seed(page,false);
  await page.goto("/");
  await expect(page.getByRole("region",{name:"Featured titles"})).toBeVisible();
  await expect(page.locator(".layout-home-cinema")).toBeVisible();
  const next=page.getByRole("button",{name:"Next featured title"});
  await expect(next).toBeVisible();
  const heading=page.getByRole("region",{name:"Featured titles"}).getByRole("heading");
  const initial=await heading.innerText();
  if(process.env.VEGA_HOME_PREVIEW_DIR) await page.screenshot({path:process.env.VEGA_HOME_PREVIEW_DIR+"/web-home.png",animations:"disabled"});
  await next.click();
  await expect(heading).not.toHaveText(initial);
  await page.setViewportSize({width:390,height:800});
  await expect(page.locator(".layout-home-cinema")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Next featured title"})).toHaveCount(0);
});

for (const native of [true, false]) {
  test(`${native ? "Windows" : "Web"} trackpad moves once per horizontal swipe and leaves vertical scroll alone`, async ({page}) => {
    await seed(page, native);
    await page.goto("/");
    const hero = page.getByRole("region", {name:"Featured titles"});
    const dots = hero.locator(".hero-dot");
    await expect(dots).toHaveCount(3);
    await hero.hover();
    await hero.evaluate(node => {
      node.addEventListener("animationstart", event => {
        if (event.animationName !== "hero-enter") return;
        const animation = event.target.getAnimations().find(a => a.animationName === "hero-enter");
        node.dataset.entryTransform = animation?.effect.getKeyframes()[0].transform;
      });
    });
    const active = () => dots.evaluateAll(nodes => nodes.findIndex(node => node.hasAttribute("aria-current")));
    const start = await active();
    for (const dx of [20, 30, 30, 82, 60, 24]) await page.mouse.wheel(dx, 1);
    await expect.poll(active).toBe((start + 1) % 3);
    await expect(hero).toHaveAttribute("data-entry-transform", "translateX(100%)");
    await page.mouse.wheel(-120, 0);
    await expect.poll(active).toBe(start);
    await expect(hero).toHaveAttribute("data-entry-transform", "translateX(-100%)");
    await page.mouse.wheel(8, 180);
    await expect.poll(() => page.locator(".layout-content").evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    expect(await active()).toBe(start);
  });

  test(`${native ? "Windows" : "Web"} Home and Settings share one panel with Transparency on and off`, async ({page}) => {
    await seed(page, native);
    await page.goto("/");
    const pane = page.locator(".layout-content");
    const nav = page.getByRole("navigation", {name:"Main navigation"});
    const panelPaint = () => pane.evaluate(el => getComputedStyle(el).background);
    await expect(page.locator(".hero-track")).toBeVisible();
    await expect(pane).toHaveCSS("background-image", /linear-gradient/);
    const tinted = await panelPaint();
    await nav.getByRole("button", {name:"Settings", exact:true}).click();
    const transparency = page.getByRole("switch", {name:"Transparency", exact:true});
    await expect(transparency).toBeChecked();
    expect(await panelPaint()).toBe(tinted);
    await transparency.press("Space");
    await expect(pane).toHaveCSS("background-color", "rgb(12, 13, 15)");
    const solid = await panelPaint();
    await nav.getByRole("button", {name:"Home", exact:true}).click();
    await expect(page.locator(".hero-track")).toBeVisible();
    expect(await panelPaint()).toBe(solid);
  });
}

test("Transparency responds live to warm and cool Home artwork, then goes solid when off", async ({page})=>{
  const colors=["#325FD7","#C85235","#398B6F"];
  await page.route("**/vega-home-feature.svg?slide=*",route=>{
    const index=Number(new URL(route.request().url()).searchParams.get("slide"));
    return route.fulfill({contentType:"image/svg+xml",body:`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="${colors[index]}"/></svg>`});
  });
  await seed(page,true);
  await page.goto("/");
  const carousel=page.getByRole("region",{name:"Featured titles"});
  const layout=page.locator(".layout-root");
  const pane=page.locator(".layout-content");
  const accent=()=>layout.evaluate(node=>node.style.getPropertyValue("--vega-hero-accent"));
  const paint=()=>layout.evaluate(node=>getComputedStyle(node).backgroundImage);
  const tabs=page.getByRole("navigation",{name:"Main navigation"});
  await expect(carousel.locator(".hero-dot")).toHaveCount(3);
  await carousel.getByRole("button",{name:"Show The Morning Show",exact:true}).click();
  await expect(carousel.getByRole("heading")).toHaveText("The Morning Show");
  await expect.poll(accent).toBe(colors[0]);
  const cool=await paint();
  await expect(layout).toHaveCSS("background-image",/radial-gradient/);
  await expect(pane).toHaveCSS("background-color","rgba(0, 0, 0, 0)");
  if(process.env.VEGA_AMBIENCE_CAPTURE_DIR) await page.screenshot({path:process.env.VEGA_AMBIENCE_CAPTURE_DIR+"/cool-live.png",animations:"disabled"});
  await carousel.getByRole("button",{name:"Show 12 12 12",exact:true}).press("Enter");
  await expect(carousel.getByRole("heading")).toHaveText("12 12 12");
  await expect.poll(accent).toBe(colors[1]);
  await expect.poll(paint).not.toBe(cool);
  if(process.env.VEGA_AMBIENCE_CAPTURE_DIR) await page.screenshot({path:process.env.VEGA_AMBIENCE_CAPTURE_DIR+"/warm-live.png",animations:"disabled"});
  await tabs.getByRole("button",{name:"Settings",exact:true}).click();
  await expect.poll(accent).toBe(colors[1]);
  const transparency=page.getByRole("switch",{name:"Transparency",exact:true});
  await expect(transparency).toBeChecked();
  await transparency.focus();
  await page.keyboard.press("Space");
  await expect(transparency).not.toBeChecked();
  await expect(pane).toHaveCSS("background-image","none");
  await expect.poll(()=>pane.evaluate(element=>getComputedStyle(element).getPropertyValue("--vega-content-pane").trim())).toBe("#0c0d0f");
  if(process.env.VEGA_AMBIENCE_CAPTURE_DIR) await page.screenshot({path:process.env.VEGA_AMBIENCE_CAPTURE_DIR+"/off-live.png",animations:"disabled"});
  await page.keyboard.press("Space");
  await expect(transparency).toBeChecked();
  await expect(layout).toHaveCSS("background-image",/radial-gradient/);
  await expect(pane).toHaveCSS("background-color","rgba(0, 0, 0, 0)");
  await expect.poll(accent).toBe(colors[1]);
});
