import { test, expect } from "@playwright/test";
const url = "/tests/browser/episode-source-fixture.html";
const pick = async (page, name, value) => {
  await page.getByRole("combobox", { name, exact: true }).click();
  await page.getByRole("option", { name: value, exact: true }).click();
};
test("only same-source matches are selectable and queued", async ({ page }) => {
  await page.goto(url);
  const numbers = page.locator(".picker-grid button");
  await expect(numbers).toHaveText(["1", "2", "3", "4", "5"]);
  await page.getByText("Select all").click();
  await pick(page, "Quality", "360p");
  await expect(numbers).toHaveText(["1", "2", "4"]);
  await pick(page, "Language", "Hindi");
  await expect(numbers).toHaveText(["2", "4"]);
  await page.getByText("Clear all").click();
  await page.getByText("Select all").click();
  await page.getByText("Download links (2)").click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-queue",
    JSON.stringify(["https://example.test/2/0", "https://example.test/4/0"]),
  );
  await pick(page, "Quality", "Auto");
  await pick(page, "Language", "Auto");
  await expect(numbers).toHaveCount(5);
  await pick(page, "Quality", "720p");
  await expect(numbers).toHaveText(["3", "5"]);
  await page.getByRole("combobox", { name: "Language" }).click();
  await expect(page.getByRole("option", { name: "Hindi" })).toBeVisible();
  await expect(page.getByRole("option", { name: "English" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await pick(page, "Quality", "Auto");
  await pick(page, "Language", "English");
  await expect(numbers).toHaveText(["1", "5"]);
  await page.getByRole("combobox", { name: "Quality" }).click();
  await expect(page.getByRole("option", { name: "720p" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await pick(page, "Language", "Auto");
  await numbers.last().click();
  await page.getByText("Download sources").click();
  await page.getByLabel("Source for episode 5").selectOption("1");
  await page.getByText("Download links (1)").click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-queue",
    '["https://example.test/5/1"]',
  );
});
test("lookup failures, retry, unknown metadata and cancellation", async ({
  page,
}) => {
  await page.goto(url + "?errors");
  await expect(page.getByText(/Lookup failed: E1/)).toBeVisible();
  await expect(page.getByText(/No downloadable sources: E2/)).toBeVisible();
  await page.getByText("Retry").click();
  await expect(page.locator(".picker-grid button")).toHaveText([
    "1",
    "3",
    "4",
    "5",
  ]);
  await pick(page, "Language", "Hindi");
  await expect(page.locator(".picker-grid button")).toHaveText(["4", "5"]);
  await page.goto(url + "?slow");
  await expect(page.getByText(/Checking sources/)).toBeVisible();
  await page.getByText("Cancel").click();
  await expect(page.locator("body")).toHaveAttribute("data-aborted", "yes");
});
test("category Save and explicit delete with Cancel", async ({ page }) => {
  await page.goto(url + "?save");
  await page.getByText("Icon and color").press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.getByLabel("Category name").click();
  await page.getByLabel("Category name").fill("Renamed");
  await page.getByText("Save", { exact: true }).click();
  await expect(page.locator("output")).toHaveText("Renamed");
  await page.reload();
  await page.getByText("Delete", { exact: true }).click();
  await page.getByText("Cancel", { exact: true }).click();
  await expect(page.getByLabel("Category name")).toHaveValue("Disposable");
  await page.getByText("Delete", { exact: true }).click();
  await page.getByText("Confirm delete", { exact: true }).click();
  await expect(page.locator("output")).toHaveText("Deleted");
});

test("provider change discards old picks and uses only the confirmed source",async({page})=>{
  await page.goto("/tests/browser/episode-source-fixture.html?providers");
  const button=name=>page.getByRole("button",{name,exact:true});
  await button("Select all").click();
  await expect(button("Download links (5)")).toBeEnabled();
  await page.getByRole("combobox",{name:"Source",exact:true}).click();
  await page.getByRole("option",{name:"Second"}).click();
  await expect(button("Download links (0)")).toBeDisabled();
  await page.getByRole("combobox",{name:"Title",exact:true}).selectOption({label:"Test show"});
  await page.getByRole("combobox",{name:"Season",exact:true}).selectOption({label:"Season 1"});
  await button("Select all").click();
  await button("Download links (1)").click();
  await expect(page.locator("body")).toHaveAttribute("data-queue","b https://example.test/b/b/one");
});

test("subtitles follow the exact episode source and Off removes tracks", async ({page}) => {
  await page.goto(url + "?tracks");
  const numbers = page.locator(".picker-grid button");
  await expect(numbers).toHaveCount(5);
  await page.getByRole("group",{name:"Subtitles"}).getByRole("button",{name:"English"}).click();
  await expect(numbers).toHaveText(["2", "5"]);
  await page.getByText("Select all").click();
  await page.getByText("Download links (2)").click();
  await expect(page.locator("body")).toHaveAttribute("data-tracks", JSON.stringify([
    "https://example.test/2/en.vtt", "https://example.test/5/en.vtt"
  ]));
  await expect(page.locator("body")).toHaveAttribute("data-queue", JSON.stringify([
    "https://example.test/2/0", "https://example.test/5/1"
  ]));
  await page.getByRole("group",{name:"Subtitles"}).getByRole("button",{name:"Off"}).click();
  await expect(numbers).toHaveCount(5);
  await page.getByText("Download links (2)").click();
  await expect(page.locator("body")).toHaveAttribute("data-tracks", "[]");
});
