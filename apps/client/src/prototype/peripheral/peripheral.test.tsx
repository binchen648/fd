import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PeripheralRulesPage } from './PeripheralRulesPage';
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
      fireEvent.click(screen.getByRole('button', { name: /联机大厅/ }));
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

    // P1: Dual-mode entry + core entries
    expect(screen.getByRole('button', { name: /单人离线对战/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /联机大厅/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /查看图鉴/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /设置/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /退出游戏/ })).toBeTruthy();

    // P1 -> P2 Lobby -> switch to local real MatchRoom mode
    fireEvent.click(screen.getByRole('button', { name: /联机大厅/ }));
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

    // Create one human seat and six AI seats via async LocalRoomSession.
    fireEvent.click(screen.getByRole('button', { name: '+ 创建房间' }));
    expect(await screen.findByLabelText('房间准备界面')).toBeTruthy();
    expect(screen.getByText('你是房主')).toBeInTheDocument();
    expect(screen.getByText(/七席集结 · 7\/7 已入座/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /月之圣杯/ }));
    expect(await screen.findByText('已选 · 月之圣杯')).toBeInTheDocument();
    const prepSeats = within(screen.getByRole('list', { name: '七人房间席位' })).getAllByRole('listitem');
    expect(prepSeats).toHaveLength(7);
    // Solo rooms are immediately playable, but the host can still edit seats.
    const startDraft = screen.getByRole('button', { name: /\u5f00\u59cb\u62bd\u5361\u9009\u4eba/ });
    expect(startDraft.hasAttribute('disabled')).toBe(false);
    expect(within(prepSeats[0]!).queryByText('AI \u66ff\u8eab')).toBeNull();
    for (const seat of prepSeats.slice(1)) expect(within(seat).getByText('AI \u66ff\u8eab')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /\u4e00\u952e\u586b\u5145/ })).toBeNull();

    fireEvent.click(within(prepSeats[1]!).getByRole('button', { name: '\u79fb\u9664 AI' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /\u5f00\u59cb\u62bd\u5361\u9009\u4eba/ }).hasAttribute('disabled')).toBe(true);
    });
    expect(screen.getByText(/还差 1 席/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /\u4e00\u952e\u586b\u5145 1 \u4e2a AI \u66ff\u8eab/ }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /\u5f00\u59cb\u62bd\u5361\u9009\u4eba/ }).hasAttribute('disabled')).toBe(false);
    });
    fireEvent.click(within(screen.getByRole('group', { name: '\u4ece\u8005\u62bd\u53d6\u5f20\u6570' })).getByRole('button', { name: '4' }));
    // Start authoritative Draft Step 1: Draw Master (3 choose 1)
    fireEvent.click(screen.getByRole('button', { name: /开始抽卡选人/ }));
    expect(await screen.findByLabelText('抽取御主界面')).toBeTruthy();
    const masterRadios = within(screen.getByRole('radiogroup', { name: '御主候选卡' })).getAllByRole('radio');
    expect(masterRadios).toHaveLength(3);
    await waitFor(() => expect(masterRadios[0]).toHaveFocus());
    fireEvent.keyDown(masterRadios[0]!, { key: 'ArrowLeft' });
    expect(masterRadios[2]).toHaveFocus();
    expect(masterRadios[2]).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(masterRadios[1]!);
    expect(masterRadios[1]!.getAttribute('aria-checked')).toBe('true');

    // Lock Master -> Draft Step 2: Draw Servant (4 choose 1)
    fireEvent.click(screen.getByRole('button', { name: /锁定御主.*抽取从者/ }));
    expect(await screen.findByLabelText('抽取从者界面')).toBeTruthy();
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
    expect(await screen.findByLabelText('七人等待与加载大厅')).toBeTruthy();

    const loadingSeats = within(screen.getByRole('list', { name: '七席对阵载入状态' })).getAllByRole('listitem');
    expect(loadingSeats).toHaveLength(7);
    expect(screen.getByRole('progressbar', { name: '已锁定席位' })).toHaveAttribute('aria-valuenow', '7');

    // The viewer can be any game seat; their own Servant is visible and all six opponents stay hidden.
    const ownSeats = loadingSeats.filter(seat => seat.getAttribute('aria-label')?.includes('本家'));
    expect(ownSeats).toHaveLength(1);
    expect(ownSeats[0]!.getAttribute('aria-label')).not.toContain('真名隐藏');
    const otherSeats = loadingSeats.filter(seat => seat !== ownSeats[0]);
    expect(otherSeats).toHaveLength(6);
    for (const seat of otherSeats) {
      expect(seat.getAttribute('aria-label')).toContain('从者真名隐藏');
      expect(seat.textContent).toContain('未知从者');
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

  it('shows the beginner Rules/How-to-Play entry with 新手推荐阅读 badge on main menu and navigates all 6 sections without raw VP jargon', () => {
    window.localStorage.setItem('fd.peripheral.settings.v1', JSON.stringify({ reduceMotion: true }));
    const { container } = render(<FdPeripheralApp />);

    const rulesBtn = screen.getByRole('button', { name: /规则 \/ 玩法说明.*新手推荐阅读/ });
    expect(rulesBtn).toBeTruthy();

    fireEvent.click(rulesBtn);
    expect(screen.getByLabelText('规则与玩法说明')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '一、游戏流程与获胜条件' })).toBeTruthy();
    expect(container.textContent).not.toContain('VP');

    fireEvent.click(screen.getByRole('tab', { name: /获取战果/ }));
    expect(screen.getByRole('heading', { name: '二、如何获得战果' })).toBeTruthy();
    expect(screen.getByText(/向上取整（基础战果池 ÷ 胜者人数）/)).toBeTruthy();
    expect(container.textContent).not.toContain('VP');

    fireEvent.click(screen.getByRole('tab', { name: /四大地点/ }));
    expect(screen.getByRole('heading', { name: '三、游戏版图与四大地点介绍' })).toBeTruthy();
    expect(screen.getByRole('group', { name: '游戏版图与四大地点路线' })).toBeTruthy();
    expect(screen.getByAltText('魔术工房 版图')).toBeTruthy();
    expect(screen.getByAltText('深山町 版图')).toBeTruthy();
    expect(screen.getByAltText('新都 版图')).toBeTruthy();
    expect(screen.getByAltText('侦查 版图')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /B3\s*新都/ }));
    expect(container.textContent).not.toContain('VP');

    fireEvent.click(screen.getByRole('tab', { name: /令咒说明/ }));
    expect(screen.getByRole('heading', { name: '四、令咒说明' })).toBeTruthy();
    expect(screen.getByText(/\+4 魔力/)).toBeTruthy();
    expect(container.textContent).not.toContain('VP');

    fireEvent.click(screen.getByRole('tab', { name: /特殊规则/ }));
    expect(screen.getByRole('heading', { name: '五、特殊规则与新手必看注意事项' })).toBeTruthy();
    expect(screen.getByText(/【败北】不等于退场或淘汰/)).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /实战思路/ }));
    expect(screen.getByRole('heading', { name: '六、实战思路与新手心得' })).toBeTruthy();
    expect(screen.getByText(/先攒到「八蓝」再进场跑分/)).toBeTruthy();
    expect(container.textContent).not.toContain('VP');

    fireEvent.click(screen.getByRole('tab', { name: /桌面操作/ }));
    expect(screen.getByRole('heading', { name: '七、真实桌面键位与必按操作顺序' })).toBeTruthy();
    expect(screen.getByRole('img', { name: '真实游戏桌面六大区域键位分布图' })).toBeTruthy();
    expect(screen.getByText(/必须先表态是否常规移动才能开始打牌/)).toBeTruthy();
    expect(container.textContent).not.toContain('VP');

    fireEvent.click(screen.getByRole('button', { name: /看懂了，立即开始游戏/ }));
    expect(screen.getByLabelText('联机大厅')).toBeTruthy();
  });
});

describe('remote room closure', () => {
  it.each(['host', 'guest'] as const)('returns the %s to the lobby only when the current room is closed', async role => {
    class Socket extends EventTarget {
      static current: Socket;
      readonly url: string;
      readyState=1;
      sent: Array<{type:string; requestId?:string}>=[];
      constructor(url: string) { super(); this.url=url; Socket.current=this; }
      send(data:string) { this.sent.push(JSON.parse(data)); }
      close() { this.readyState=3; this.dispatchEvent(new Event('close')); }
      deliver(message: unknown) { this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(message)})); }
    }
    const roomId='FD-CLOSED';
    const key='fd.peripheral.settings.v1';
    const before=localStorage.getItem(key);
    localStorage.setItem(key,JSON.stringify({reduceMotion:true}));
    vi.stubGlobal('WebSocket',Socket);
    const { createMatchRoom }=await import('@fd/rules/match-room');
    let view: ReturnType<ReturnType<typeof createMatchRoom>['getProjection']>;
    const fetchRoom=vi.fn(async (_url:string, init?:RequestInit)=> {
      if (init?.method!=='POST') return {ok:true,json:async()=>({rooms:[]})};
      const body=JSON.parse(String(init.body));
      const room=createMatchRoom({roomId,emptySeats:true,hostClientId:role==='host'?body.hostClientId:'owner'});
      if (role==='guest') {
        room.joinRoom({clientId:body.clientId,displayName:'Guest'});
        room.selectSeat(body.clientId,2);
      }
      const clientId=role==='host'?body.hostClientId:body.clientId;
      view=room.getProjection(clientId);
      return {ok:true,json:async()=>({roomId,clientId,reconnectToken:'test-only',projection:view})};
    });
    vi.stubGlobal('fetch',fetchRoom);
    const ui=render(<FdPeripheralApp />);
    try {
      fireEvent.click(screen.getByRole('button',{name:/联机大厅/}));
      if (role==='host') fireEvent.click(screen.getByRole('button',{name:/创建房间/}));
      else {
        fireEvent.change(screen.getByLabelText('输入房间号加入'),{target:{value:roomId}});
        fireEvent.click(screen.getByRole('button',{name:'加入房间'}));
      }
      await screen.findByLabelText('房间准备界面');
      const socket=Socket.current;
      expect(socket.url).toContain(window.location.origin.replace(/^http/,'ws')+'/rooms/FD-CLOSED?');
      act(()=>socket.deliver({type:'server:projection',roomId,version:1,projection:view}));
      if (role==='host') {
        fireEvent.click(screen.getByRole('button',{name:'解散房间'}));
        expect(socket.sent).toEqual([]);
        fireEvent.click(screen.getByRole('button',{name:'取消'}));
        fireEvent.click(screen.getByRole('button',{name:'解散房间'}));
        fireEvent.click(screen.getByRole('button',{name:'确认解散'}));
        expect(socket.sent).toEqual([{type:'client:dissolve_room',requestId:expect.stringMatching(/^dissolve-/)}]);
        expect(screen.getByText('等待服务器确认解散。')).toBeVisible();
      } else {
        expect(screen.queryByRole('button',{name:'解散房间'})).toBeNull();
        fireEvent.click(screen.getByRole('button',{name:'离座'}));
        expect(socket.sent).toEqual([{type:'client:leave_seat'}]);
      }
      expect(screen.getByLabelText('房间准备界面')).toBeVisible();
      act(()=>socket.deliver({ type:'server:room_event',roomId:'SOME-OTHER-ROOM',event:'ROOM_CLOSED',version:2 }));
      expect(screen.getByLabelText('房间准备界面')).toBeVisible();
      act(()=>socket.deliver({ type:'server:room_event',roomId,event:'ROOM_CLOSED',version:3 }));
      expect(await screen.findByLabelText('联机大厅')).toBeVisible();
      expect(screen.getByText('房间已关闭，已返回大厅。')).toBeVisible();
      expect(socket.readyState).toBe(3);
    } finally {
      ui.unmount();
      vi.unstubAllGlobals();
      if(before===null) localStorage.removeItem(key); else localStorage.setItem(key,before);
    }
  });
});

describe('规则手册', () => {
  function openBook() {
    sessionStorage.removeItem('fd.handbook.v1');
    return render(<PeripheralRulesPage onBack={vi.fn()} onStartGame={vi.fn()} />);
  }

  it('keeps excluded terrain and independent penalties separate', () => {
    const { container } = openBook();
    expect(screen.getAllByRole('tab')).toHaveLength(12);
    fireEvent.click(screen.getByRole('tab', {name:/威力与结算/}));
    const total = () => container.querySelector('.hb-scores span:last-child b')?.textContent;
    expect(total()).toBe('14');
    fireEvent.click(screen.getByRole('button', { name:'归家之路' }));
    expect(total()).toBe('11');
    fireEvent.click(screen.getByRole('button',{name:'独立减益 −1'}));
    expect(total()).toBe('13');
  });

  it('opens the matching definition and remembers the last chapter', () => {
    const book = openBook();
    const search = screen.getByRole('searchbox');
    fireEvent.change(search,{target:{value:'残留'}});
    fireEvent.keyDown(search,{key:'Enter'});
    expect(book.container.querySelector('details[open] summary')?.textContent).toBe('残留');
    book.container.querySelector('details[open]')?.removeAttribute('open');
    fireEvent.change(search,{target:{value:'残留'}});
    fireEvent.keyDown(search,{key:'Enter'});
    expect(book.container.querySelector('details[open] summary')?.textContent).toBe('残留');
    book.unmount();
    render(<PeripheralRulesPage onBack={vi.fn()} />);
    expect(screen.getByRole('tab',{selected:true}).textContent).toContain('关键词百科');
  });

  it('distinguishes forced hidden play from voluntary hidden play', () => {
    openBook();
    fireEvent.click(screen.getByRole('tab',{name:/出牌与能力/}));
    expect(screen.getByText(/先向所有玩家展示手牌，再尽可能暗置/)).toBeTruthy();
  });

  it('protects tied players at the cutoff', () => {
    openBook();
    fireEvent.click(screen.getByRole('tab',{name:/获取战果/}));
    expect(screen.getByText(/5 人存活 · 你存活/)).toBeTruthy();
    fireEvent.change(screen.getByRole('slider'), {target:{value:'11'}});
    expect(screen.getByText(/4 人存活 · 你淘汰/)).toBeTruthy();
  });
});
