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

for (const native of [true, false]) {
  test(`${native ? "Windows" : "Web"} Home and Library offer the same movie download options`, async ({page}) => {
    await seed(page, native);
    await page.addInitScript(() => {
      const modules = JSON.parse(localStorage.providerModules);
      modules[0].modules.meta = `exports.getMeta=async()=>({
        title:"Fixture movie", type:"movie", quickDownload:true,
        image:"/vega-home-feature.svg?slide=0",
        linkList:[{title:"Original Audio",directLinks:[{title:"Play",link:"https://fixture.vega.example/play"}]}]
      })`;
      modules[0].modules.stream = `exports.getStream=async()=>[{
        server:"Demo",quality:"720p",link:"https://fixture.vega.example/example.mp4",type:"mp4",
        subtitles:["en","hi"].map(language=>({language,title:language,uri:"https://fixture.vega.example/"+language+".vtt"}))
      }]`;
      localStorage.providerModules = JSON.stringify(modules);
    });
    await page.goto("/");
    const hero = page.getByRole("region", {name:"Featured titles"});
    await hero.getByRole("button", {name:"Save to Library", exact:true}).click();
    await hero.locator(".btn-play").click();
    for (const fromLibrary of [false, true]) {
      if (fromLibrary) {
        await page.getByRole("navigation").getByRole("button", {name:"Library", exact:true}).click();
        await page.getByRole("button", {name:"Open Fixture movie", exact:true}).click();
      }
      await expect(page).toHaveURL(fromLibrary ? /\/watchlist\/content\// : /\/content\//);
      const controls = page.locator(".content-detail-inner .content-episodes-section");
      await expect(controls.getByText("Play", {exact:true})).toBeVisible();
      await controls.getByText("Download", {exact:true}).click();
      await expect(page.getByText("Download movie", {exact:true})).toBeVisible();
      const quality = page.getByRole("combobox", {name:"Quality", exact:true});
      await expect(quality).toBeEnabled();
      await expect(page.getByText("720p", {exact:true})).toHaveCount(0);
      await quality.click();
      await page.getByRole("option", {name:"720p", exact:true}).click();
      await expect(quality).toContainText("720p");
      await page.locator(".movie-tools").getByText("Find subtitles", {exact:true}).click();
      await expect(page.locator(".episode-picker")).toHaveCount(0);
      await page.getByRole("button",{name:"Search subtitles online"}).click();
      const query = page.getByPlaceholder("Name or IMDB ID");
      await expect(query).toBeVisible();
      await expect(query).toBeFocused();
      await page.route("https://rest.opensubtitles.org/**", route => route.fulfill({
        json: Array.from({length:12}, (_, index) => ({
          IDSubtitleFile:index, MovieName:"Fixture movie", UserNickName:"Uploader " + index,
          SubLanguageID:"eng", SubDownloadLink:"https://example.org/sub.srt"
        }))
      }));
      const size = page.viewportSize();
      if (fromLibrary) await page.setViewportSize({width:375,height:700});
      const sheet = page.locator(".search-subtitles-modal");
      const language = sheet.getByRole("combobox");
      await language.click();
      await page.getByRole("option", {name:"Spanish", exact:true}).click();
      await expect(language).toContainText("Spanish");
      await expect(page.locator(".glass-options")).toHaveCount(0);
      await language.press("Enter");
      await expect(page.getByRole("option",{name:"Spanish",exact:true})).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("option",{name:"French",exact:true})).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(language).toContainText("French");
      await expect(page.locator(".glass-options")).toHaveCount(0);
      await language.press("Enter");
      await expect(page.getByRole("option",{name:"French",exact:true})).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(language).toHaveAttribute("aria-expanded","false");
      await sheet.getByRole("button",{name:"Search subtitles",exact:true}).click();
      await expect(sheet.locator(".result-item")).toHaveCount(12);
      if (process.env.SUB_SHOTS && !native) {
        await expect(page.getByText("Saved to Library", {exact:true})).toBeHidden({timeout:10000});
        await sheet.screenshot({path:process.env.SUB_SHOTS + "/sub-" + fromLibrary + ".png"});
      }
      await sheet.locator(".result-item").last().scrollIntoViewIfNeeded();
      await expect(sheet.locator(".result-item").last()).toBeInViewport();
      expect(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      await page.setViewportSize(size);
      await page.keyboard.press("Escape");
      await expect(query).toHaveCount(0);
      await expect(page.locator(".download-files")).toBeFocused();
      await page.keyboard.press("Escape");
    }
    if (native) await page.evaluate(async () => {
      const {useDownloadStore} = await import("/src/lib/zustand/downloadStore.ts");
      window.queue = [];
      useDownloadStore.setState({addDownload: async item => { window.queue.push(item); }});
    });
    await page.locator(".content-episodes-section").getByText("Download",{exact:true}).click();
    const picker = page.locator(".episode-picker");
    const subs = picker.getByRole("group",{name:"Subtitles"});
    for (const name of ["English","Hindi"]) await subs.getByRole("button",{name}).click();
    await picker.getByRole("button",{name:native ? "Download" : "Get links",exact:true}).click();
    const urls = ["example.mp4","en.vtt","hi.vtt"].map(file=>"https://fixture.vega.example/"+file);
    if (native) await expect.poll(()=>page.evaluate(()=>window.queue.map(item=>item.url))).toEqual(urls);
    else await expect.poll(()=>picker.locator("a").evaluateAll(list=>list.map(a=>a.href))).toEqual(urls);
  });
}

test("Episode shelf rounds the artwork and lower text panel", async ({page}) => {
  await page.setViewportSize({width:807,height:589});
  await seed(page, true);
  await page.addInitScript(() => {
    const modules = JSON.parse(localStorage.providerModules);
    modules[0].modules.meta = `exports.getMeta=async()=>({
      title:"Fixture series", type:"series", image:"/vega-home-feature.svg?slide=0",
      linkList:[{title:"Season 1",directLinks:[1,2,3,4,5,6,7,8,9].map(n=>({
        type:"series", title:"Episode "+n, link:"https://fixture.vega.example/play/"+n
      }))}]
    })`;
    localStorage.providerModules = JSON.stringify(modules);
  });
  await page.goto("/");
  await page.locator(".hero-container .btn-play").click();
  const search = page.getByPlaceholder("Find episode");
  await expect(search).toBeVisible();
  expect((await search.boundingBox()).width).toBeLessThan(245);
  await search.fill("Episode 3");
  await expect(page.locator("[data-shelf] .content-episode-row")).toHaveCount(1);
  const card = page.locator("[data-shelf] .content-episode-row").first();
  await expect(card).toHaveCSS("border-top-left-radius", "22px");
  await expect(card.locator(".episode-copy")).toHaveCSS("border-bottom-right-radius", "22px");
  await expect(card.locator(".episode-play-area")).toHaveCSS("overflow", "hidden");
});

test("Library category sheet creates a category and fits narrow screens", async ({page}) => {
  await page.setViewportSize({width:1002,height:732});
  await seed(page,false);
  await page.goto("/watchlist");
  await page.getByRole("button",{name:"New category"}).click();
  const sheet = page.locator(".library-dialog");
  await sheet.getByRole("textbox").click();
  await sheet.getByRole("textbox").fill("Weekend");
  await expect(sheet).toHaveCSS("border-radius","28px");
  if (process.env.SUB_SHOTS) await sheet.screenshot({path:process.env.SUB_SHOTS+"/category.png"});
  await sheet.getByText("Icon and color").click();
  await page.setViewportSize({width:390,height:600});
  await expect(sheet.getByRole("listbox")).toBeVisible();
  expect(await sheet.evaluate(el=>el.scrollWidth <= el.clientWidth)).toBe(true);
  await sheet.getByRole("button",{name:"Create",exact:true}).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText("Weekend",{exact:true}).first()).toBeVisible();
});

for (const native of [false, true]) {
test(`${native ? "Windows" : "Web"} series pairs each video link with its selected subtitle`, async ({page}) => {
  await seed(page, native);
  await page.addInitScript(() => {
    const modules = JSON.parse(localStorage.providerModules);
    modules[0].modules.meta = `exports.getMeta=async()=>({
      title:"Fixture series", type:"series", image:"/vega-home-feature.svg?slide=0",
      linkList:[{title:"Season 1",directLinks:[1,2].map(n=>({
        type:"series", title:"Episode "+n, link:"https://fixture.vega.example/play/"+n
      }))}]
    })`;
    modules[0].modules.stream = `exports.getStream=async({link})=>[{
      server:"Example",quality:"720p",type:"mp4",link:link+".mp4",
      subtitles:[{title:"English",language:"en",uri:link+".vtt"},{title:"Hindi",language:"hi",uri:link+".hi.vtt"}]
    }]`;
    localStorage.providerModules = JSON.stringify(modules);
  });
  await page.goto("/");
  await page.locator(".hero-container .btn-play").click();
  if (native) await page.evaluate(async () => {
    const {useDownloadStore} = await import("/src/lib/zustand/downloadStore.ts");
    window.queue = [];
    useDownloadStore.setState({addDownload: async item => { window.queue.push(item); }});
  });
  await page.locator(".picker-launch").click();
  const picker = page.locator(".episode-picker");
  const subs = picker.getByRole("group",{name:"Subtitles"});
  await expect(subs.getByRole("button",{name:"Off"})).toHaveAttribute("aria-pressed","true");
  for (const name of ["English","Hindi"]) await subs.getByRole("button",{name}).click();
  await picker.getByText("Select all").click();
  if (native) {
    await picker.getByText("Download (2)").click();
    await expect.poll(() => page.evaluate(() => window.queue.length)).toBe(6);
    const items = await page.evaluate(() => window.queue);
    for (const video of items.filter(item => !item.isSubtitle)) {
      const sub = items.find(item => item.id === video.id + "_subtitle_English");
      const hindi = items.find(item => item.id === video.id + "_subtitle_Hindi");
      expect(hindi.url).toBe(video.url.replace(".mp4", ".hi.vtt"));
      expect(hindi.episodeIndex).toBe(video.episodeIndex);
      expect(sub.isSubtitle).toBe(true);
      expect(sub.url).toBe(video.url.replace(".mp4", ".vtt"));
      expect(sub.episodeIndex).toBe(video.episodeIndex);
    }
    return;
  }
  await picker.getByText("Download links (2)").click();
  await expect(picker.locator("a")).toHaveCount(6);
  for (const n of [1,2]) {
    for (const ext of ["mp4","vtt","hi.vtt"]) {
      await expect(picker.locator(`a[href$="/${n}.${ext}"]`)).toHaveCount(1);
    }
  }
});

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
  await expect(hero.getByRole("button",{name:"Remove from Library",exact:true})).toBeEnabled();
  await hero.getByRole("button",{name:"Remove from Library",exact:true}).click();
  await expect(save).toBeEnabled();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("watchlist") || "[]"))).toEqual([]);
  await save.click();
  const saved = await page.evaluate(()=>JSON.parse(localStorage.getItem("watchlist") || "[]"));
  expect(saved).toEqual([expect.objectContaining({title:"The Morning Show",provider:"fullhero",link:"https://fixture.vega.example/screen-0"})]);
  const titleFont = () => hero.getByRole("heading").evaluate(el => getComputedStyle(el).fontFamily);
  const priorFont = await titleFont();
  const prior=await hero.getByRole("heading").innerText();
  const next=hero.getByRole("button",{name:"Next featured title"});
  await next.click();
  await expect(hero.getByRole("heading")).not.toHaveText(prior);
  expect(await titleFont()).not.toBe(priorFont);
  await expect(hero.getByRole("button",{name:"Save to Library",exact:true})).toBeEnabled();
  await next.press("ArrowLeft");
  await expect(hero.getByRole("heading")).toHaveText(prior);
  await expect(hero.getByRole("button",{name:"Remove from Library",exact:true})).toBeEnabled();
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
  await expect(hero.getByRole("button",{name:"Remove from Library",exact:true})).toBeEnabled();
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
    const duplicateKeys = [];
    page.on("console", msg => {
      if (msg.text().includes("two children with the same key")) duplicateKeys.push(msg.text());
    });
    // Momentum never goes quiet for the old 180ms reset interval.
    for (const direction of [1, 1, 1, 1, -1, -1, -1, -1]) {
      const before = await active();
      await hero.evaluate((node, sign) => {
        node.dispatchEvent(new WheelEvent("wheel", {deltaX: sign * 95, cancelable:true}));
      }, direction);
      await expect.poll(active).toBe((before + direction + 3) % 3);
      await hero.evaluate(async (node, sign) => {
        for (const dx of [28, 12, 4, 2]) {
          await new Promise(resolve => setTimeout(resolve, 40));
          node.dispatchEvent(new WheelEvent("wheel", {deltaX: sign * dx}));
        }
      }, direction);
      expect(await active()).toBe((before + direction + 3) % 3);
    }
    expect(duplicateKeys).toEqual([]);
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

test("Watched lists completed and manually marked movies independently of saved titles", async ({page}) => {
  await seed(page,false);
  await page.goto("/watchlist");
  await page.evaluate(async () => {
    const {default: store} = await import("/src/lib/zustand/watchHistrory.ts");
    const movie = {provider:"fullhero", type:"movie", duration:100, progress:95, poster:"/vega-home-poster.svg"};
    store.setState({history:[
      {...movie, title:"Completed", link:"movie1", timestamp:3},
      {...movie, title:"Marked", link:"movie2", timestamp:4, duration:1, progress:1},
      {...movie, title:"Duplicate", link:"movie1", timestamp:1},
      {...movie, title:"Partial", link:"movie3", progress:5},
      {...movie, title:"Episode", link:"movie4", type:"series"}
    ]});
  });
  const tab = page.locator(".library-chip").filter({hasText:"Watched"});
  await expect(tab).toContainText("2");
  await tab.click();
  const grid = page.getByLabel("Watched movies");
  await expect(grid.getByRole("button")).toHaveCount(2);
  await expect(grid.getByRole("button").first()).toHaveAccessibleName("Open Marked");
  await grid.getByRole("button",{name:"Open Completed"}).click();
  await expect(page).toHaveURL(/watchlist\/content\/movie1.*provider=fullhero/);
});

test("Motion preferences persist and control navigation, artwork and picker transitions", async ({page}) => {
  await seed(page,false);
  await page.addInitScript(() => {
    const modules = JSON.parse(localStorage.providerModules);
    modules[0].modules.meta = `exports.getMeta=async()=>({
      title:"Motion fixture", type:"movie", image:"/vega-home-poster.svg",
      linkList:[{title:"Movie",directLinks:[{title:"Play",link:"https://fixture.vega.example/watch"}]}]
    })`;
    localStorage.providerModules = JSON.stringify(modules);
    window.effects = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function(frames, options) {
      window.effects.push([this.classList[0], options?.duration]);
      return animate.call(this, frames, options);
    };
  });
  await page.goto("/settings");
  const mode = page.locator(".settings-row").filter({has:page.getByRole("heading",{name:"Motion",exact:true})}).getByRole("combobox");
  await expect(mode).toContainText("Cinematic");
  for (const value of ["Off","Fast","Balanced","Cinematic"]) {
    await mode.click();
    await page.getByRole("option",{name:value,exact:true}).click();
    await expect(page.locator("html")).toHaveAttribute("data-motion",value);
    await expect(page.locator(".glass-options")).toHaveCount(0);
  }
  await page.reload();
  await expect(mode).toContainText("Cinematic");
  const go = name => page.locator(".sidebar").getByRole("button",{name,exact:true}).click();
  const expectEffect = (name,ms) => expect.poll(()=>page.evaluate(()=>window.effects)).toContainEqual([name,ms]);
  await go("Home");
  await expectEffect("nav-indicator",600);
  await expectEffect("layout-content",675);
  await page.locator(".hero-save").click();
  await go("Library");
  await page.locator(".library-chip").filter({hasText:"Watchlist"}).click();
  await expectEffect("library-indicator",600);
  const poster = page.getByRole("button",{name:"Open Motion fixture",exact:true});
  const image = poster.locator(".post-image");
  await image.hover();
  await expect.poll(() => poster.locator(".post-image-container").evaluate(el => getComputedStyle(el,"::after").opacity)).toBe("1");
  expect(await poster.evaluate(el => getComputedStyle(el).transform)).toBe("none");
  await expect.poll(() => image.evaluate(el => getComputedStyle(el).scale)).toBe("1.025");
  await poster.click();
  await expectEffect("motion-artwork",975);
  await page.locator(".content-episode-download .episode-action-button").first().click();
  await expectEffect("episode-picker",825);
  await page.keyboard.press("Escape");
  await page.locator(".content-back-button").first().click();
  await expectEffect("motion-artwork",900);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.evaluate(()=>window.effects=[]);
  await go("Settings");
  await expect(mode).toBeVisible();
  expect(await page.evaluate(()=>window.effects.filter(([name])=>name==="nav-indicator" || name==="layout-content"))).toEqual([]);
});
