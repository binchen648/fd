import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'desktop-1440x900', width: 1440, height: 900, hasTouch: false, isMobile: false },
  { name: 'mobile-landscape-852x393', width: 852, height: 393, hasTouch: true, isMobile: true },
] as const;

for (const vp of VIEWPORTS) {
  test(`Tutorial Step 2 (${vp.name}): lobby lazy-load -> R1 spotlight & inspector yield -> Miyama deploy -> skip returns cleanly`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: vp.hasTouch,
      isMobile: vp.isMobile,
    });
    const page = await context.newPage();

    await page.goto('/?mode=live', { waitUntil: 'domcontentloaded' });
    const startBtn = page.getByTestId('menu-start-tutorial');
    await expect(startBtn).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('tutorial-first-visit-banner')).toBeVisible();

    // Launch lazy-loaded TutorialExperience
    await startBtn.click();
    await expect(page.locator('[data-tutorial-mode="true"]')).toBeVisible({ timeout: 25_000 });
    await expect(page.getByTestId('tutorial-overlay')).toHaveAttribute(
      'data-tutorial-step',
      '1.1_welcome',
    );

    // Verify top escape buttons satisfy >= 44x44 touch target
    const resetBox = await page.getByTestId('tutorial-reset-step-btn').boundingBox();
    const skipBox = await page.getByTestId('tutorial-skip-btn').boundingBox();
    expect(resetBox).not.toBeNull();
    expect(skipBox).not.toBeNull();
    expect(resetBox!.width).toBeGreaterThanOrEqual(43.5);
    expect(resetBox!.height).toBeGreaterThanOrEqual(43.5);
    expect(skipBox!.width).toBeGreaterThanOrEqual(43.5);
    expect(skipBox!.height).toBeGreaterThanOrEqual(43.5);

    // Step 1.1 -> Step 1.2 (Non-climax Situation: 怒不可遏)
    await page.getByTestId('tutorial-next-btn').click();
    await expect(page.getByTestId('tutorial-overlay')).toHaveAttribute(
      'data-tutorial-step',
      '1.2_non_climax_situation',
    );

    // Open V3CardInspector on the situation card -> tutorial spotlight MUST yield (hide)
    await page.locator('.v3-situation-card-btn').click();
    const inspectorDialog = page.getByRole('dialog', { name: /检视卡牌/ });
    await expect(inspectorDialog).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('tutorial-overlay')).toHaveCount(0);

    // Close inspector -> tutorial spotlight returns cleanly
    await inspectorDialog.locator('.v3-inspector-card__close').click();
    await expect(page.getByTestId('tutorial-overlay')).toBeVisible();

    // Step 1.2 -> Step 1.3 (Outpost deploy to Miyama Town)
    await page.getByTestId('tutorial-next-btn').click();
    await expect(page.getByTestId('tutorial-overlay')).toHaveAttribute(
      'data-tutorial-step',
      '1.3_outpost_deploy',
    );

    // Deploy to Miyama Town -> auto-advances to Step 1.4
    const miyamaDeployBtn = page
      .getByRole('region', { name: '真实地点 深山町' })
      .getByRole('button', { name: /部署至 深山町/ })
      .first();
    await expect(miyamaDeployBtn).toBeVisible({ timeout: 10_000 });
    await miyamaDeployBtn.click();
    await expect(page.getByTestId('tutorial-overlay')).toHaveAttribute(
      'data-tutorial-step',
      '1.4_action_play_strength',
      { timeout: 15_000 },
    );

    // Skip tutorial with light confirmation -> returns to menu and persists banner dismissal
    await page.getByTestId('tutorial-skip-btn').click();
    await page.getByTestId('tutorial-skip-confirm-btn').click();
    await expect(page.getByTestId('menu-start-tutorial')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('tutorial-first-visit-banner')).toHaveCount(0);

    await context.close();
  });
}
