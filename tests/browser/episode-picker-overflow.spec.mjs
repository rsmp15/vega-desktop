import { test, expect } from "@playwright/test";
for (const fixture of [{width:900,height:700,transparency:"on"},{width:390,height:600,transparency:"off"}]){
  test(`episode menus fit inside the dialog at ${fixture.width}px with transparency ${fixture.transparency}`, async({page})=>{
    await page.setViewportSize({width:fixture.width,height:fixture.height});
    await page.goto("/tests/browser/episode-picker-overflow-fixture.html?transparency="+fixture.transparency);
    const dialog=page.getByRole("dialog",{name:"Select episodes"});
    await expect(dialog).toBeVisible();
    for(const [name,value] of [["Quality","1080p"],["Language","Hindi"]]){
      const trigger=dialog.getByRole("combobox",{name,exact:true});
      await trigger.click();
      const list=dialog.getByRole("listbox");
      await expect(list).toBeVisible();
      await expect.poll(()=>list.evaluate(list=>{
        const box=list.getBoundingClientRect(), frame=list.closest("dialog").getBoundingClientRect();
        return box.left>=frame.left-1 && box.right<=frame.right+1 &&
          box.top>=frame.top-1 && box.bottom<=frame.bottom+1;
      })).toBe(true);
      await list.getByRole("option",{name:value,exact:true}).click();
      await expect(trigger).toContainText(value);
    }
    await dialog.getByRole("button",{name:/^Episode 1 /}).click();
    await dialog.getByRole("button",{name:"Download links (1)",exact:true}).click();
    await expect(page.locator("body")).toHaveAttribute("data-selection",JSON.stringify({selected:["fixture-0"],quality:"1080",language:"Hindi"}));
    await dialog.getByRole("combobox",{name:"Quality",exact:true}).click();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("listbox")).toHaveCount(0);
  });
}
test("desktop Extensions navigation uses the plug icon and still opens Plugins",async({page})=>{
  await page.goto("/");
  const ext=page.getByRole("navigation",{name:"Main navigation"}).getByRole("button",{name:"Extensions",exact:true});
  await expect(ext.locator('svg path[d="M9 2v6"]')).toHaveCount(1);
  await expect(ext.locator('svg path[d="M15 2v6"]')).toHaveCount(1);
  await ext.click();
  await expect(page).toHaveURL(/\/extensions$/);
  await expect(page.getByRole("heading",{name:"Plugins",exact:true})).toBeVisible();
});
