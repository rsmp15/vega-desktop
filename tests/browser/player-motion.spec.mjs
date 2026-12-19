import {test,expect} from '@playwright/test';

test('player controls fade both ways, finish hiding, and survive a rapid reopen',async({page})=>{
 await page.goto('/tests/browser/player-motion-fixture.html');
 const controls=page.locator('.player-controls-wrapper');
 await expect(controls).toHaveClass(/visible/);
 await expect(controls).toHaveCSS('animation-name','player-controls-enter');
 await page.evaluate(()=>window.playerMotion.setVisible(false));
 await expect(controls).toHaveClass(/exiting/);
 await expect(controls).toHaveCSS('display','flex');
 await expect(controls).toHaveAttribute('inert','');
 await expect(controls).toHaveCSS('display','none');
 await page.evaluate(()=>window.playerMotion.setVisible(true));
 await expect(controls).toHaveCSS('animation-name','player-controls-enter');
 await page.evaluate(()=>window.playerMotion.setVisible(false));
 await expect(controls).toHaveClass(/exiting/);
 await page.evaluate(()=>window.playerMotion.setVisible(true));
 await page.waitForTimeout(350);
 await expect(controls).toHaveCSS('display','flex');
 await expect(controls).toHaveCSS('opacity','1');
 await expect(controls).not.toHaveAttribute('inert','');
});

test('episode drawer slides and backdrop fades before their closed layers disappear',async({page})=>{
 await page.goto('/tests/browser/player-motion-fixture.html');
 const sidebar=page.locator('.player-episode-sidebar'),backdrop=page.locator('.player-episode-sidebar-backdrop');
 await expect(sidebar).toHaveCSS('display','none');
 await page.evaluate(()=>window.playerMotion.setOpen(true));
 await expect(sidebar).toHaveCSS('animation-name','player-sidebar-enter');
 await expect(backdrop).toHaveCSS('animation-name','player-controls-enter');
 await page.waitForTimeout(350);
 await page.evaluate(()=>window.playerMotion.setOpen(false));
 await expect(sidebar).toHaveClass(/exiting/);
 await expect(sidebar).toHaveCSS('display','flex');
 await expect(sidebar).toHaveCSS('display','none');
 await expect(backdrop).toHaveCSS('display','none');
});

test('reduced motion skips overlay transitions',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/tests/browser/player-motion-fixture.html');
 const controls=page.locator('.player-controls-wrapper');
 await expect(controls).toHaveCSS('animation-name','none');
 await page.evaluate(()=>window.playerMotion.setVisible(false));
 await expect(controls).toHaveCSS('display','none');
});

test('desktop playback menus fit and preserve speed and lighting changes', async ({page}) => {
  await page.setViewportSize({width: 800, height: 480});
  await page.goto('/tests/browser/player-motion-fixture.html');
  await expect(page.locator('.player-top-bar [aria-label="Ambient lighting"]')).toHaveCount(0);
  await expect(page.locator('.player-actions-right [aria-label="Picture-in-Picture"]')).toBeInViewport();
  const more = page.getByTitle('More actions');
  await more.click();
  const menu = page.getByRole('group', {name: 'Playback options'});
  await expect(menu).toBeInViewport({ratio: 1});
  const lighting = menu.getByText('Ambient lighting', {exact: true});
  await lighting.click();
  await expect(menu.locator('input[type=checkbox]')).toBeChecked();
  await more.click();
  await page.evaluate(() => document.documentElement.dataset.transparency = 'off');
  await more.click();
  await expect(menu).toHaveCSS('backdrop-filter', 'none');
  await expect(menu.locator('input[type=checkbox]')).toBeChecked();
  await lighting.click();
  await expect(menu.locator('input[type=checkbox]')).not.toBeChecked();
  await page.getByTitle('Playback speed').click();
  await page.getByText('1.5x', {exact: true}).click();
  await expect(page.getByTitle('Playback speed')).toContainText('1.5');
});

test('PiP button enters and exits using the Libmedia canvas', async ({page}) => {
  await page.goto('/tests/browser/player-motion-fixture.html');
  test.skip(!await page.evaluate(() => document.pictureInPictureEnabled), 'Browser has no PiP');
  await page.locator('.libmedia-surface canvas').evaluate(canvas => {
    const ctx = canvas.getContext('2d');
    setInterval(() => ctx.fillRect(0, 0, 100, 100), 50);
  });
  const button = page.getByRole('button', {name: 'Picture-in-Picture'});
  await button.click();
  await expect.poll(() => page.evaluate(() => !!document.pictureInPictureElement)).toBe(true);
  await button.click();
  await expect.poll(() => page.evaluate(() => !!document.pictureInPictureElement)).toBe(false);
});
