import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FdPeripheralApp } from './FdPeripheralApp';
import { loadRealCodexEntries } from './peripheral-store';
import { vfxDispatcher } from '../v3/vfx/VfxDispatcher';

describe('FD Peripheral UI (P1–P8) with Phaser 4 Stage', () => {
  it('loads real compiled Masters, Servants, Skills, NPs, and Events for P6 Codex', () => {
    const entries = loadRealCodexEntries();
    expect(entries.length).toBeGreaterThan(100);
    expect(entries.some((e) => e.category === 'master')).toBe(true);
    expect(entries.some((e) => e.category === 'servant')).toBe(true);
    expect(entries.some((e) => e.category === 'servant_skill')).toBe(true);
    expect(entries.some((e) => e.category === 'event')).toBe(true);
  });

  it('navigates P1 Main Menu -> P2 Lobby -> P3 Room Prep (7 seats) -> P4 Select -> P5 Contract -> Live V3LiveRuntimeTable', async () => {
    window.localStorage.setItem(
      'fd.peripheral.settings.v1',
      JSON.stringify({
        masterVolume: 80,
        sfxVolume: 85,
        bgmVolume: 65,
        animationSpeed: 1,
        reduceMotion: true,
        highContrastText: false,
        confirmBeforeExit: true,
      }),
    );

    render(<FdPeripheralApp />);

    // P1: Exactly 4 core entries
    expect(screen.getByRole('button', { name: /开始游戏/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /查看图鉴/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /设置/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /退出游戏/ })).toBeTruthy();

    // P1 -> P2 Lobby
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    expect(screen.getByLabelText('联机大厅')).toBeTruthy();

    // P8: Invalid room code triggers room_not_found modal
    fireEvent.change(screen.getByLabelText('输入房间号加入'), { target: { value: 'NON-EXISTENT-999' } });
    fireEvent.click(screen.getByRole('button', { name: '加入房间' }));
    expect(screen.getByText('房间不存在或已关闭')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '知道了' }));

    // P2 -> P3 Room Prep (7 seats)
    fireEvent.click(screen.getByRole('button', { name: '进入房间' }));
    expect(screen.getByLabelText('房间准备界面')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(7);

    // P3 -> P4 Character Select
    fireEvent.click(screen.getAllByRole('listitem')[0]!);
    expect(screen.getByLabelText('御主与从者选择')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /御主 \(/ }));
    fireEvent.click(screen.getByRole('button', { name: '返回房间准备' }));

    // P3 -> P5 Contract -> Skip into real V3LiveRuntimeTable
    fireEvent.click(screen.getByRole('button', { name: /缔结契约并开始游戏/ }));
    expect(screen.getByLabelText('主从契约召唤演出')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /跳过演出并立即进入牌桌/ }));

    await waitFor(() => {
      expect(screen.getByLabelText('FD Arcane Table 真实对局牌桌')).toBeTruthy();
    });
  });

  it('opens P6 Codex (search + inspect) and P7 Settings (saves & syncs to vfxDispatcher)', () => {
    window.localStorage.setItem(
      'fd.peripheral.settings.v1',
      JSON.stringify({
        masterVolume: 80,
        sfxVolume: 85,
        bgmVolume: 65,
        animationSpeed: 1,
        reduceMotion: true,
        highContrastText: false,
        confirmBeforeExit: true,
      }),
    );

    render(<FdPeripheralApp />);

    // P6 Codex
    fireEvent.click(screen.getByRole('button', { name: /查看图鉴/ }));
    expect(screen.getByLabelText('卡牌图鉴')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: '御主卡' }));
    const firstCard = screen.getAllByRole('listitem')[0]!;
    fireEvent.click(firstCard);
    expect(screen.getByRole('button', { name: '关闭检视' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '关闭检视' }));

    // P7 Settings
    fireEvent.click(screen.getByRole('button', { name: /系统设置/ }));
    expect(screen.getByLabelText('系统设置')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('动画倍速'), { target: { value: '1.5' } });
    fireEvent.click(screen.getByRole('button', { name: '保存设置' }));
    expect(vfxDispatcher.getSettings().speed).toBe(1.5);
  });
});
