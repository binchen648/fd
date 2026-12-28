import { expect, test } from '@playwright/test';

test('remote host sets all bots and guest sees the confirmed read-only settings', async ({ page, browser }) => {
  const path = '/?prototype=peripheral-ui&server=http%3A%2F%2F127.0.0.1%3A8787';
  const choices: string[] = [];
  page.on('websocket', ws => ws.on('framesent', ({payload}) => {
    if (typeof payload !== 'string' || !payload.includes('client:set_ai_difficulty')) return;
    choices.push(JSON.parse(payload).difficulty);
  }));
  await page.goto(path);
  await page.getByRole('button', { name: /联机大厅/ }).click();
  await expect(page.getByText(/多人联机 · 已连接/)).toBeVisible();
  const roomName = 'AI 房间配置验收-' + Date.now().toString(36);
  await page.getByLabel('房间名称').fill(roomName);
  await page.getByRole('button', { name: '+ 创建房间' }).click();
  const prep = page.getByLabel('房间准备界面');
  await expect(prep).toBeVisible();
  const seats = prep.getByRole('list', { name: '七人房间席位' }).getByRole('listitem');
  await seats.nth(1).getByRole('button', { name: '+ AI', exact: true }).click();
  const advanced=prep.getByRole('button',{name:'全部进阶'});
  expect(await advanced.evaluate(button=>button.scrollWidth<=button.clientWidth)).toBe(true);
  await expect(seats.nth(1).getByText(/^普通 ·/)).toBeVisible();
  await prep.getByLabel('P2 调整 AI 性格').click();
  // Both clicks occur before the server can echo the first choice.
  await prep.evaluate(root => {
    const buttons = Array.from(root.querySelectorAll('button'));
    for (const label of ['全部进阶', '全部普通']) buttons.find(b => b.textContent?.trim() === label)!.click();
  });
  await expect.poll(() => choices).toEqual(['advanced', 'standard']);
  await prep.getByLabel('P2 AI 性格').selectOption('control');
  await prep.getByRole('button',{name:'全部进阶'}).click();
  await expect(seats.nth(1).getByText('进阶 · 控场')).toBeVisible();
  await prep.getByRole('button', { name: /一键填充/ }).click();
  await expect(prep.getByText(/^进阶 ·/)).toHaveCount(6);
  await expect(prep.getByLabel('P2 AI 难度')).toHaveCount(0);

  const guestContext = await browser.newContext();
  try {
    const guest = await guestContext.newPage();
    await guest.goto(new URL(path, page.url()).href);
    await guest.getByRole('button', { name: /联机大厅/ }).click();
    await guest.getByRole('row', { name: roomName }).getByRole('button', { name: '加入房间' }).click();
    const guestPrep = guest.getByLabel('房间准备界面');
    const guestSeat = guestPrep.getByRole('list', { name: '七人房间席位' }).getByRole('listitem').nth(1);
    await expect(guestSeat.getByText('进阶 · 控场')).toBeVisible();
    await expect(guestPrep.getByRole('group',{name:'全体 AI 模式'})).toHaveCount(0);
    await expect(guestPrep.getByRole('combobox')).toHaveCount(0);

    await prep.getByRole('button',{name:'全部普通'}).click();
    await expect(guestSeat.getByText('普通 · 控场')).toBeVisible();
    await prep.getByRole('button',{name:'全部进阶'}).click();
    await prep.getByLabel('P2 AI 性格').selectOption('auto');
    await expect(guestSeat.getByText('进阶 · 自动（按职阶）')).toBeVisible();
  } finally {
    await guestContext.close();
  }
});
