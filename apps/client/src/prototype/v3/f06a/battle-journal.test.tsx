import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ProjectedVisualEvent } from '@fd/rules/match-session';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';
import { adaptTraceableLogs, buildRoundSummaries } from './f06a-types';
import { V3ActionLogTrace } from './V3ActionLogTrace';
import { recentJournalEffects } from './battle-journal';

const face = (id:string, name:string, visibility='公开'): InspectableCard => ({
  instanceId:id, definitionId:'def:'+id, name, visibility, cardType:'技能', ownerLabel:'席位一', rulesSummaryZh:'卡面',
});
const cards = [face('source','月光'),face('other','流水'),face('hidden','暗面秘密','背面暗置'),face('own','私人手牌','仅本人')];
const ctx = {
  cardsById:new Map(cards.map(c=>[c.instanceId,c])),
  playerLabelById:new Map([['p1','一席'],['p2','二席']]), locationLabelById:new Map([['shinto','新都']]),
};
const entry = (type:string,payload:Record<string,unknown>,id='1',round=2) => ({
  id, type, round, phase:'action' as const, message:'p1:unsafe-secret', payload,
});
const terminal:ProjectedVisualEvent = {
  kind:'chain_node_updated',eventId:'e1',seq:1,chainId:'chain',nodeId:'node',resolutionStatus:'resolved',
  effectOutcome:'partial',cardInstanceId:'source',targetPlayerIds:['p2','p2','unknown-seat'],actorPlayerId:'p1',
  targetCardInstanceIds:['other','hidden','own'],affectedLocationIds:['shinto'],
};
function show(rawLogs:ReturnType<typeof entry>[],events:ProjectedVisualEvent[] = []) {
  const logs=adaptTraceableLogs({...ctx,rawLogs});
  const onInspectCard=vi.fn(), onTraceLocate=vi.fn();
  const page=render(<V3ActionLogTrace logs={logs} passiveLogs={logs.filter(row=>row.type==='passive_triggered')}
    battleRecords={[]} roundSummaries={buildRoundSummaries({logs,currentRound:2,battles:[]})}
    onInspectCard={onInspectCard} onTraceLocate={onTraceLocate}
    freshLogIds={new Set()} recentEffects={recentJournalEffects(events,ctx)} />);
  return { onInspectCard,onTraceLocate, ...page };
}

describe('bounded battle journal',()=>{
  it('hides UI operation rows and unknown engine keys while keeping committed public gameplay',()=>{
    const page=show([
      entry('dispatch_ok',{command:{type:'activate_ability',cardInstanceId:'source'},targetPlayerId:'p2'}),
      entry('dispatch_ok',{command:{type:'choose_target',privateSelection:'redacted',cardInstanceId:'other'},playerId:'p1'},'2'),
      entry('dispatch_rejected',{command:{type:'play_card',cardInstanceId:'other'},locationId:'shinto'},'3'),
      entry('unknown_key',{actorPlayerId:'unknown-seat',locationId:'unknown-place',sourceCardInstanceId:'own'},'4'),
      entry('play_hidden',{cardInstanceId:'hidden',playerId:'p1'},'5'),
      entry('dispatch_ok',{command:{type:'confirm_staged_attack'},tableJournal:[{kind:'play',actor:'p1',source:'source'}]},'6'),
      entry('priority_changed',{playerId:'p2'},'7'),
      entry('battle_post_scoring_barrier_open',{},'8'),
    ]);
    expect(page.container.textContent).not.toMatch(/unknown|unsafe|暗面秘密|私人手牌|流水|二席|新都|提交选择|提交发动请求|操作未获准|对局进展|行动权交接|进入战后处理/);
    expect(screen.getByText('打出《月光》')).toBeTruthy();
    expect(screen.getByText('暗置出牌')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'来源：月光'}));
    expect(page.onInspectCard).toHaveBeenCalledWith(cards[0]);
  });
  it('keeps recent receipts out of round totals; locates only explicit visible targets and respects content filters',()=>{
    const page=show([entry('cards_drawn',{playerId:'p1',drawCount:2}),entry('passive_triggered',{playerId:'p1'},'2',1)],
      [terminal,{...terminal,eventId:'e2',seq:2}]);
    fireEvent.click(screen.getByText(/近期效果 · 1/));
    const recent=within(screen.getByLabelText('近期效果记录'));
    expect(recent.getByText('部分效果被抵抗')).toBeTruthy();
    fireEvent.click(recent.getByRole('button',{name:'对象：二席'}));
    fireEvent.click(recent.getByRole('button',{name:'地点：新都'}));
    fireEvent.click(recent.getByRole('button',{name:'涉及：流水'}));
    expect(page.onTraceLocate.mock.calls).toEqual([[{playerId:'p2'}],[{locationId:'shinto'}]]);
    expect(page.onInspectCard).toHaveBeenCalledWith(cards[1]);
    expect(page.container.textContent).not.toMatch(/unknown|暗面秘密|私人手牌/);
    fireEvent.click(screen.getByRole('tab',{name:'R2'}));
    expect(screen.queryByText('部分效果被抵抗')).toBeNull();
    expect(screen.queryByText('被动触发')).toBeNull();
    expect(screen.getByText('抽牌 2 张')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('按内容筛选战报'),{target:{value:'exception'}});
    expect(screen.queryByText('抽牌 2 张')).toBeNull();
    fireEvent.click(screen.getByRole('tab',{name:'全部'}));
    expect(screen.getByText('部分效果被抵抗')).toBeTruthy();
  });
  it('groups only a directly echoed decision, preserving distinct chains, responses, siblings and targets',()=>{
    const child = {...terminal,parentNodeId:'root'};
    const parent = {...terminal,nodeId:'root',eventId:'e2',seq:2};
    const count = (...rows:ProjectedVisualEvent[]) => recentJournalEffects(rows,ctx).length;
    expect(count(child,parent)).toBe(1);
    expect(count(child,{...parent,chainId:'different'})).toBe(2);
    expect(count({...child,responseCardInstanceId:'other'},parent)).toBe(2);
    expect(count({...child,targetCardInstanceIds:['source']},parent)).toBe(2);
    expect(count(child,parent,{...child,nodeId:'sibling',eventId:'e3',seq:3})).toBe(3);
  });
  it('honors terminal status and raw resource receipts without carrying over canceled targets',()=>{
    const rows=recentJournalEffects([
      {...terminal,resolutionStatus:'cancelled'}, {...terminal,eventId:'e2',nodeId:'other',seq:2,resolutionStatus:'negated',effectOutcome:'blocked'},
      {kind:'resource_delta',seq:3,eventId:'e3',resource:'MANA',actorPlayerId:'p1',delta:-3},
    ],ctx);
    expect(rows.map(r=>r.message)).toEqual(['魔力 -3','效果被抵抗','行动中止']);
    expect(rows[2]?.targets).toEqual([]);
    expect(rows[2]?.affectedCards).toEqual([]);
    expect(rows[2]?.locations).toEqual([]);
  });
});
