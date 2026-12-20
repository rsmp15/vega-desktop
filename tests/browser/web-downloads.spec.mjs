import { test, expect } from "@playwright/test";

test("web Downloads filters, cancels, retries, and counts only finished file writes", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.showSaveFilePicker = async ({ suggestedName }) => ({
      name: suggestedName,
      createWritable: async () =>
        new WritableStream({
          write(chunk) {
            window.bytesReceived = (window.bytesReceived || 0) + chunk.length;
          },
          close() {
            window.fileClosed = true;
          },
        }),
    });
  });
  let requests = 0;
  let finish;
  const gate = new Promise((resolve) => (finish = resolve));
  await page.route("**/sample.mp4", async (route) => {
    requests++;
    if (requests === 1) await gate;
    if (requests === 2) return route.fulfill({ status: 403 });
    return route.fulfill({ contentType: "video/mp4", body: "fixture" });
  });
  await page.goto("/downloads");
  await expect(
    page.getByRole("heading", { name: "Recently Added" }),
  ).toBeVisible();
  await page.evaluate(async () => {
    const module = performance
      .getEntriesByType("resource")
      .find((r) => r.name.includes("/src/lib/zustand/browserDownloads.ts"));
    const { rememberLink } = await import(module.name);
    rememberLink("Demo", location.origin + "/sample.mp4");
    rememberLink("Other", location.origin + "/other.m3u8");
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const tab = (name) => page.getByRole("tab", { name, exact: true });
  await expect(button("Save MP4")).toHaveCount(1);
  await button("Search downloads").click();
  const search = page.getByRole("searchbox", { name: "Filter downloads" });
  await search.fill("Demo");
  await expect(
    page.getByRole("link", { name: "Open source for Other" }),
  ).toHaveCount(0);
  await search.press("Escape");
  await expect(
    page.getByRole("link", { name: "Open source for Other" }),
  ).toBeVisible();
  await button("Save MP4").click();
  await expect.poll(() => requests).toBe(1);
  await tab("Running").click();
  await expect(page.locator(".running-badge")).toHaveText("1");
  await button("Cancel").click();
  await expect(page.locator(".running-badge")).toHaveCount(0);
  finish();
  await tab("Ready links").click();
  await button("Save MP4").click();
  await expect(page.locator(".download-summary")).toContainText(/Failed\s*1/);
  await button("Retry").click();
  await expect(page.locator(".download-summary")).toContainText(
    /Completed\s*1/,
  );
  await tab("Downloaded").click();
  await expect(page.getByRole("article").getByText("Demo.mp4", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => [window.fileClosed, window.bytesReceived]),
  ).toEqual([true, 7]);
});
