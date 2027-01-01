import { test, expect, type Page } from '@playwright/test';

async function enterLocalMatch(page:Page) {
  await page.addInitScript(()=>{Math.random=()=>0.314159;});
  await page.goto('/?prototype=live');
  await page.getByLabel('主菜单核心入口').getByRole('button',{name:/单人离线对战/}).click();
  await page.getByRole('button',{name:/创建房间/}).click();
  await expect(page.getByLabel('房间准备界面')).toBeVisible();
  await page.getByRole('button',{name:/开始抽卡选人/}).click();
  await expect(page.getByLabel('抽取御主界面')).toBeVisible();
  await page.getByLabel('御主候选卡').getByRole('radio').first().click();
  await page.locator('.fd-draft-actions button').click();
  await expect(page.getByLabel('抽取从者界面')).toBeVisible();
  await page.getByLabel('从者候选卡').getByRole('radio').first().click();
  await page.locator('.fd-draft-actions button').click();
  await expect(page.locator('[data-prototype-version="f04-live-runtime"]')).toBeVisible({timeout:25_000});
}

async function verifyCard(page:Page,mobile:boolean) {
  const panel=page.locator('[data-f05d-col="skill-grid"]');
  if(mobile)await page.getByTestId('mobile-tab-skills').tap();
  const overview=panel.locator('[data-f05d-servant-overview]');
  const all=panel.getByRole('tab',{name:/^全部\(/}), servant=panel.getByRole('tab',{name:/^从者\(/}), master=panel.getByRole('tab',{name:/^御主\(/});
  await expect(overview).toHaveCount(1);
  await expect(overview).toBeVisible();
  const image=overview.locator('img');
  await expect(image).toHaveAttribute('src',/\/assets\/fd\/real\/production-servants\//);
  const src=await image.getAttribute('src');
  await expect.poll(()=>image.evaluate((img:HTMLImageElement)=>img.complete&&img.naturalWidth>0)).toBe(true);
  expect(await image.evaluate(img=>getComputedStyle(img).objectFit)).toBe('contain');
  await servant.click(); await expect(overview).toHaveCount(1);
  await master.click(); await expect(overview).toHaveCount(0);
  await all.click(); await expect(overview).toHaveCount(1);
  const box=await overview.boundingBox(); expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(44);expect(box!.height).toBeGreaterThanOrEqual(44);
  const viewport=page.viewportSize()!;
  expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x+box!.width).toBeLessThanOrEqual(viewport.width+1);expect(box!.y+box!.height).toBeLessThanOrEqual(viewport.height+1);
  // The left visible strip is intentional in the desktop overlapping card fan.
  const hitX=box!.x+Math.min(12,box!.width/2),hitY=box!.y+box!.height/2;
  expect(await page.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('[data-f05d-servant-overview]'),{x:hitX,y:hitY})).toBe(true);
  if(mobile)await page.touchscreen.tap(hitX,hitY);else {await overview.focus();await page.keyboard.press('Enter');}
  const dialog=page.getByRole('dialog',{name:/检视卡牌/});
  await expect(dialog).toBeVisible();await expect(dialog.locator('img')).toHaveAttribute('src',src!);
  await dialog.locator('.v3-inspector-card__close').click();
  await expect(dialog).toBeHidden();
  if(mobile) {
    const cdp=await page.context().newCDPSession(page);
    const again=await overview.boundingBox();const x=again!.x+12,y=again!.y+again!.height/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await page.waitForTimeout(510);
    await expect(dialog).toBeVisible();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect(dialog).toBeVisible();
    await dialog.locator('.v3-inspector-card__close').tap();
    await expect(dialog).toBeHidden();
    await cdp.detach();
  }
  await expect(overview).not.toHaveAttribute('data-table-submit',/.+/);
  await expect(overview.locator('[data-table-submit], [data-f05d-menu-trigger]')).toHaveCount(0);
}

test('desktop real local match displays an inspect-only servant overview',async({page})=>{
  await page.setViewportSize({width:1440,height:900});await enterLocalMatch(page);await verifyCard(page,false);
});
test.describe('touch overview',()=>{
  test.use({hasTouch:true});
  test('landscape real local match supports tap and actual held touch without hiding the card',async({page})=>{
    await page.setViewportSize({width:852,height:393});await enterLocalMatch(page);await verifyCard(page,true);
  });
});
