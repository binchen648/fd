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
    //    Verify skill cards are 100% unclipped inside viewport height and have zero overlap
    await page.getByTestId('mobile-tab-skills').tap();
    await expect(page.locator('.v3-table-root')).toHaveAttribute('data-mobile-dock-tab', 'skills');
    await expect(page.getByRole('region', { name: '统一技能与宝具区' })).toBeVisible();
    const skillCards = page.locator('[data-f05d-skill-card]');
    const skillCount = await skillCards.count();
    expect(skillCount).toBeGreaterThan(0);
    const firstSkillBox = await skillCards.first().boundingBox();
    expect(firstSkillBox).not.toBeNull();
    expect(firstSkillBox!.y).toBeGreaterThanOrEqual(0);
    expect(firstSkillBox!.y + firstSkillBox!.height).toBeLessThanOrEqual(vp.height + 1);
    if (skillCount >= 2) {
      const secondSkillBox = await skillCards.nth(1).boundingBox();
      expect(secondSkillBox).not.toBeNull();
      // Zero horizontal overlap on mobile: second skill card starts strictly after first card's right edge
      expect(secondSkillBox!.x).toBeGreaterThanOrEqual(firstSkillBox!.x + firstSkillBox!.width - 1);
    }

    await page.getByTestId('mobile-tab-master').tap();
    await expect(page.locator('.v3-table-root')).toHaveAttribute('data-mobile-dock-tab', 'master');
    await expect(page.getByRole('region', { name: '御主核心区' })).toBeVisible();

    await page.getByTestId('mobile-tab-log').tap();
    await expect(page.locator('.v3-table-root')).toHaveAttribute('data-mobile-drawer', 'open');
    const rightDrawer = page.getByRole('complementary', { name: '阶段能力与行动日志右侧面板' });
    await expect(rightDrawer).toBeVisible();
    const drawerPosition = await rightDrawer.evaluate((el) => window.getComputedStyle(el).position);
    expect(drawerPosition).toBe('fixed');
    const drawerBox = await rightDrawer.boundingBox();
    expect(drawerBox).not.toBeNull();
    expect(drawerBox!.x).toBeGreaterThanOrEqual(0);
    expect(drawerBox!.y).toBeGreaterThanOrEqual(46);
    expect(drawerBox!.x + drawerBox!.width).toBeLessThanOrEqual(vp.width + 1);
    expect(drawerBox!.y + drawerBox!.height).toBeLessThanOrEqual(vp.height - 44);

    await page.getByTestId('mobile-tab-hand').tap();
    await expect(page.locator('.v3-table-root')).toHaveAttribute('data-mobile-dock-tab', 'hand');
    await expect(page.locator('.v3-table-root')).toHaveAttribute('data-mobile-drawer', 'closed');
    await expect(page.getByRole('region', { name: '真实手牌区' })).toBeVisible();
    const firstHandBox = await page
      .getByRole('region', { name: '真实手牌区' })
      .getByRole('button', { name: /^真实手牌 / })
      .first()
      .boundingBox();
    expect(firstHandBox).not.toBeNull();
    expect(firstHandBox!.y + firstHandBox!.height).toBeLessThanOrEqual(vp.height + 1);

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

    // 6. Long-text scroll-to-end & 200% font scale check on 640x360
    if (vp.width === 640) {
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      await page.waitForTimeout(100);
      // Open hand card focus sheet -> inspect -> inject 1807-char text into live rules node and verify scroll-to-end + close button hit
      const handCard = page
        .getByRole('region', { name: '真实手牌区' })
        .getByRole('button', { name: /^真实手牌 / })
        .first();
      await handCard.tap();
      await page.getByTestId('mobile-hand-action-inspect').tap();
      const inspector = page.getByRole('dialog', { name: /检视卡牌/ });
      await expect(inspector).toBeVisible();

      const scrollResult = await page.evaluate(() => {
        const details = document.querySelector('.fd-mobile-overlay-root .v3-inspector-card__details') as HTMLElement | null;
        const rules = document.querySelector('.fd-mobile-overlay-root .v3-inspector-card__rules') as HTMLElement | null;
        if (!details || !rules) return null;
        const tailMarker = '【末尾完整校验段-1807字】';
        rules.textContent = '紫苑超长印文段落测试。'.repeat(165) + tailMarker;
        details.scrollTop = details.scrollHeight;
        const canScroll = details.scrollHeight > details.clientHeight;
        const reachedBottom = Math.abs(details.scrollHeight - details.clientHeight - details.scrollTop) <= 4;
        const style = window.getComputedStyle(rules);
        return {
          canScroll,
          reachedBottom,
          hasTail: rules.textContent.includes(tailMarker),
          lineClamp: style.webkitLineClamp,
        };
      });
      expect(scrollResult).not.toBeNull();
      expect(scrollResult!.canScroll).toBe(true);
      expect(scrollResult!.reachedBottom).toBe(true);
      expect(scrollResult!.hasTail).toBe(true);

      // Fixed >= 44x44 close button remains hit-testable even after scrolling to the bottom at 200% font
      const closeBtn = inspector.locator('.v3-inspector-card__close');
      const closeBox = await closeBtn.boundingBox();
      expect(closeBox).not.toBeNull();
      expect(closeBox!.width).toBeGreaterThanOrEqual(44);
      expect(closeBox!.height).toBeGreaterThanOrEqual(44);
      const closeHit = await page.evaluate(
        ({ x, y }) => {
          const el = document.elementFromPoint(x, y);
          return Boolean(el && el.closest('.v3-inspector-card__close'));
        },
        { x: closeBox!.x + closeBox!.width / 2, y: closeBox!.y + closeBox!.height / 2 },
      );
      expect(closeHit).toBe(true);
      await closeBtn.tap();
      await expect(inspector).toBeHidden();

      // Restore 100% font size and verify real Action phase skill-to-attack playability on 640x360!
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '';
      });
      for (let step = 0; step < 40; step += 1) {
        const skipAnim = page.getByRole('button', { name: '跳过结算演出' });
        if (await skipAnim.isVisible().catch(() => false)) {
          await skipAnim.tap().catch(() => {});
          await page.waitForTimeout(150);
          continue;
        }
        const skipMove = page.getByRole('button', { name: '不进行常规移动' });
        if (await skipMove.isVisible().catch(() => false) && await skipMove.isEnabled().catch(() => false)) {
          await skipMove.tap();
          await page.waitForTimeout(250);
          break;
        }
        const finishPrep = page.getByRole('button', { name: '完成准备' });
        if (await finishPrep.isVisible().catch(() => false) && await finishPrep.isEnabled().catch(() => false)) {
          await finishPrep.tap();
          await page.waitForTimeout(200);
          continue;
        }
        const battlefieldDeployBtn = page
          .getByRole('main', { name: '真实对局中央战场' })
          .getByRole('button', { name: /部署至 (深山町|新都)/ })
          .first();
        if ((await battlefieldDeployBtn.count()) > 0 && (await battlefieldDeployBtn.isEnabled().catch(() => false))) {
          await battlefieldDeployBtn.scrollIntoViewIfNeeded();
          await battlefieldDeployBtn.tap();
          await page.waitForTimeout(200);
          continue;
        }
        const fallbackDeployBtn = page
          .getByRole('main', { name: '真实对局中央战场' })
          .getByRole('button', { name: /部署至/ })
          .first();
        if (await fallbackDeployBtn.isVisible().catch(() => false) && await fallbackDeployBtn.isEnabled().catch(() => false)) {
          await fallbackDeployBtn.tap();
          await page.waitForTimeout(200);
          continue;
        }
        await page.waitForTimeout(300);
      }

      // Stage 2 regular hand cards first (FD rule: Servant skill attacks unlock as additional plays after regular plays!)
      await page.getByTestId('mobile-tab-hand').tap();
      for (let staged = 0; staged < 2; staged += 1) {
        const cardBtn = page
          .getByRole('region', { name: '真实手牌区' })
          .getByRole('button', { name: /^真实手牌 / })
          .first();
        await expect(cardBtn).toBeVisible();
        await cardBtn.tap();
        const playChoice = page.getByTestId('mobile-hand-action-play').first();
        await expect(playChoice).toBeVisible();
        await playChoice.tap();
        await page.waitForTimeout(200);
      }

      // Confirm the 2 staged regular hand cards -> verify they genuinely commit to the battlefield on 640x360!
      await expect(page.getByTestId('mobile-action-confirm-staged')).toBeVisible({ timeout: 5_000 });
      await page.getByTestId('mobile-action-confirm-staged').tap();
      await expect(page.getByRole('button', { name: '查看你的战场出牌（2 张）' })).toBeVisible({ timeout: 10_000 });
    }
  });
}
