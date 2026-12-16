import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { FdPeripheralApp } from './FdPeripheralApp';
import { loadRealCodexEntries } from './peripheral-store';
import { loadCompiledCandidatePool } from '../v3/sandbox/roster-candidate-pool';
import { vfxDispatcher } from '../v3/vfx/VfxDispatcher';

describe('FD Peripheral UI (P1–P8) with Real MatchRoom Lobby, Disjoint Draft & Loading Hall', () => {
  it('tracks OS reduced motion on the menu and lobby without overwriting the manual choice', () => {
    const key = 'fd.peripheral.settings.v1';
    const before = localStorage.getItem(key);
    const query = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal('matchMedia', (media: string) =>
      media === '(prefers-reduced-motion: reduce)' ? query : { matches: false });
    localStorage.setItem(key, JSON.stringify({ reduceMotion: false }));
    try {
      const { container, unmount } = render(<FdPeripheralApp />);
      const shell = container.querySelector('[data-peripheral-ui]');
      expect(shell).toHaveAttribute('data-motion', 'off');
      fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
      // No animated route delay; the new screen must be present synchronously.
      expect(screen.getByLabelText('联机大厅')).toBeVisible();
      expect(container.querySelector('.fd-peri-transition')).not.toHaveClass('is-active');
      expect(JSON.parse(localStorage.getItem(key)!).reduceMotion).toBe(false);
      act(() => {
        query.matches = false;
        query.dispatchEvent(new Event('change'));
      });
      expect(shell).toHaveAttribute('data-motion', 'on');
      expect(JSON.parse(localStorage.getItem(key)!).reduceMotion).toBe(false);
      unmount();
    } finally {
      vi.unstubAllGlobals();
      if (before === null) localStorage.removeItem(key);
      else localStorage.setItem(key, before);
    }
  });

  it('loads 30 real compiled Masters and 100+ Servants from the latest content library', () => {
    const pool = loadCompiledCandidatePool();
    expect(pool.masters.length).toBeGreaterThanOrEqual(30);
    expect(pool.servants.length).toBeGreaterThanOrEqual(100);

    const entries = loadRealCodexEntries();
    expect(entries.length).toBeGreaterThan(400);
    expect(entries.some((e) => e.category === 'master')).toBe(true);
    expect(entries.some((e) => e.category === 'servant')).toBe(true);
    expect(entries.some((e) => e.category === 'servant_skill')).toBe(true);
    expect(entries.some((e) => e.category === 'event')).toBe(true);
  });

  it('starts a local 1+6 AI room and runs authoritative Draw Master (3选1) -> Draw Servant (4选1) -> 7-Seat Loading Hall (strict privacy) -> Live V3LiveRuntimeTable', async () => {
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

    // P1 -> P2 Lobby -> switch to local real MatchRoom mode
    fireEvent.click(screen.getByRole('button', { name: /开始游戏/ }));
    expect(screen.getByLabelText('联机大厅')).toBeTruthy();
    const network = screen.getByText('连接设置 · 多人联机');
    expect(network.closest('details')?.open).toBe(false);
    fireEvent.click(network);
    expect(screen.getByLabelText('远端服务器地址')).toBeVisible();
    fireEvent.change(screen.getByLabelText('对局模式'), { target: { value: 'local_7p' } });

    // P8: Invalid room code triggers room_not_found modal
    fireEvent.change(screen.getByLabelText('输入房间号加入'), { target: { value: 'NON-EXISTENT-999' } });
    fireEvent.click(screen.getByRole('button', { name: '加入房间' }));
    expect(screen.getByText('房间不存在或已关闭')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '知道了' }));

    // Create one human seat and six AI seats.
    fireEvent.click(screen.getByRole('button', { name: '+ 创建房间' }));
    expect(screen.getByLabelText('房间准备界面')).toBeTruthy();
    expect(screen.getByText('你是房主')).toBeInTheDocument();
    expect(screen.getByText(/七席集结 · 7\/7 已入座/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /月之圣杯/ }));
    expect(screen.getByText('已选 · 月之圣杯')).toBeInTheDocument();
    const prepSeats = within(screen.getByRole('list', { name: '七人房间席位' })).getAllByRole('listitem');
    expect(prepSeats).toHaveLength(7);
    // Solo rooms are immediately playable, but the host can still edit seats.
    const startDraft = screen.getByRole('button', { name: /\u5f00\u59cb\u62bd\u5361\u9009\u4eba/ });
    expect(startDraft.hasAttribute('disabled')).toBe(false);
    expect(within(prepSeats[0]!).queryByText('AI \u66ff\u8eab')).toBeNull();
    for (const seat of prepSeats.slice(1)) expect(within(seat).getByText('AI \u66ff\u8eab')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /\u4e00\u952e\u586b\u5145/ })).toBeNull();

    fireEvent.click(within(prepSeats[1]!).getByRole('button', { name: '\u79fb\u9664 AI' }));
    expect(startDraft.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/还差 1 席/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /\u4e00\u952e\u586b\u5145 1 \u4e2a AI \u66ff\u8eab/ }));
    expect(startDraft.hasAttribute('disabled')).toBe(false);
    fireEvent.click(within(screen.getByRole('group', { name: '\u4ece\u8005\u62bd\u53d6\u5f20\u6570' })).getByRole('button', { name: '4' }));
    // Start authoritative Draft Step 1: Draw Master (3 choose 1)
    fireEvent.click(screen.getByRole('button', { name: /开始抽卡选人/ }));
    expect(screen.getByLabelText('抽取御主界面')).toBeTruthy();
    const masterRadios = within(screen.getByRole('radiogroup', { name: '御主候选卡' })).getAllByRole('radio');
    expect(masterRadios).toHaveLength(3);
    expect(masterRadios[0]).toHaveFocus();
    fireEvent.keyDown(masterRadios[0]!, { key: 'ArrowLeft' });
    expect(masterRadios[2]).toHaveFocus();
    expect(masterRadios[2]).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(masterRadios[1]!);
    expect(masterRadios[1]!.getAttribute('aria-checked')).toBe('true');

    // Lock Master -> Draft Step 2: Draw Servant (4 choose 1)
    fireEvent.click(screen.getByRole('button', { name: /锁定御主.*抽取从者/ }));
    expect(screen.getByLabelText('抽取从者界面')).toBeTruthy();
    const fourServants = within(screen.getByRole('radiogroup', { name: '从者候选卡' })).getAllByRole('radio');
    expect(fourServants).toHaveLength(4);
    fireEvent.click(fourServants[0]!);

    // Open full-resolution skill card inspector modal and close it
    const skillItems = within(screen.getByRole('list', { name: '角色技能与宝具列表' })).getAllByRole('listitem');
    expect(skillItems.length).toBeGreaterThan(0);
    skillItems[0]!.focus();
    fireEvent.click(skillItems[0]!);
    expect(screen.getByRole('button', { name: '关闭检视' })).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(skillItems[0]).toHaveFocus();
    fireEvent.click(skillItems[0]!);
    expect(screen.getByRole('button', { name: '关闭检视' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '关闭检视' }));

    // Confirm Servant -> 7-Seat Loading Hall
    fireEvent.click(screen.getByRole('button', { name: /确认从者.*进入加载大厅/ }));
    expect(screen.getByLabelText('七人等待与加载大厅')).toBeTruthy();

    const loadingSeats = within(screen.getByRole('list', { name: '七席对阵载入状态' })).getAllByRole('listitem');
    expect(loadingSeats).toHaveLength(7);
    expect(screen.getByRole('progressbar', { name: '已锁定席位' })).toHaveAttribute('aria-valuenow', '7');

    // Strict True-Name Privacy check: P1 shows own Servant, P2..P7 MUST show "未知从者" / "真名隐藏"
    expect(loadingSeats[0]!.getAttribute('aria-label')).toContain('本家');
    expect(loadingSeats[0]!.getAttribute('aria-label')).not.toContain('真名隐藏');
    for (let i = 1; i < 7; i++) {
      expect(loadingSeats[i]!.getAttribute('aria-label')).toContain('从者真名隐藏');
      expect(loadingSeats[i]!.textContent).toContain('未知从者');
    }

    // Enter live V3LiveRuntimeTable
    fireEvent.click(screen.getByRole('button', { name: /立即进入战局/ }));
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
