import { describe, expect, it } from 'vitest';
import type { AbilityPlayerView, LegalAction } from '../../src/ability/types';
import type { MatchClientState } from '../../src/match-session';
import { createAiPublicMemory, createAiRandom, evaluateParticipation, defaultArchetype, mergeIntent, strategyProfile, HeuristicPolicy, type AiDecisionInput } from '../../src/ai';

const policy = new HeuristicPolicy();
function input(actions: LegalAction[], changes: Partial<AbilityPlayerView> = {}): AiDecisionInput {
  const view: AbilityPlayerView = {
    phase: 'battle', round: 2, revision: 42,
    players: ['me', 'other', 'lead'].map((id, index) => ({
      id, seat: index + 1, vp: index === 2 ? 14 : 3, mana: 5, manaCap: 12,
      masterCardId: id, handCount: 4, deckCount: 5, totalPower: 4, locationId: 'shinto',
    })),
    cards: [], legalActions: actions, ...changes,
  };
  const matchView: MatchClientState = {
    view, priorityPlayerId: 'me', matchId: 'test', humanPlayerId: 'other', round: view.round, phase: view.phase,
    directives: [], zones: [], logs: [], battleBreakdowns: [], interactionWindows: [], replay: [], finalRanking: [],
    contentPack: { id: 'test', version: 1, definitionHash: 'test' },
  };
  return { playerId: 'me', seed: 11, seat: 1, matchView, view, memory: createAiPublicMemory(),
    config: { difficulty: 'advanced', archetype: 'balanced' } };
}
const deploy: LegalAction[] = ['shinto', 'miyama_town', 'magic_workshop'].map(locationId =>
  ({ type: 'deploy_player', locationId, maxTerrainBid: 10 }));
const response = { type: 'resolve_response', windowId: 'w', abilityId: 'counter', cardInstanceId: 'r' } as const;
const decline = { type: 'decline_this_window', windowId: 'w' } as const;
function target(abilityId: string, candidates: string[], min = 1, max = 1) {
  const data = { candidates, min, max };
  return input([{ type: 'choose_target', decisionId: 'd', ...data }], { pendingDecision: { id: 'd', abilityId, ...data } });
}
function decide(i: AiDecisionInput) { return policy.decide(i).command; }

describe('projection-only AI', () => {
  it('replays decisions without changing the input, partitions random streams by seed, seat and revision', () => {
    const i = input(deploy, { phase: 'advance' });
    i.config.difficulty = 'novice';
    const before = structuredClone(i);
    expect(policy.decide(i)).toEqual(new HeuristicPolicy().decide(i));
    expect(i).toEqual(before);
    const rolls = [createAiRandom(1,1,1), createAiRandom(2,1,1), createAiRandom(1,2,1), createAiRandom(1,1,2)];
    expect(new Set(rolls.map(next => next())).size).toBe(4);
  });

  it('uses only available deployments, avoids closures and never spends the last VP', () => {
    const i = input(deploy.slice(0,2), { phase: 'advance' });
    i.matchView.currentSituation = { id:'s', name:'s', rulesText:'', manaRecovery: 2, effects: [
      { id:'s:entry:miyama_town', sourceId:'s', label:'', detail:'', kind:'restriction', status:'active' },
    ] };
    i.view.players[0]!.vp = 1;
    expect(decide(i)).toEqual(deploy[0]);
  });
  it('bids only projected amounts, preserves last VP, and responds to extra events', () => {
    const i = input([0,1,2].map(terrainBid => ({type:'deploy_player', locationId:'shinto', maxTerrainBid:2, terrainBid})));
    expect(decide(i)).toMatchObject({terrainBid:1});
    i.view.players[0]!.vp = 1;
    expect(decide(i)).toMatchObject({terrainBid:0});
    i.view.legalActions.push({type:'deploy_player',locationId:'miyama_town'});
    expect(decide(i)).toMatchObject({locationId:'miyama_town'});
    i.matchView.currentSituation = { id:'s', name:'s', rulesText:'', manaRecovery:2, effects:[
      {id:'s:event:shinto',sourceId:'s',label:'新都明置事件 +2',detail:'',kind:'event',status:'resolved'},
    ]};
    expect(decide(i)).toMatchObject({locationId:'shinto',terrainBid:0});
  });
  it('scores visible hand attribute synergy and preserves mana before the climax', () => {
    const i = input([{type:'play_card',cardInstanceId:'a'}, {type:'play_card',cardInstanceId:'a',faceDown:true}], {
      cards:[{instanceId:'a', ownerPlayerId:'me', zone:'hand', currentPower:3, currentManaCost:4, definitionId:'basic.strength.3'}],
    });
    expect(decide(i)).toMatchObject({faceDown:true});
    i.matchView.currentSituation = { id:'s',name:'s',rulesText:'',manaRecovery:2,effects:[
      {id:'s:power',sourceId:'s',label:'力量攻击 +3',detail:'',kind:'power',status:'active'},
    ]};
    expect(decide(i)).toEqual(i.view.legalActions[0]);
    delete i.matchView.currentSituation;
    i.view.round = 9;
    expect(decide(i)).toEqual(i.view.legalActions[0]);
  });
  it('ignores stale intent, does not leak owner-only events, and keeps profiles immutable', () => {
    const i = input(deploy.slice(0,2));
    const profile = strategyProfile(i.config);
    expect(defaultArchetype('Berserker')).toBe('aggressive');
    expect(defaultArchetype('Caster')).toBe('builder');
    expect(defaultArchetype('Assassin')).toBe('control');
    const intent = {round:2,weightDeltas:{aggression:4},preferredLocations:['shinto'],dialogue:'go'};
    expect(mergeIntent(profile,intent).aggression).toBe(2);
    expect(profile.aggression).toBe(1);
    expect(policy.decide({...i,intent})).toMatchObject({dialogue:'go',command:{locationId:'shinto'}});
    expect(policy.decide({...i,intent:{...intent,round:1}})).toEqual(policy.decide(i));
    const event = {eventId:'1',seq:1,kind:'card_played' as const,actorPlayerId:'other'};
    expect(createAiPublicMemory({recentVisualEvents:[
      {...event,visibility:'public'},{...event,visibility:'owner_only'},event,
    ]}).knownThreats).toEqual({other:1});
  });
  it('builders replenish scarce mana while aggressive players contest open ground', () => {
    const i = input(deploy, {phase:'advance'});
    i.view.players[0]!.mana = 2;
    i.config.archetype = 'builder';
    expect(decide(i)).toMatchObject({locationId:'magic_workshop'});
    i.config.archetype = 'aggressive';
    expect(decide(i)).toMatchObject({locationId:'miyama_town'});
  });
  it('respects mandatory staging even when hopeless and confirms instead of cancelling', () => {
    const stage = { type:'stage_attack_card', cardInstanceId:'weak', faceDown:true } as const;
    const i = input([stage, { type:'cancel_staged_attack' }], { phase:'action', actionTurn:{movement:'skipped',regularPlay:'pending'} });
    i.view.players[1]!.totalPower = 50;
    expect(decide(i)).toEqual(stage);
    i.view.legalActions.push({type:'confirm_staged_attack'});
    expect(decide(i)).toEqual({type:'confirm_staged_attack'});
  });
  it('saves optional resources in a hopeless battle, pays a bounded X in a close climax', () => {
    const i = input([{ type:'activate_ability', cardInstanceId:'mine', abilityId:'power-boost',
      variableCosts:[{name:'X',min:1,max:4}] }]);
    i.view.players[1]!.totalPower = 30;
    expect(decide(i)).toEqual({type:'pass_turn'});
    i.view.players[1]!.totalPower = 6;
    i.view.round = 10;
    expect(decide(i)).toMatchObject({type:'activate_ability',variables:{X:3}});
  });
  it('chooses self for buffs, leader for disruption, and does not invent unavailable targets', () => {
    expect(decide(target('buff',['lead','me']))).toMatchObject({selectedIds:['me']});
    expect(decide(target('debuff',['me','other','lead']))).toMatchObject({selectedIds:['lead']});
    expect(decide(target('destroy',['other']))).toMatchObject({selectedIds:['other']});
  });
  it('picks distinct targets under a joint mana budget even when the strongest card would strand the second pick', () => {
    const i = target('replay',['a','b','b','c'],2,3);
    i.view.pendingDecision!.playBudget = {mana:4,costs:{a:4,b:2,c:2}};
    i.view.cards = ['a','b','c'].map(instanceId => ({instanceId,ownerPlayerId:'me',zone:'hand',currentPower:instanceId==='a'?10:3}));
    const cmd = decide(i);
    expect(cmd.type === 'choose_target' && cmd.selectedIds.sort()).toEqual(['b','c']);
  });
  it('respects zero minimum and zero maximum', () => {
    expect(decide(target('buff',['me'],0,0))).toMatchObject({selectedIds:[]});
  });
  it('answers a mandatory window even in a lost battle, weighs optional windows both ways', () => {
    const i = input([response], {responseWindow:{id:'w',kind:'battle',opens:'power'}});
    i.view.players[1]!.totalPower = 99;
    expect(decide(i)).toEqual(response);
    i.view.legalActions.push(decline);
    expect(decide(i)).toEqual(decline);
    i.view.players[1]!.totalPower = 4;
    expect(decide(i)).toEqual(response);
  });
  it('evaluates participation but never injects a legacy D5 command into the host-adjudicated flow', () => {
    const i = input([]);
    expect(evaluateParticipation(i)).toBe(true);
    i.view.players[1]!.totalPower = 10;
    expect(evaluateParticipation(i)).toBe(true);
    i.view.players[1]!.totalPower = 30;
    expect(evaluateParticipation(i)).toBe(false);
    expect(decide(i)).toEqual({type:'pass_turn'});
    i.view.players[1]!.locationId = 'recon';
    expect(evaluateParticipation(i)).toBe(true);
  });
  it('does not waste free-movement seals on an already won battlefield or roll past forced choices', () => {
    const i = input([{type:'activate_ability',cardInstanceId:'seal',abilityId:'command-spell.free-move'}], {round:11});
    expect(decide(i)).toEqual({type:'pass_turn'});
    const choice = target('discard',['lead'],1);
    choice.view.pendingDecision!.playBudget = {mana:1,costs:{}};
    expect(() => decide(choice)).toThrow(/feasible/);
  });
  it('filters invalid payments and honours each lower bound under a combined X/Y budget', () => {
    const i = input([{type:'activate_ability',cardInstanceId:'source',abilityId:'boost',variableCosts:[
      {name:'X',min:2,max:10},{name:'Y',min:3,max:5},
    ]}]);
    expect(decide(i)).toMatchObject({variables:{X:2,Y:3}});
    i.view.players[0]!.mana = 4;
    expect(decide(i)).toEqual({type:'pass_turn'});
  });
  it('falls back to a feasible deployment if a malformed quote exceeds the projected maximum', () => {
    const i = input([{type:'deploy_player',locationId:'shinto',terrainBid:1,maxTerrainBid:0},
      {type:'deploy_player',locationId:'shinto',terrainBid:0,maxTerrainBid:0}]);
    expect(decide(i)).toEqual(i.view.legalActions[1]);
  });
  it('rejects a mismatched viewer seat, stuck window, and attempts to pass for another player', () => {
    const i = input([]);
    expect(() => decide({...i,seat:2})).toThrow(/seat/);
    i.matchView.priorityPlayerId = 'lead';
    expect(() => decide(i)).toThrow(/feasible/);
    i.view.responseWindow = {id:'w',kind:'battle',opens:'power'};
    expect(() => decide(i)).toThrow(/feasible/);
  });
});

describe('Assassin power matching', () => {
  const stage = (cardInstanceId: string, faceDown?: boolean): LegalAction =>
    ({ type: 'stage_attack_card', cardInstanceId, ...(faceDown ? { faceDown } : {}) });
  const source = stage('conceal');
  const stronger = stage('heavy');
  const low = stage('low');
  const blind = stage('low', true);
  function position(actions: LegalAction[]) {
    const i = input(actions, { phase: 'action', actionTurn: { movement: 'moved', regularPlay: 'pending' } });
    i.config.difficulty = 'standard';
    i.view.players[0]!.mana = 8;
    i.view.players[0]!.totalPower = 1;
    i.view.players[1]!.totalPower = 5;
    i.view.players[2]!.totalPower = 13;
    i.view.cards = [
      { instanceId:'conceal', ownerPlayerId:'me', zone:'skill', currentPower:4, currentManaCost:3 },
      { instanceId:'heavy', ownerPlayerId:'me', zone:'hand', currentPower:6, currentManaCost:2 },
      { instanceId:'low', ownerPlayerId:'me', zone:'hand', currentPower:2, currentManaCost:1 },
    ];
    i.view.presenceConcealment = { playerId: 'me', sourceCardIds: ['conceal'], knownImmunePlayerIds: [] };
    return i;
  }
  it('stages Concealment and an attack face-down to avoid overshooting the 5-power partner', () => {
    const i = position([stronger, low, blind, source]);
    expect(policy.decide(i)).toMatchObject({ command:source, reasonCode:'action.presence-match' });
    i.view.stagedAttacks = [{ playerId:'me', cards:[{type:'play_card',cardInstanceId:'conceal',slotKind:'ordinary'}] }];
    i.view.legalActions = [stronger, low, blind];
    expect(policy.decide(i).command).toEqual(blind);
  });

  it('does not force a match through known immunity, an absent same-field peer, or a missing power', () => {
    for (const variant of ['immune','elsewhere','unknown'] as const) {
      const i = position([stronger, low, blind, source]);
      if (variant === 'immune') i.view.presenceConcealment!.knownImmunePlayerIds.push('lead');
      if (variant === 'elsewhere') i.view.players[1]!.locationId = 'miyama_town';
      if (variant === 'unknown') delete i.view.players[1]!.totalPower;
      expect(policy.decide(i).reasonCode).not.toBe('action.presence-match');
    }
  });

  it('activates the real offer to turn a power tie into a shared win, but skips a protected leader', () => {
    const conceal = { ...response, abilityId:'real-presence' };
    const i = position([decline, conceal]);
    i.view.phase = 'battle';
    i.view.players[0]!.totalPower = 5;
    i.view.responseWindow = { id:'w', kind:'optional_trigger', opens:'post_power_response' };
    i.view.presenceConcealment!.response = { windowId:'w', abilityId:'real-presence', cardInstanceId:'r', powers:{me:5,other:5,lead:13} };
    expect(decide(i)).toEqual(conceal);
    i.view.presenceConcealment!.knownImmunePlayerIds.push('lead');
    expect(decide(i)).toEqual(decline);
  });
});
