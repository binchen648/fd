import {fireEvent, render, screen, within} from '@testing-library/react';
import {expect, it, vi} from 'vitest';
import {V3ActionLogTrace} from './f06a/V3ActionLogTrace';
import type {F06ATraceableLogEntry} from './f06a/f06a-types';
import {adaptBattleHistoryRecords} from './f06a/f06a-types';
import {normalizeProjectedTokens} from './f05b/f05b-types';
import {modifierLabel} from './effect-labels';

const logs: F06ATraceableLogEntry[] = [
  {id:'1', type:'play', message:'自己出牌', actorPlayerId:'p1', category:'action'},
  {id:'2', type:'effect', message:'被指定', targets:[{id:'p1',label:'第一席'}], category:'ability'},
  {id:'3', type:'effect', message:'仅文字提及 p1', actorPlayerId:'p2', category:'ability'},
  {id:'4', type:'effect', message:'其他影响', targetPlayerIds:['p1'], category:'ability'},
  {id:'5', type:'public', message:'全局记录'},
];
const props = {logs, passiveLogs:[], battleRecords:[], roundSummaries:[], freshLogIds:new Set<string>(),
  onInspectCard:vi.fn(),onTraceLocate:vi.fn()};

it('matches only authorized references, combines filters and restores the full log',()=>{
  const {container}=render(<V3ActionLogTrace {...props} viewerPlayerId="p1"/>);
  expect(container.querySelectorAll('[data-related=true]')).toHaveLength(3);
  const group=within(screen.getByRole('group',{name:'按关联筛选战报'}));
  fireEvent.click(group.getByRole('button',{name:'与我有关'}));
  expect(screen.queryByText('仅文字提及 p1')).toBeNull();
  expect(screen.queryByText('全局记录')).toBeNull();
  expect(screen.getByText('自己出牌')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('按内容筛选战报'),{target:{value:'ability'}});
  expect(screen.queryByText('自己出牌')).toBeNull();
  expect(screen.getByText('被指定')).toBeTruthy();
  fireEvent.click(group.getByRole('button',{name:'全部'}));
  expect(screen.getByText('仅文字提及 p1')).toBeTruthy();
});
it('does not invent a spectator seat',()=>{
  const {container}=render(<V3ActionLogTrace {...props}/>);
  expect(container.querySelector('[data-related=true]')).toBeNull();
  expect(screen.queryByRole('group',{name:'按关联筛选战报'})).toBeNull();
});
it('localizes status text and modifier codes without exposing internal ids',()=>{
  const token={id:'status',labelZh:'Power Buff +2',summaryZh:'禁止使用【magecraft】',visibility:'public',tone:'buff',cleanup:'manual',stacks:1};
  expect(normalizeProjectedTokens([token])?.[0]).toMatchObject({labelZh:'威力增益 +2',summaryZh:'禁止使用【魔术】'});
  expect(modifierLabel('shinto.terrain_2','location')).toBe('地利');
  expect(modifierLabel('hidden.source.total_power','skill')).toBe('技能修正');
  expect(modifierLabel('unknown.internal.id')).toBe('其他修正');
  expect(modifierLabel('老虎标记')).toBe('老虎标记');
});

it('keeps aggregate, explicit zero and absent categories separate',()=>{
  const [battle] = adaptBattleHistoryRecords({
    rawBattleHistory:[{round:1,battlefieldId:'shinto',participantBreakdowns:[
      {playerId:'p1',basePower:6,totalModifier:2,effectivePower:8,terrainBonus:0,
        modifiers:[{source:'event',label:'event.internal.bonus',value:2}]},
    ]}],playerLabelById:new Map([['p1','第一席']]),locationLabelById:new Map([['shinto','新都']]),
    cardsById:new Map(),playersById:new Map(),
  });
  const participant = battle!.participants[0]!;
  expect(participant).toMatchObject({basePower:6,totalModifier:2,effectivePower:8,terrainBonus:0,
    modifiers:[{label:'事件修正',value:2}]});
  expect(participant.abilityModifier).toBeUndefined();
  expect(participant.otherModifier).toBeUndefined();
});
