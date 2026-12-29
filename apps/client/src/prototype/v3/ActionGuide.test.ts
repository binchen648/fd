import { expect, it } from 'vitest';
import { decisionHistory, effectHistory } from './ActionGuide';
import { recentJournalEffects } from './f06a/battle-journal';
import { routeProjectedVisualEvents } from './vfx/authoritative-vfx-router';

const names = new Map([['p1','甲'],['p2','乙']]);
it('limits activity to visible confirmations in the current round and distinguishes submission from resolution',()=>{
  const log = (actor:string,type:string,round=2,status='dispatch_ok') => ({
    id:actor+type, round, phase:'action' as const, type:status,
    message:actor+':'+type, payload:{command:{type,cardInstanceId:'secret'}},
  });
  const match = {round:2,logs:[
    log('p1','resolve_response',1),log('p1','play_card'),log('p2','choose_target'),
    log('p2','resolve_response'),log('p1','activate_ability',2,'dispatch_rejected'),
    log('p1','resolve_response'),log('p1','decline_this_window'),
  ]};
  expect(decisionHistory(match,'p1',names,new Map())).toEqual(['你 · 提交出牌','你 · 发动响应','你 · 放弃响应']);
  expect(decisionHistory(match,undefined,names,new Map())).toEqual([]);
});
it('uses projected targets, signed values and a single entry per event',()=>{
  const delta={eventId:'d',seq:2,kind:'resource_delta' as const,actorPlayerId:'p1',
    targetPlayerIds:['p2'],resource:'VP' as const,delta:1};
  expect(effectHistory([delta,delta,{eventId:'e',seq:3,kind:'skill_effect_feedback',cardName:'骑乘',cardInstanceId:'s',
    targetPlayerIds:['p1'],powerDelta:-2}],names,new Map([['s',{instanceId:'s',definitionId:'def',name:'骑乘',cardType:'技能',ownerLabel:'甲',visibility:'公开',rulesSummaryZh:''}]]))).toEqual(['乙 · 战果 +1','甲 · 骑乘 · 威力 -2']);
});
it('renders hand_all_dark_fallback broadcast in effectHistory, battle journal, and VFX router', () => {
  const ev = {
    eventId: 'evt:all-dark:1',
    seq: 4,
    kind: 'hand_all_dark_fallback' as const,
    actorPlayerId: 'p1',
    targetPlayerIds: ['p1'],
    locationId: 'shinto' as const,
    summaryZh: '因事件牌限制该玩家无法全部明置打牌',
    visibility: 'public' as const,
  };
  expect(effectHistory([ev], names, new Map())).toEqual(['甲 · 因事件牌限制该玩家无法全部明置打牌']);
  const journal = recentJournalEffects([ev], {
    playerLabelById: names,
    locationLabelById: new Map([['shinto', '新都']]),
    cardsById: new Map(),
  });
  expect(journal).toHaveLength(1);
  expect(journal[0]).toMatchObject({
    type: 'hand_all_dark_fallback',
    message: '因事件牌限制该玩家无法全部明置打牌',
    actorLabel: '甲',
  });
  const routed = routeProjectedVisualEvents({
    matchScope: 's1',
    recentVisualEvents: [ev],
    lastSeq: 0,
    players: [{ id: 'p1', masterName: '卫宫切嗣' } as never],
    cardsById: new Map(),
    anchors: {
      measureCard: () => null,
      measurePlayer: () => null,
      measureLocation: () => null,
      measureCommandSeals: () => null,
    },
  });
  expect(routed.events).toEqual([
    expect.objectContaining({
      kind: 'skill_effect_feedback',
      playerId: 'p1',
      playerName: '卫宫切嗣',
      summaryZh: '因事件牌限制该玩家无法全部明置打牌',
    }),
  ]);
});
