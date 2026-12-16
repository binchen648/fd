import { expect, test } from '@playwright/test';

test('remote host edits one bot and guest sees the confirmed read-only settings', async ({ page, browser }) => {
  const path = '/?prototype=peripheral-ui';
  await page.goto(path);
  await page.getByRole('button', { name: /开始游戏/ }).click();
  await expect(page.getByText(/多人联机 · 已连接/)).toBeVisible();
  const roomName = 'AI 房间配置验收-' + Date.now().toString(36);
  await page.getByLabel('房间名称').fill(roomName);
  await page.getByRole('button', { name: '+ 创建房间' }).click();
  const prep = page.getByLabel('房间准备界面');
  await expect(prep).toBeVisible();
  const seats = prep.getByRole('list', { name: '七人房间席位' }).getByRole('listitem');
  await seats.nth(1).getByRole('button', { name: '+ AI', exact: true }).click();
  await expect(prep.getByLabel('P2 AI 难度')).toHaveValue('standard');
  await prep.getByLabel('P2 AI 难度').selectOption('advanced');
  await expect(prep.getByLabel('P2 AI 难度')).toHaveValue('advanced');
  await prep.getByLabel('P2 AI 性格').selectOption('control');
  await expect(prep.getByLabel('P2 AI 性格')).toHaveValue('control');
  await prep.getByRole('button', { name: /一键填充/ }).click();
  await expect(prep.getByLabel('P3 AI 难度')).toHaveValue('standard');
  await expect(prep.getByLabel('P2 AI 难度')).toHaveValue('advanced');

  const guestContext = await browser.newContext();
  try {
    const guest = await guestContext.newPage();
    await guest.goto(new URL(path, page.url()).href);
    await guest.getByRole('button', { name: /开始游戏/ }).click();
    await guest.getByRole('row', { name: roomName }).getByRole('button', { name: '加入房间' }).click();
    const guestPrep = guest.getByLabel('房间准备界面');
    const guestSeat = guestPrep.getByRole('list', { name: '七人房间席位' }).getByRole('listitem').nth(1);
    await expect(guestSeat.getByText('进阶 · 控场')).toBeVisible();
    await expect(guestPrep.getByRole('combobox')).toHaveCount(0);

    await prep.getByLabel('P2 AI 性格').selectOption('auto');
    await expect(guestSeat.getByText('进阶 · 自动（按职阶）')).toBeVisible();
  } finally {
    await guestContext.close();
  }
});
