import { test, expect } from '@playwright/test';

const REMAINING_MOBILE_VIEWPORTS = [
  { name: 'iphone-se-landscape-667x375', width: 667, height: 375 },
  { name: 'iphone-x-landscape-812x375', width: 812, height: 375 },
  { name: 'android-landscape-915x412', width: 915, height: 412 },
] as const;

async function enterLocalSoloMatch(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    Math.random = () => 0.314159;
  });
  await page.goto('/?prototype=live');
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
}

test.describe('P2-B Mobile Landscape Viewport Matrix (hasTouch: true)', () => {
  test.use({ hasTouch: true });

  for (const vp of REMAINING_MOBILE_VIEWPORTS) {
    test(`mobile tabletop geometry & touch hit-test (${vp.name})`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await enterLocalSoloMatch(page);

      // 1. Native 1:1 CSS px layout (zero transform: scale shrink)
      const stageAttrs = await page.evaluate(() => {
        const stage = document.querySelector('.fd-mobile-stage') as HTMLElement | null;
        const root = document.querySelector('.v3-table-root') as HTMLElement | null;
        return {
          scaled: stage?.getAttribute('data-mobile-scaled'),
          scale: stage?.getAttribute('data-mobile-scale'),
          nativeRoot: root?.getAttribute('data-mobile-native-layout'),
          transform: stage ? window.getComputedStyle(stage).transform : null,
        };
      });
      expect(stageAttrs).toEqual({
        scaled: 'false',
        scale: '1',
        nativeRoot: 'true',
        transform: 'none',
      });

      // 2. All 4 dock tabs + ⋯ menu trigger >= 44x44 and elementFromPoint hit-tested
      const targets = [
        'mobile-tab-hand',
        'mobile-tab-skills',
        'mobile-tab-master',
        'mobile-tab-log',
        'mobile-menu-trigger',
      ] as const;
      for (const id of targets) {
        const el = page.getByTestId(id);
        await expect(el).toBeVisible();
        const box = await el.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
        const hit = await page.evaluate(
          ({ x, y, testId }) => {
            const node = document.elementFromPoint(x, y);
            return Boolean(node && node.closest(`[data-testid="${testId}"]`));
          },
          { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2, testId: id },
        );
        expect(hit).toBe(true);
      }

      // 3. Skills tab: zero vertical clipping & zero horizontal overlap between adjacent skill cards
      await page.getByTestId('mobile-tab-skills').tap();
      const skillCards = page.locator('[data-f05d-skill-card]');
      expect(await skillCards.count()).toBeGreaterThanOrEqual(2);
      const s0 = await skillCards.nth(0).boundingBox();
      const s1 = await skillCards.nth(1).boundingBox();
      expect(s0).not.toBeNull();
      expect(s1).not.toBeNull();
      expect(s0!.y + s0!.height).toBeLessThanOrEqual(vp.height + 1);
      expect(s1!.x).toBeGreaterThanOrEqual(s0!.x + s0!.width - 1);

      // 4. Hand tab: zero vertical clipping
      await page.getByTestId('mobile-tab-hand').tap();
      const firstHand = page
        .getByRole('region', { name: '真实手牌区' })
        .getByRole('button', { name: /^真实手牌 / })
        .first();
      const h0 = await firstHand.boundingBox();
      expect(h0).not.toBeNull();
      expect(h0!.y + h0!.height).toBeLessThanOrEqual(vp.height + 1);
    });
  }
});

test('P2-B Desktop (1440x900) full layout regression: zero mobile overlay/tabs and all 4 dock columns visible side-by-side', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await enterLocalSoloMatch(page);

  // Zero mobile chrome on desktop
  await expect(page.locator('[data-mobile-overlay-root="true"]')).toHaveCount(0);
  await expect(page.locator('[data-mobile-native-layout="true"]')).toHaveCount(0);
  await expect(page.getByTestId('mobile-dock-tabs')).toHaveCount(0);
  await expect(page.getByTestId('mobile-menu-trigger')).toHaveCount(0);

  // All 4 desktop bottom-dock columns visible simultaneously side-by-side
  for (const col of ['master-core', 'staging-action', 'central', 'skill-grid']) {
    const colEl = page.locator(`[data-f05d-col="${col}"]`);
    await expect(colEl).toBeVisible();
    const box = await colEl.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(80);
    expect(box!.height).toBeGreaterThan(80);
  }
});
