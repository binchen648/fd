import { test, expect } from '@playwright/test';

test.use({ hasTouch: true });

/**
 * P1 Mobile Safe Touch & Inspector Separation real-browser E2E (852x393, hasTouch: true):
 * 1. Real touch tap on a hand card opens the true-viewport MobileOverlayRoot focus action sheet
 *    (>=44x44 buttons, elementFromPoint hit-tested) without immediately staging or sending commands.
 * 2. Tapping "检视卡牌" opens the full-viewport split V3CardInspector inside MobileOverlayRoot
 *    with scrollable rules text and a fixed >=44x44 close button not occluded by the ⋯ menu.
 * 3. Long-pressing (>=450ms) a hand card opens V3CardInspector and suppresses the trailing click.
 * 4. Real touch tap on hand card -> mandatory explicit play button -> stages the card cleanly.
 */
test('P1 mobile touch-to-focus, 450ms long-press inspect suppressing click, and full-viewport inspector (852x393)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 852, height: 393 });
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

  // Speed up AI turns and advance to human's action phase (after skipping normal move)
  const aiSpeedSelect = page.getByLabel('AI 行动速度');
  if (await aiSpeedSelect.isVisible().catch(() => false)) {
    await aiSpeedSelect.selectOption({ index: 2 }).catch(() => {});
  }

  for (let step = 0; step < 30; step += 1) {
    const endActionBtn = page.getByRole('button', { name: '结束行动' });
    if (await endActionBtn.isVisible().catch(() => false) && await endActionBtn.isEnabled().catch(() => false)) {
      break;
    }
    const finishPrepBtn = page.getByRole('button', { name: '完成准备' });
    if (await finishPrepBtn.isVisible().catch(() => false) && await finishPrepBtn.isEnabled().catch(() => false)) {
      await finishPrepBtn.click();
      await page.waitForTimeout(200);
      continue;
    }
    const deployBtn = page
      .getByRole('main', { name: '真实对局中央战场' })
      .getByRole('button', { name: /部署至/ })
      .first();
    if (await deployBtn.isVisible().catch(() => false) && await deployBtn.isEnabled().catch(() => false)) {
      await deployBtn.click();
      await page.waitForTimeout(200);
      continue;
    }
    const skipMoveBtn = page.getByRole('button', { name: '不进行常规移动' });
    if (await skipMoveBtn.isVisible().catch(() => false) && await skipMoveBtn.isEnabled().catch(() => false)) {
      await skipMoveBtn.click();
      await page.waitForTimeout(250);
      break;
    }
    await page.waitForTimeout(300);
  }

  const handCard = page
    .getByRole('region', { name: '真实手牌区' })
    .getByRole('button', { name: /^真实手牌 / })
    .first();
  await expect(handCard).toBeVisible({ timeout: 15_000 });

  // 1. Real touch tap on hand card -> opens MobileOverlayRoot focus sheet (0 commands, NOT staged)
  await handCard.tap();
  const sheet = page.getByTestId('mobile-hand-action-sheet');
  await expect(sheet).toBeVisible();
  await expect(page.getByTestId('mobile-action-confirm-staged')).toBeHidden();

  // Verify focus sheet buttons are >= 44x44 and hit by elementFromPoint
  const sheetButtons = sheet.locator('button');
  const sheetBtnCount = await sheetButtons.count();
  expect(sheetBtnCount).toBeGreaterThanOrEqual(2);
  for (let i = 0; i < sheetBtnCount; i += 1) {
    const box = await sheetButtons.nth(i).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    const hit = await page.evaluate(
      ({ x, y }) => {
        const el = document.elementFromPoint(x, y);
        return Boolean(el && el.closest('[data-testid="mobile-hand-action-sheet"] button'));
      },
      { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 },
    );
    expect(hit).toBe(true);
  }

  // 2. Tap "检视卡牌" -> opens full-viewport V3CardInspector inside MobileOverlayRoot
  await page.getByTestId('mobile-hand-action-inspect').click();
  const inspector = page.getByRole('dialog', { name: /检视卡牌/ });
  await expect(inspector).toBeVisible();
  const closeBtn = inspector.locator('.v3-inspector-card__close');
  const closeBox = await closeBtn.boundingBox();
  expect(closeBox).not.toBeNull();
  expect(closeBox!.width).toBeGreaterThanOrEqual(44);
  expect(closeBox!.height).toBeGreaterThanOrEqual(44);

  const inspectorCheck = await page.evaluate(
    ({ x, y }) => {
      const overlay = document.querySelector('[data-mobile-overlay-root="true"]');
      const card = overlay?.querySelector('.v3-inspector-card');
      const details = card?.querySelector('.v3-inspector-card__details');
      const overflowY = details ? window.getComputedStyle(details).overflowY : null;
      const hit = document.elementFromPoint(x, y);
      return {
        inOverlay: Boolean(card),
        scrollableRules: overflowY === 'auto' || overflowY === 'scroll',
        hitCloseNotMenu: Boolean(hit && hit.closest('.v3-inspector-card__close')),
      };
    },
    { x: closeBox!.x + closeBox!.width / 2, y: closeBox!.y + closeBox!.height / 2 },
  );
  expect(inspectorCheck).toEqual({
    inOverlay: true,
    scrollableRules: true,
    hitCloseNotMenu: true,
  });
  await closeBtn.click();
  await expect(inspector).toBeHidden();

  // 3. Long-press (>=450ms) on hand card -> opens V3CardInspector directly & suppresses trailing click
  const cardBox = await handCard.boundingBox();
  expect(cardBox).not.toBeNull();
  await page.mouse.move(cardBox!.x + cardBox!.width / 2, cardBox!.y + cardBox!.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(520);
  await page.mouse.up();
  await expect(inspector).toBeVisible();
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId('mobile-action-confirm-staged')).toBeHidden();
  await closeBtn.click();
  await expect(inspector).toBeHidden();

  // 4. Real touch tap on hand card -> mandatory explicit play button -> stages the card cleanly (opens cancel-staged in MobileOverlayRoot bar)
  await handCard.tap();
  await expect(sheet).toBeVisible();
  const playBtn = page.getByTestId('mobile-hand-action-play').first();
  await expect(playBtn).toBeVisible();
  await playBtn.tap();
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId('mobile-action-cancel-staged')).toBeVisible({ timeout: 5_000 });
});
