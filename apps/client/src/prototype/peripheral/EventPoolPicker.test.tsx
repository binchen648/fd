import { MatchRoom, type MatchRoomSnapshot } from '@fd/rules/match-room';
import content from '../../../../../data/generated/fd-playtest-v1.content-library.json';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { EventPoolPicker } from './EventPoolPicker';
import { V3SessionTable } from '../v3/V3SessionTable';
import { V3LiveRuntimeTable } from '../v3/V3LiveRuntimeTable';
import { FdPeripheralApp } from './FdPeripheralApp';

vi.mock('./PeripheralPhaserStage', () => ({ PeripheralPhaserStage: () => null }));

const options = [
  { id:'event-set.moon_holy_grail', name:'月之圣杯', cardCount:20 },
  { id:'event-set.witch_on_the_holy_night', name:'魔法使之夜', cardCount:20 },
  { id:'event-set.midsummer', name:'盛夏', cardCount:20 },
  { id:'event-set.not-offered', name:'不在当期', cardCount:9 },
];

describe('房间准备：事件牌池', () => {
  it('shows only three offered decks and commits the selected state only on authoritative projection', () => {
    const select = vi.fn();
    const initial = { selectedId:'event-set.not-offered', editable:true, options };
    const {rerender} = render(<EventPoolPicker pool={initial} canEdit onSelect={select}/>);
    const get = () => within(screen.getByRole('region',{name:'事件牌池'}));
    expect(get().getByText('未选用本期牌池')).toBeInTheDocument();
    expect(get().queryByText('不在当期')).toBeNull();
    expect(get().getAllByRole('button')).toHaveLength(3);
    const moon = get().getByRole('button',{name:/月之圣杯/});
    const syncLine = get().getAllByRole('status')[1]!;
    const moonStamp = moon.querySelector('.fd-peri-event-pool__stamp');
    expect(syncLine).toBeEmptyDOMElement();
    expect(moonStamp).toHaveAttribute('data-state','idle');
    fireEvent.click(moon);
    expect(select).toHaveBeenCalledExactlyOnceWith('event-set.moon_holy_grail');
    expect(moon).toHaveAttribute('aria-pressed','false');
    rerender(<EventPoolPicker pool={initial} canEdit pendingId="event-set.moon_holy_grail" onSelect={select}/>);
    expect(get().getAllByRole('status')[1]).toBe(syncLine);
    expect(syncLine).toHaveTextContent('等待房间确认…');
    expect(moon.querySelector('.fd-peri-event-pool__stamp')).toBe(moonStamp);
    expect(moonStamp).toHaveAttribute('data-state','pending');
    expect(moon).toHaveAttribute('aria-disabled','true');
    fireEvent.click(moon);
    expect(select).toHaveBeenCalledTimes(1);
    expect(moon).toHaveAttribute('aria-pressed','false');
    rerender(<EventPoolPicker pool={{...initial,selectedId:'event-set.moon_holy_grail'}} canEdit onSelect={select}/>);
    expect(get().getAllByRole('status')[1]).toBe(syncLine);
    expect(syncLine).toBeEmptyDOMElement();
    expect(moonStamp).toHaveAttribute('data-state','selected');
    expect(moon).toHaveAttribute('aria-pressed','true');
    expect(get().getByText('已选 · 月之圣杯')).toBeInTheDocument();
    rerender(<EventPoolPicker pool={{...initial,selectedId:'event-set.moon_holy_grail',editable:false}} canEdit onSelect={select}/>);
    expect(get().queryAllByRole('button')).toHaveLength(0);
    expect(get().getByText('已选 · 月之圣杯')).toBeInTheDocument();
  });

  it('preserves legacy compatibility without inventing a deck or exposing a rejected selection', () => {
    const select = vi.fn();
    const {rerender} = render(<EventPoolPicker canEdit={false} onSelect={select}/>);
    expect(screen.getByText(/原有开局流程不受影响/)).toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    rerender(<EventPoolPicker pool={{selectedId:options[0]!.id,editable:true,options}}
      canEdit error="房间未接受此次选择，请重试。" onSelect={select}/>);
    expect(screen.getByRole('alert')).toHaveTextContent('未接受');
    expect(screen.getByRole('button',{name:/月之圣杯/})).toHaveAttribute('aria-pressed','true');
    expect(screen.getByRole('button',{name:/盛夏/})).not.toHaveAttribute('aria-disabled');
  });

  it('uses the original lobby room and its locked event pool in the solo Runtime', async () => {
    localStorage.setItem('fd.peripheral.settings.v1', JSON.stringify({reduceMotion:true}));
    const app=render(<FdPeripheralApp />);
    fireEvent.click(screen.getByRole('button',{name:/联机大厅/}));
    fireEvent.change(screen.getByLabelText('对局模式'),{target:{value:'local_7p'}});
    fireEvent.click(screen.getByRole('button',{name:/创建房间/}));
    const picker = within(await screen.findByRole('region',{name:'事件牌池'}));
    expect(picker.getAllByRole('button')).toHaveLength(3);
    fireEvent.click(picker.getByRole('button',{name:/魔法使之夜/}));
    expect(await picker.findByText('已选 · 魔法使之夜')).toBeInTheDocument();
    fireEvent.click(picker.getByRole('button',{name:/盛夏/}));
    expect(await picker.findByText('已选 · 盛夏')).toBeInTheDocument();
    expect(screen.queryByLabelText(/P[1-7] AI 难度/)).toBeNull();
    const modes=within(screen.getByRole('group',{name:'全体 AI 模式'}));
    expect(modes.getByRole('button',{name:'全部普通'})).toHaveAttribute('aria-pressed','true');
    fireEvent.click(modes.getByRole('button',{name:'全部进阶'}));
    await screen.findAllByText(/^进阶 ·/);
    expect(screen.getAllByText(/^进阶 ·/)).toHaveLength(6);
    fireEvent.click(modes.getByRole('button',{name:'全部普通'}));
    expect(await screen.findAllByText(/^普通 ·/)).toHaveLength(6);
    const start = vi.spyOn(MatchRoom.prototype, 'startDraft');
    fireEvent.click(screen.getByRole('button',{name:/开始抽卡选人/}));
    const lobby = start.mock.contexts[0];
    start.mockRestore();
    if (!(lobby instanceof MatchRoom)) throw new Error('Expected the real solo lobby room');
    expect(await screen.findByLabelText('抽取御主界面')).toBeInTheDocument();
    expect(screen.getByText('选人不限时')).toBeInTheDocument();
    expect(screen.queryByLabelText('选人剩余倒计时')).toBeNull();
    expect(screen.queryByRole('region',{name:'事件牌池'})).toBeNull();
    fireEvent.click(within(screen.getByRole('radiogroup',{name:'御主候选卡'})).getAllByRole('radio')[0]!);
    fireEvent.click(screen.getByRole('button',{name:/锁定御主.*抽取从者/}));
    fireEvent.click(within(await screen.findByRole('radiogroup',{name:'从者候选卡'})).getAllByRole('radio')[0]!);
    fireEvent.click(screen.getByRole('button',{name:/确认从者.*进入加载大厅/}));
    const solo = vi.spyOn(MatchRoom.prototype, 'stepSoloAi');
    try {
      fireEvent.click(await screen.findByRole('button',{name:/立即进入战局/}));
      await screen.findByLabelText('FD Arcane Table 真实对局牌桌');
      expect(screen.queryByRole('button',{name:/保存快照|重开真机对局/})).toBeNull();
      expect(screen.getByLabelText('AI 行动速度')).toBeInTheDocument();
      await vi.waitFor(() => expect(solo).toHaveBeenCalled(), { timeout: 2500 });
      expect(solo.mock.contexts[0]).toBe(lobby);
      const snapshot = lobby.serializeRoom();
      const selectedId = 'event-set.midsummer';
      expect(snapshot.eventPoolId).toBe(selectedId);
      expect(snapshot.session?.logs.find(entry => entry.type === 'session_start')?.payload?.eventPoolId).toBe(selectedId);
      const printed = new Set(content.eventSets.find(set => set.id === selectedId)!.cardIds);
      const deck = snapshot.session?.state.eventDeck ?? [];
      expect(deck.length).toBeGreaterThan(0);
      expect(deck.every(id => printed.has(id))).toBe(true);
      // Only the in-process table offers the legacy host checkbox.
      app.unmount();
      render(<V3SessionTable soloRoom={lobby} />);
      const checkbox=screen.getByRole('checkbox',{name:/跳过 AI 裁定/});
      if (!(checkbox as HTMLInputElement).checked) fireEvent.click(checkbox);
      expect(checkbox).toBeChecked();
      expect(lobby.session?.getAutoSkipAiHostDirectives()).toBe(true);
    } finally {
      solo.mockRestore();
    }
  });

  it('preserves an explicit sandbox pool on same-table restart', async () => {
    render(<V3LiveRuntimeTable initialEventPoolId="event-set.midsummer" sandboxMode />);
    await screen.findByLabelText('FD Arcane Table 真实对局牌桌');
    const snapshotKey = 'fd.roster-sandbox.match-snapshot.v1';
    const storageSet = Storage.prototype.setItem;
    let raw = '';
    // The actual browser can persist this match; jsdom's 5MB quota may be
    // smaller than the real replay. Observe the unmodified Runtime snapshot.
    const setItem = vi.spyOn(Storage.prototype,'setItem').mockImplementation(function(this: Storage, key, value) {
      if (key === snapshotKey) raw = value;
      else storageSet.call(this, key, value);
    });
    const selectedId = 'event-set.midsummer';
    const printed = new Set(content.eventSets.find(set => set.id === selectedId)!.cardIds);
    try {
      const checkLivePool = () => {
        raw = '';
        fireEvent.click(screen.getByRole('button',{name:'保存快照'}));
        const snapshot = JSON.parse(raw) as MatchRoomSnapshot;
        expect(snapshot.eventPoolId).toBe(selectedId);
        expect(snapshot.session?.logs.find(entry => entry.type === 'session_start')?.payload?.eventPoolId).toBe(selectedId);
        const actualDeck = snapshot.session?.state.eventDeck ?? [];
        expect(actualDeck.length).toBeGreaterThan(0);
        expect(actualDeck.every(id => printed.has(id))).toBe(true);
      };
      checkLivePool();
      fireEvent.click(screen.getByRole('button',{name:/重开真机对局/}));
      checkLivePool();
    } finally {
      setItem.mockRestore();
    }
  });
});
