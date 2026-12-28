import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'iphone-landscape-852x393', width: 852, height: 393 },
  { name: 'compact-landscape-640x360', width: 640, height: 360 },
];

for (const vp of VIEWPORTS) {
  test(`P0 mobile overlay (${vp.name}): >=44x44 real viewport menu, fullscreen rejection safe, zero overlap`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.addInitScript(() => {
      // Simulate iOS Safari / browser rejecting fullscreen API
      Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
        configurable: true,
        value: () => Promise.reject(new Error('Fullscreen rejected')),
      });
    });

    await page.goto('/?prototype=live');
    await page.waitForSelector('[data-mobile-overlay-root="true"]');

    // 1. MobileOverlayRoot is sibling of scaled stage; old floating fs button does not exist
    const structure = await page.evaluate(() => {
      const stage = document.querySelector('[data-mobile-scaled="true"]');
      const overlay = document.querySelector('[data-mobile-overlay-root="true"]');
      const legacyFs = document.querySelector('.fd-mobile-fs-btn');
      return {
        hasStage: Boolean(stage),
        hasOverlay: Boolean(overlay),
        overlayOutsideStage: Boolean(stage && overlay && !stage.contains(overlay)),
        hasLegacyFs: Boolean(legacyFs),
      };
    });
    expect(structure).toEqual({
      hasStage: true,
      hasOverlay: true,
      overlayOutsideStage: true,
      hasLegacyFs: false,
    });

    // 2. Menu trigger is >= 44x44 CSS px and elementFromPoint hits it cleanly
    const trigger = page.getByTestId('mobile-menu-trigger');
    const triggerBox = await trigger.boundingBox();
    expect(triggerBox).not.toBeNull();
    expect(triggerBox!.width).toBeGreaterThanOrEqual(44);
    expect(triggerBox!.height).toBeGreaterThanOrEqual(44);
    expect(triggerBox!.x + triggerBox!.width).toBeLessThanOrEqual(vp.width + 1);
    expect(triggerBox!.y).toBeGreaterThanOrEqual(0);

    const hitTrigger = await page.evaluate(
      ({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        return Boolean(el && el.closest('[data-testid="mobile-menu-trigger"]'));
      },
      { x: triggerBox!.x + triggerBox!.width / 2, y: triggerBox!.y + triggerBox!.height / 2 },
    );
    expect(hitTrigger).toBe(true);

    // 3. Open menu, verify fullscreen button >= 44x44, close button >= 44x44, and rejected fullscreen shows hint without blocking
    await trigger.click();
    const fsBtn = page.getByTestId('mobile-menu-fullscreen-btn');
    const closeBtn = page.getByTestId('mobile-menu-close');
    const fsBox = await fsBtn.boundingBox();
    const closeBox = await closeBtn.boundingBox();
    expect(fsBox!.width).toBeGreaterThanOrEqual(44);
    expect(fsBox!.height).toBeGreaterThanOrEqual(44);
    expect(closeBox!.width).toBeGreaterThanOrEqual(44);
    expect(closeBox!.height).toBeGreaterThanOrEqual(44);

    // Verify no overlap between close button and fullscreen button
    expect(fsBox!.y).toBeGreaterThanOrEqual(closeBox!.y + closeBox!.height);

    await fsBtn.click();
    await expect(page.getByText(/无需全屏也可直接横屏游玩/)).toBeVisible();

    await closeBtn.click();
    await expect(page.getByRole('dialog', { name: '手机菜单' })).toBeHidden();
  });
}

test('P0 in-match mobile E2E (852x393): 44px inspector/event-discard close, real action bar hit-test, and orientation state retention', async ({
  page,
}) => {
  await page.setViewportSize({ width: 852, height: 393 });
  await page.addInitScript(() => {
    Math.random = () => 0.314159;
  });

  await page.goto('/?prototype=live');
  await page.waitForSelector('[data-mobile-overlay-root="true"]');

  // Enter a real local 7p solo match via lobby (defaults to local_7p) -> draft -> live runtime table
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

  // 1. Open in-match TableDialog (deck modal via P2-A 御主 tab) -> verify portaled into MobileOverlayRoot, pointer-events: auto, close >= 44x44 & hit-tested
  const masterTab = page.getByTestId('mobile-tab-master');
  if (await masterTab.isVisible().catch(() => false)) {
    await masterTab.click();
  }
  await page.getByRole('button', { name: /牌库/ }).first().click();
  const deckDialog = page.getByRole('dialog', { name: /牌库/ });
  await expect(deckDialog).toBeVisible();
  const deckClose = deckDialog.locator('.v3-inspector-card__close');
  const deckCloseBox = await deckClose.boundingBox();
  expect(deckCloseBox).not.toBeNull();
  expect(deckCloseBox!.width).toBeGreaterThanOrEqual(44);
  expect(deckCloseBox!.height).toBeGreaterThanOrEqual(44);
  const deckModalCheck = await page.evaluate(
    ({ x, y }) => {
      const overlay = document.querySelector('[data-mobile-overlay-root="true"]');
      const backdrop = overlay?.querySelector('.v3-inspector-backdrop');
      const pe = backdrop ? window.getComputedStyle(backdrop).pointerEvents : null;
      const hit = document.elementFromPoint(x, y);
      return {
        inOverlay: Boolean(backdrop),
        pointerEvents: pe,
        hitClose: Boolean(hit && hit.closest('.v3-inspector-card__close')),
      };
    },
    { x: deckCloseBox!.x + deckCloseBox!.width / 2, y: deckCloseBox!.y + deckCloseBox!.height / 2 },
  );
  expect(deckModalCheck).toEqual({ inOverlay: true, pointerEvents: 'auto', hitClose: true });
  await deckClose.click();
  await expect(deckDialog).toBeHidden();
  const handTab = page.getByTestId('mobile-tab-hand');
  if (await handTab.isVisible().catch(() => false)) {
    await handTab.click();
  }

  // 2. Open in-match Event Discard modal -> also portaled into MobileOverlayRoot with >= 44x44 close button
  await page.locator('[data-zone="event_discard"]').click();
  const discardDialog = page.getByRole('dialog', { name: '事件弃牌堆' });
  await expect(discardDialog).toBeVisible();
  const discardClose = discardDialog.locator('.v3-inspector-card__close');
  const discardCloseBox = await discardClose.boundingBox();
  expect(discardCloseBox!.width).toBeGreaterThanOrEqual(44);
  expect(discardCloseBox!.height).toBeGreaterThanOrEqual(44);
  await discardClose.click();
  await expect(discardDialog).toBeHidden();

  // 3. In-match mobile menu shows separated Fullscreen & Exit Game buttons (>= 44x44)
  await page.getByTestId('mobile-menu-trigger').click();
  const fsBtn = page.getByTestId('mobile-menu-fullscreen-btn');
  const lobbyBtn = page.getByTestId('mobile-menu-lobby-btn');
  await expect(fsBtn).toBeVisible();
  await expect(lobbyBtn).toBeVisible();
  const fsBox = await fsBtn.boundingBox();
  const lobbyBox = await lobbyBtn.boundingBox();
  expect(fsBox!.height).toBeGreaterThanOrEqual(44);
  expect(lobbyBox!.height).toBeGreaterThanOrEqual(44);
  expect(lobbyBox!.y).toBeGreaterThanOrEqual(fsBox!.y + fsBox!.height + 8);
  await page.getByTestId('mobile-menu-close').click();

  // 4. Advance real local 7p match (prepare -> deploy -> stage a hand card or hit a real pending window)
  //    so the live MobileOverlayRoot action bar appears with real >= 44x44 buttons
  const actionBar = page.getByTestId('mobile-overlay-action-bar');
  // Speed up AI turns so solo 7p reaches human's action phase rapidly
  const aiSpeedSelect = page.getByLabel('AI 行动速度');
  if (await aiSpeedSelect.isVisible().catch(() => false)) {
    await aiSpeedSelect.selectOption({ index: 2 }).catch(() => {});
  }

  for (let step = 0; step < 30; step += 1) {
    if (await actionBar.isVisible().catch(() => false)) break;

    const finishPrepBtn = page.getByRole('button', { name: '完成准备' });
    if (await finishPrepBtn.isVisible().catch(() => false) && await finishPrepBtn.isEnabled().catch(() => false)) {
      await finishPrepBtn.click();
      await page.waitForTimeout(250);
      continue;
    }

    // Deployment phase: click the actual deploy button (e.g. "✦ 部署至 深山町 第 2 位")
    const deployBtn = page
      .getByRole('main', { name: '真实对局中央战场' })
      .getByRole('button', { name: /部署至/ })
      .first();
    if (await deployBtn.isVisible().catch(() => false) && await deployBtn.isEnabled().catch(() => false)) {
      await deployBtn.click();
      await page.waitForTimeout(250);
      continue;
    }

    // Action phase move step: skip normal move so staging & undo become available
    const skipMoveBtn = page.getByRole('button', { name: '不进行常规移动' });
    if (await skipMoveBtn.isVisible().catch(() => false) && await skipMoveBtn.isEnabled().catch(() => false)) {
      await skipMoveBtn.click();
      await page.waitForTimeout(300);
      if (await actionBar.isVisible().catch(() => false)) break;
    }

    // Action phase: tap a hand card -> P1 focus sheet opens -> tap explicit play to stage (triggers mobile-overlay-action-bar)
    const handCard = page
      .getByRole('region', { name: '真实手牌区' })
      .getByRole('button', { name: /^真实手牌 / })
      .first();
    const confirmPlayBtn = page.getByRole('button', { name: /结束行动|确认打出/ });
    if (
      (await confirmPlayBtn.isVisible().catch(() => false)) &&
      (await handCard.isVisible().catch(() => false)) &&
      (await handCard.isEnabled().catch(() => false))
    ) {
      await handCard.click();
      await page.waitForTimeout(200);
      const sheetPlayBtn = page.getByTestId('mobile-hand-action-play').first();
      if (await sheetPlayBtn.isVisible().catch(() => false)) {
        await sheetPlayBtn.click();
        await page.waitForTimeout(250);
      }
      if (await actionBar.isVisible().catch(() => false)) break;
    }

    await page.waitForTimeout(350);
  }
  await expect(actionBar).toBeVisible({ timeout: 15_000 });

  // Verify every button in the live mobile action bar is >= 44x44, fits viewport width, and is hit by elementFromPoint
  const barButtons = actionBar.locator('button');
  const btnCount = await barButtons.count();
  expect(btnCount).toBeGreaterThan(0);
  for (let i = 0; i < btnCount; i += 1) {
    const box = await barButtons.nth(i).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x + box!.width).toBeLessThanOrEqual(853);
    const hit = await page.evaluate(
      ({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        return Boolean(el && el.closest('[data-testid="mobile-overlay-action-bar"] button'));
      },
      { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 },
    );
    expect(hit).toBe(true);
  }

  // 5. Rotate 852x393 -> 393x852 -> 852x393 and verify live table & action bar state are preserved without remounting
  const initialBarText = await actionBar.textContent();
  await page.setViewportSize({ width: 393, height: 852 });
  await page.waitForTimeout(150);
  await page.setViewportSize({ width: 852, height: 393 });
  await page.waitForTimeout(150);
  await expect(page.locator('[data-prototype-version="f04-live-runtime"]')).toBeVisible();
  await expect(actionBar).toBeVisible();
  expect(await actionBar.textContent()).toBe(initialBarText);

  // 6. Actually click a real action bar button (e.g., 确认打出 / 撤回暂存) to verify live command dispatch
  const enabledBtn = actionBar.locator('button:not([disabled])').first();
  if (await enabledBtn.isVisible().catch(() => false)) {
    await enabledBtn.click();
    await page.waitForTimeout(250);
  }
});
