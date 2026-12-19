import { expect, test } from "@playwright/test";

test.use({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36" });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const poster = "https://vega-test.invalid/cover.svg";
    const items = {
      series: {id: "series", title: "Fixture Series", showName: "Fixture Series", episodeName: "The opening",
        episodeIndex: 0, seasonTitle: "Season 1", type: "series", poster, filePath: "C:/fixture/episode.mkv",
        status: "completed", totalBytes: 1024, downloadedBytes: 1024, completedAt: 300, speed: 0},
      movie: {id: "movie", title: "Fixture Movie", type: "movie", poster, filePath: "C:/fixture/movie.mkv",
        status: "completed", totalBytes: 1024, downloadedBytes: 1024, completedAt: 100, speed: 0},
    };
    if (!localStorage.getItem("vega-downloads-storage")) {
      localStorage.setItem("vega-downloads-storage", JSON.stringify({state: {downloads: items}, version: 0}));
    }
    let n = 0;
    window.__downloadTestCommands = [];
    window.__TAURI_INTERNALS__ = {
      metadata: {currentWindow: {label: "main"}, currentWebview: {label: "main"}},
      transformCallback: () => ++n,
      unregisterCallback: () => {},
      convertFileSrc: () => "https://vega-test.invalid/cover.svg",
      invoke: async (command, args) => {
        window.__downloadTestCommands.push(command);
        if (command === "plugin:event|listen") return ++n;
        if (command === "plugin:fs|exists") return true;
        if (/thumbnail/i.test(command)) return "";
        if (/list/i.test(command)) return [];
        return null;
      },
    };
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  });
  await page.route("https://vega-test.invalid/**", route => route.fulfill({
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450"><rect width="300" height="450" fill="#416980"/></svg>',
  }));
});

test("Recently Added opens compact offline details and keeps deletion behind confirmation", async ({ page }) => {
  await page.goto("/downloads");
  await expect(page.getByRole("heading", {name: "Recently Added"})).toBeVisible();
  const posters = page.locator(".download-library-poster");
  await expect(posters.first()).toHaveAccessibleName("Play or open Fixture Series");
  await expect(page.locator(".download-library-card").first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(posters.first()).toHaveCSS("width", "176px");
  await page.screenshot({path: test.info().outputPath("recently-added.png")});
  await page.getByRole("button", {name: "Search downloads", exact: true}).click();
  const query = page.getByRole("searchbox", {name: "Filter downloads"});
  await expect(query).toBeFocused();
  await query.fill("movie");
  await expect(posters).toHaveCount(1);
  await page.getByRole("button", {name: "Play or open Fixture Movie"}).press("Enter");
  await expect(page.getByRole("heading", {name: "Fixture Movie", exact: true})).toBeVisible();
  await expect(page.getByRole("heading", {name: "Videos", exact: true})).toBeVisible();
  await page.getByRole("button", {name: "Back to downloads"}).click();
  await page.getByRole("button", {name: "Play or open Fixture Series"}).click();
  await expect(page.getByRole("heading", {name: "Season 1", exact: true})).toBeVisible();
  await expect(page.getByText("The opening", {exact: true})).toBeVisible();
  await page.getByRole("button", {name: "Downloaded title options"}).click();
  await page.screenshot({path: test.info().outputPath("downloads-details.png")});
  await page.getByRole("menuitem", {name: "Properties"}).click();
  await expect(page.getByRole("dialog", {name: "Properties"})).toContainText("episode.mkv");
  await page.getByRole("button", {name: "Done"}).click();
  await page.getByRole("button", {name: "Options for The opening"}).click();
  await page.getByRole("menuitem", {name: "Mark as Watched"}).click();
  await expect(page.getByRole("img", {name: "Watched, available offline"})).toBeVisible();
  await page.getByRole("button", {name: "Options for The opening"}).click();
  await page.getByRole("menuitem", {name: "Delete Download"}).click();
  const dialog = page.getByRole("dialog", {name: "Delete download?"});
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", {name: "Cancel"}).click();
  await expect(page.getByText("The opening", {exact: true})).toBeVisible();
  expect(await page.evaluate(() => window.__downloadTestCommands.filter(cmd => /remove|delete/i.test(cmd)))).toEqual([]);
});

test("desktop sidebar has no dividers while Transparency preserves the matching content color", async ({ page }) => {
  await page.goto("/settings");
  const toggle = page.getByRole("switch", {name: "Transparency", exact: true});
  await expect(toggle).toBeChecked();
  const rail = page.locator(".sidebar");
  const utility = rail.locator(".nav-group-utility");
  await expect(rail).toHaveCSS("border-right-width", "0px");
  await expect(utility).toHaveCSS("border-top-width", "0px");
  const pane = page.locator(".layout-content");
  await expect(pane).toHaveCSS("background-color", "rgb(12, 13, 15)");
  await expect(page.locator(".layout-root")).not.toHaveCSS("background-image", "none");
  await toggle.focus();
  await page.keyboard.press("Space");
  await expect(toggle).not.toBeChecked();
  await expect(pane).toHaveCSS("background-color", "rgb(12, 13, 15)");
  await expect(page.locator(".layout-root")).toHaveCSS("background-image", "none");
  await expect(pane).toHaveCSS("backdrop-filter", "none");
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await expect(utility).toHaveCSS("border-top-width", "0px");
});

test("the five Windows content panes match the Home color without recoloring the rail", async ({ page }) => {
  for (const route of ["/", "/search", "/watchlist", "/downloads", "/extensions", "/settings"]) {
    await page.goto(route);
    const pane = page.locator(".layout-content");
    await expect(pane).toHaveCSS("background-color", "rgb(12, 13, 15)");
    await expect(pane).toHaveCSS("background-image", "none");
    if (route !== "/") await expect(pane).toHaveClass(/layout-matched-pane/);
    await expect(page.locator(".sidebar")).not.toHaveCSS("background-color", "rgb(12, 13, 15)");
    if (route === "/search") await expect(page.locator(".search-page")).toHaveCSS("background-image", "none");
    if (route === "/settings") await expect(page.locator(".settings-card").first()).not.toHaveCSS("background-color", "rgb(12, 13, 15)");
  }
});

test("Downloads counts videos by live status without counting subtitles", async ({page})=>{
  await page.goto("/downloads");
  const summary=page.getByRole("status",{name:"Download summary"});
  await expect(summary).toContainText(/Completed\s*2/);
  await expect(summary).toContainText(/Failed\s*0/);
  await expect(summary).toContainText(/In progress\s*0/);
  await page.evaluate(async()=>{
    const {useDownloadStore}=await import("/src/lib/zustand/downloadStore.ts");
    const file={title:"Fixture download",type:"movie",filePath:"C:/fixture/counts.mkv",totalBytes:1024,downloadedBytes:100,speed:0};
    useDownloadStore.setState(state=>({downloads:{...state.downloads,
      active:{...file,id:"active",status:"downloading"},
      waiting:{...file,id:"waiting",status:"queued"},
      held:{...file,id:"held",status:"paused"},
      failed:{...file,id:"failed",status:"error"},
      fixture_subtitle_1:{...file,id:"fixture_subtitle_1",status:"completed",isSubtitle:true}
    }}));
  });
  await expect(summary).toContainText(/Completed\s*2/);
  await expect(summary).toContainText(/Failed\s*1/);
  await expect(summary).toContainText(/In progress\s*3/);
  await page.evaluate(async()=>{
    const {useDownloadStore}=await import("/src/lib/zustand/downloadStore.ts");
    useDownloadStore.setState(state=>({downloads:{...state.downloads,
      active:{...state.downloads.active,status:"completed"},
      failed:{...state.downloads.failed,status:"queued"}
    }}));
  });
  await expect(summary).toContainText(/Completed\s*3/);
  await expect(summary).toContainText(/Failed\s*0/);
  await expect(summary).toContainText(/In progress\s*3/);
});
