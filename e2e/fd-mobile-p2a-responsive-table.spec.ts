import { test, expect } from '@playwright/test';

test.use({ hasTouch: true });

const MOBILE_VIEWPORTS = [
  { name: 'iphone-landscape-852x393', width: 852, height: 393 },
  { name: 'compact-landscape-640x360', width: 640, height: 360 },
] as const;

for (const vp of MOBILE_VIEWPORTS) {
  test(`P2-A native 1:1 responsive mobile tabletop (${vp.name}): zero scale shrink, dynamic locations, >=44x44 dock tabs & zero menu overlap`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.addInitScript(() => {
      Math.random = () => 0.314159;
    });

    await page.goto('/?prototype=live');
    await page.waitForSelector('[data-mobile-overlay-root="true"]');

    // Enter real local 7p solo match -> draft -> live runtime table
    await page.getByLabel('主菜单核心入口').getByRole('button').first().click();
    await page.getByRole('button', { name: /创建房间/ }).click();
    await expect(page.getByLabel('房间准备界面')).toBeVisible();
    await page.getByRole('button', { name: /开始抽卡选人/ }).click();
    await expect(page.getByLabel('抽取御主界面')).toBeVisible();
    await page.getByLabel('御主候选卡').getByRole('radio').first().click();
    await page.locator('.fd-draft-actions button').click();
    await expect(page.getByLabel('抽取从者界面')).toBeVisible();
    await page.getByLabel('从者候选卡').getByRole('radio').first().click();
    await page.locator('.fd-draft-actions button').click();
    await expect(page.locator('[data-prototype-version="f04-live-runtime"]')).toBeVisible({ timeout: 25_000 });

    // 1. Verify native 1:1 CSS px layout (NO transform: scale shrink!)
    const stageAttrs = await page.evaluate(() => {
      const stage = document.querySelector('.fd-mobile-stage') as HTMLElement | null;
      const root = document.querySelector('.v3-table-root') as HTMLElement | null;
      return {
        scaled: stage?.getAttribute('data-mobile-scaled'),
        scale: stage?.getAttribute('data-mobile-scale'),
        nativeStage: stage?.getAttribute('data-mobile-native-table'),
        nativeRoot: root?.getAttribute('data-mobile-native-layout'),
        transform: stage ? window.getComputedStyle(stage).transform : null,
      };
    });
    expect(stageAttrs).toEqual({
      scaled: 'false',
      scale: '1',
      nativeStage: 'true',
      nativeRoot: 'true',
      transform: 'none',
    });

    // 2. Dynamic battlefield locations are rendered and visible
    const locCount = await page.locator('.v3-loc-card').count();
    expect(locCount).toBeGreaterThanOrEqual(4);

    // 3. All 4 mobile dock tabs are >= 44x44 and hit-tested via elementFromPoint
    const tabIds = ['mobile-tab-hand', 'mobile-tab-skills', 'mobile-tab-master', 'mobile-tab-log'] as const;
    for (const id of tabIds) {
      const tab = page.getByTestId(id);
      await expect(tab).toBeVisible();
      const box = await tab.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      const hit = await page.evaluate(
        ({ x, y, testId }) => {
          const el = document.elementFromPoint(x, y);
          return Boolean(el && el.closest(`[data-testid="${testId}"]`));
        },
        { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2, testId: id },
      );
      expect(hit).toBe(true);
    }

    // 4. Switch tabs using real touch tap: skills -> master -> log -> hand
    await page.getByTestId('mobile-tab-skills').tap();
    await expect(page.locator('.v3-table-root')).toHaveAttribute('data-mobile-dock-tab', 'skills');
    await expect(page.getByRole('region', { name: '统一技能与宝具区' })).toBeVisible();

    await page.getByTestId('mobile-tab-master').tap();
    await expect(page.locator('.v3-table-root')).toHaveAttribute('data-mobile-dock-tab', 'master');
    await expect(page.getByRole('region', { name: '御主核心区' })).toBeVisible();

    await page.getByTestId('mobile-tab-log').tap();
    await expect(page.locator('.v3-table-root')).toHaveAttribute('data-mobile-dock-tab', 'log');
    await expect(page.getByRole('complementary', { name: '阶段能力与行动日志右侧面板' })).toBeVisible();

    await page.getByTestId('mobile-tab-hand').tap();
    await expect(page.locator('.v3-table-root')).toHaveAttribute('data-mobile-dock-tab', 'hand');
    await expect(page.getByRole('region', { name: '真实手牌区' })).toBeVisible();

    // 5. Verify ⋯ menu trigger is >= 44x44 and hit-tested cleanly
    const menuTrigger = page.getByTestId('mobile-menu-trigger');
    const menuBox = await menuTrigger.boundingBox();
    expect(menuBox).not.toBeNull();
    expect(menuBox!.width).toBeGreaterThanOrEqual(44);
    expect(menuBox!.height).toBeGreaterThanOrEqual(44);
    const menuHit = await page.evaluate(
      ({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        return Boolean(el && el.closest('[data-testid="mobile-menu-trigger"]'));
      },
      { x: menuBox!.x + menuBox!.width / 2, y: menuBox!.y + menuBox!.height / 2 },
    );
    expect(menuHit).toBe(true);
  });
}
