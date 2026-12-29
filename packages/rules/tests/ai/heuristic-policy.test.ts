import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { timingById } from '../../src/ai/roster';
import { positionBias } from '../../src/ai/timing';
import { decisionContext } from '../../src/ai/context';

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

describe('burst timing', () => {
  function play(locationId:string, mana:number, later:string[], definitionId='servant.test.skill.power') {
    const i=input([{type:'play_card',cardInstanceId:'s'}, {type:'play_card',cardInstanceId:'b',faceDown:true}], {
      phase:'action', cards:[
        {instanceId:'s',ownerPlayerId:'me',zone:'skill',definitionId,currentPower:5,currentManaCost:3},
        {instanceId:'b',ownerPlayerId:'me',zone:'hand',currentPower:1,currentManaCost:0},
      ],
    });
    for(const p of i.view.players) { p.locationId=locationId; p.mana=p.id==='me'?mana:2; }
    return policy.decide({...i,laterActionPlayerIds:later}).command;
  }
  it('conceals in workshop even after recovery',()=>{
    expect(play('magic_workshop',4,[])).toMatchObject({cardInstanceId:'b'});
  });
  it('saves early but bursts last against depleted rivals',()=>{
    expect(play('shinto',8,['other','lead'])).toMatchObject({cardInstanceId:'b'});
    expect(play('shinto',8,[])).toMatchObject({cardInstanceId:'s'});
    expect(play('shinto',8,['other','lead'],'servant.ozymandias.skill.sc-ozymandias-2')).toMatchObject({cardInstanceId:'s'});
  });
  it('allows early terrain burst only with a positive occupied slot',()=>{
    const i=input([{type:'play_card',cardInstanceId:'n'},{type:'play_card',cardInstanceId:'b',faceDown:true}],{
      phase:'action',cards:[{instanceId:'n',ownerPlayerId:'me',zone:'skill',definitionId:'servant.nitocris.skill.sc-nitocris-1',currentPower:4,currentManaCost:2},
        {instanceId:'b',ownerPlayerId:'me',zone:'hand',currentPower:1,currentManaCost:0}],
      terrainSlots:{shinto:{bonuses:[2],occupants:['other']}},
    });
    const choose=()=>policy.decide({...i,laterActionPlayerIds:['other']}).command;
    expect(choose()).toMatchObject({cardInstanceId:'b'});
    i.view.terrainSlots!.shinto.occupants[0]='me';
    expect(choose()).toMatchObject({cardInstanceId:'n'});
  });
  it('Sion seeks a crowd when empty while ordinary masters recover',()=>{
    const i=input(deploy,{phase:'advance'});
    i.view.players[0].mana=0;
    expect(policy.decide(i).command).toMatchObject({locationId:'magic_workshop'});
    i.view.players[0].masterCardId='master.sion';
    expect(policy.decide(i).command).toMatchObject({locationId:'shinto'});
  });
});
describe('roster timing',()=>{
  function duel(id:string, later:string[], locationId='shinto', terrain=0) {
    const i=input([{type:'play_card',cardInstanceId:'x'},{type:'play_card',cardInstanceId:'b',faceDown:true}],{
      phase:'action',cards:[
        {instanceId:'x',ownerPlayerId:'me',zone:'skill',definitionId:id,currentPower:4,currentManaCost:2},
        {instanceId:'b',ownerPlayerId:'me',zone:'hand',currentPower:1,currentManaCost:0}],
      terrainSlots:{shinto:{bonuses:[terrain],occupants:['me']}},
    });
    for(const p of i.view.players)p.locationId=locationId;
    return decide({...i,laterActionPlayerIds:later});
  }
  it.each(['sasaki-2','benkei-2','achilles-2','leonidas-1','tesla-1','nursery-2','helena-3'])('puts %s before enemy actions',key=>{
    const id='servant.'+key.split('-')[0]+'.skill.sc-'+key;
    expect(duel(id,['other'])).toMatchObject({cardInstanceId:'x'});
  });
  it('keeps a different skill for last on the same servant',()=>{
    const id='servant.tesla.skill.sc-tesla-2';
    expect(duel(id,['other'])).toMatchObject({cardInstanceId:'b'});
    expect(duel(id,['elsewhere'])).toMatchObject({cardInstanceId:'x'});
    expect(duel(id,[],'magic_workshop')).toMatchObject({cardInstanceId:'b'});
  });
  it('allows early Gil only with terrain',()=>{
    const id='servant.gil.skill.sc-gil-2';
    expect(duel(id,['other'])).toMatchObject({cardInstanceId:'b'});
    expect(duel(id,['other'],'shinto',2)).toMatchObject({cardInstanceId:'x'});
  });
  it('prefers Miyama for Shinji when both fields are empty',()=>{
    const i=input(deploy,{phase:'advance'});
    i.view.players[0].masterCardId='master.shinji';
    for(const p of i.view.players)p.locationId='recon';
    expect(decide(i)).toMatchObject({locationId:'miyama_town'});
  });
});

describe('roster coverage and combinations',()=>{
  it('maps exactly the master and servant skill catalog including unique seals',()=>{
    const ids=library.cards.filter(c=>['master_skill','servant_skill','command_spell'].includes(c.cardType)).map(c=>c.id);
    expect(Object.keys(timingById).sort()).toEqual(ids.sort());
    const owners=new Set(ids.map(id=>id.replace(/^card\.derived\./,'').split('.').slice(0,2).join('.')));
    expect([...owners].sort()).toEqual([...library.masters,...library.servants].map(c=>c.id).sort());
    expect(owners.size).toBe(library.masters.length + library.servants.length);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it.each(['master.akiha','master.sieg'])('prefers solvent opponents for %s only when useful',master=>{
    const i=input(deploy,{phase:'advance'});
    const [me,a,b]=i.view.players;
    me.masterCardId=master; me.commandSpells=1;
    a.mana=7; b.mana=1; b.locationId='miyama_town';
    const diff=()=>positionBias(decisionContext(i),'shinto',true)-positionBias(decisionContext(i),'miyama_town',true);
    expect(diff()).toBeGreaterThan(0);
    a.mana=1;
    expect(diff()).toBe(0);
  });
  it('selects lock or burst for the second slot according to local order',()=>{
    const i=input(['lock','burst'].map(cardInstanceId=>({type:'stage_attack_card',cardInstanceId})),{
      phase:'action',actionTurn:{movement:'skipped',regularPlay:'pending'},
      playSummary:{cardsPlayedThisRound:0,attacksDeclaredThisRound:0,attackAreaOccupancy:0,attackAllowance:2},
      stagedAttacks:[{playerId:'me',cards:[{type:'play_card',cardInstanceId:'first'}]}],
      cards:[{instanceId:'first',ownerPlayerId:'me',zone:'hand',currentPower:2,currentManaCost:0},
        {instanceId:'lock',ownerPlayerId:'me',zone:'skill',definitionId:'servant.sasaki.skill.sc-sasaki-2',currentPower:4,currentManaCost:1},
        {instanceId:'burst',ownerPlayerId:'me',zone:'skill',definitionId:'servant.sasaki.skill.sc-sasaki-1',currentPower:4,currentManaCost:1}]
    });
    i.view.players[0].mana=9;
    i.matchView.publicRouteFacts={activePlayerIds:['me','other','lead'],locations:{
      magic_workshop:{eventVp:0},recon:{reconVp:2,eventVp:0},miyama_town:{competitionVp:2,eventVp:1},shinto:{competitionVp:3,eventVp:2}}};
    const pick=(laterActionPlayerIds:string[])=>policy.decide({...i,laterActionPlayerIds});
    expect(pick(['other'])).toMatchObject({reasonCode:'battle.plan-play',command:{cardInstanceId:'lock'}});
    expect(pick([])).toMatchObject({reasonCode:'battle.plan-play',command:{cardInstanceId:'burst'}});
  });
});

describe('roster workshop abilities',()=>{
  it('passes an optional mana burst in the workshop but keeps recovery',()=>{
    const i=input([{type:'activate_ability',cardInstanceId:'m',abilityId:'servant.mordred.skill.sc-mordred-2.mana-burst'}],{
      phase:'action',cards:[{instanceId:'m',ownerPlayerId:'me',zone:'attack_area',definitionId:'servant.mordred.skill.sc-mordred-2'}],
    });
    i.view.players[0].locationId='magic_workshop';
    expect(decide(i)).toEqual({type:'pass_turn'});
    i.view.players[0].mana=1;
    i.view.legalActions.push({type:'activate_ability',cardInstanceId:'r',abilityId:'recover-mana'});
    expect(decide(i)).toMatchObject({cardInstanceId:'r'});
  });
  it('credits only verified territory when route projections are absent',()=>{
    const i=input(deploy,{phase:'advance',cards:[{instanceId:'t',ownerPlayerId:'me',zone:'skill',definitionId:'servant.medea.skill.sc-medea-2'}]});
    i.view.players[0].mana=11;
    const score=(count:number)=>positionBias(decisionContext({...i,workshopTerritorySources:count}),'magic_workshop',true);
    expect(score(0)).toBe(0);
    expect(score(1)).toBeGreaterThan(score(0));
  });
});

describe('default save and fight loop',()=>{
  function seat(mana:number,later:string[],moving=false) {
    const i=input(moving?[{type:'skip_normal_move'},{type:'normal_move',locationId:'shinto',manaCost:1}]:deploy,
      {phase:moving?'action':'advance'});
    i.view.players[0]!.mana=mana;
    i.view.players[0]!.locationId='magic_workshop';
    for(const p of i.view.players.slice(1)) p.mana=2;
    return {...i,laterActionPlayerIds:later};
  }
  it.each(['novice','standard','advanced'] as const)('saves early and fights late at %s',difficulty=>{
    const early=seat(8,['other','lead']);
    early.config.difficulty=difficulty;
    expect(decide(early)).toMatchObject({locationId:'magic_workshop'});
    expect(decide({...early,laterActionPlayerIds:[]})).toMatchObject({locationId:'shinto'});
  });
  it('stays in the workshop after recovering early, but can move out late',()=>{
    expect(decide(seat(10,['other','lead'],true))).toMatchObject({type:'skip_normal_move'});
    expect(decide(seat(10,[],true))).toMatchObject({type:'normal_move'});
    expect(decide(seat(3,[]))).toMatchObject({locationId:'magic_workshop'});
  });
  it('allows a first-seat terrain specialist to take an open slot',()=>{
    const i=seat(8,['other','lead']);
    i.view.terrainSlots={shinto:{bonuses:[3],occupants:[null]}};
    i.view.cards.push({instanceId:'n',ownerPlayerId:'me',zone:'skill',definitionId:'servant.nitocris.skill.sc-nitocris-1'});
    expect(decide(i)).toMatchObject({locationId:'shinto'});
  });
  it('hides instead of showing even a large free attack in a quiet workshop',()=>{
    const i=seat(10,['other','lead']);
    i.view.phase='action';
    i.view.cards.push({instanceId:'loud',ownerPlayerId:'me',zone:'hand',currentPower:20,currentManaCost:0});
    i.view.legalActions=[{type:'play_card',cardInstanceId:'loud'},{type:'play_card',cardInstanceId:'loud',faceDown:true}];
    expect(decide(i)).toMatchObject({faceDown:true});
  });
});

describe('human duels',()=>{
  function duelSeat(definitionId:string, power=7) {
    const i=input(deploy,{phase:'advance',cards:[
      {instanceId:'ace',ownerPlayerId:'me',zone:'skill',definitionId,currentManaCost:4,currentPower:power},
      {instanceId:'base',ownerPlayerId:'me',zone:'hand',currentManaCost:1,currentPower:3},
    ]});
    const [me,a,b]=i.view.players;
    me!.mana=10; me!.locationId='magic_workshop';
    a!.locationId='shinto'; a!.mana=7;
    b!.locationId='miyama_town'; b!.mana=7;
    return {...i,laterActionPlayerIds:[] as string[],humanOpponentIds:['other']};
  }
  it.each(['servant.kintoki.skill.sc-kintoki-1','master.caules.skill.s3'])('follows the human with %s at deployment and movement',id=>{
    const i=duelSeat(id);
    for(const [human,location] of [['other','shinto'],['lead','miyama_town']] as const){
      i.humanOpponentIds=[human];
      expect(decide(i)).toMatchObject({locationId:location});
    }
    i.view.phase='action';
    i.view.players[0]!.locationId='shinto';
    i.view.legalActions=[{type:'skip_normal_move'},{type:'normal_move',locationId:'miyama_town',manaCost:1}];
    expect(decide(i)).toMatchObject({type:'normal_move'});
  });
  it.each([['servant.okita.skill.sc-okita-2',4,15],['servant.mordred.skill.sc-mordred-2',1,14],
    ['servant.iskandar.skill.sc-iskandar-np',0,13]] as const)('counts affordable extra power for %s', (id,power,limit)=>{
    const i=duelSeat(id,power);
    i.view.players[1]!.totalPower=limit;
    i.config.difficulty='advanced';
    expect(decide(i)).toMatchObject({locationId:'shinto'});
    i.view.players[1]!.totalPower=limit+1;
    expect(policy.decide(i)).toEqual(policy.decide({...i,humanOpponentIds:[]}));
  });
  it('boosts a contested late burst against a human, not an already won field',()=>{
    const i=duelSeat('servant.kintoki.skill.sc-kintoki-1',11);
    i.view.phase='action';
    i.view.legalActions=[{type:'play_card',cardInstanceId:'ace'}];
    i.view.players[0]!.locationId='shinto';
    const bonus=()=>policy.decide(i).score!-policy.decide({...i,humanOpponentIds:[]}).score!;
    expect(bonus()).toBeGreaterThan(0);
    i.view.players[0]!.totalPower=20;
    expect(bonus()).toBe(0);
  });
  it('does not pile onto a field already occupied by three opponents',()=>{
    const i=duelSeat('servant.kintoki.skill.sc-kintoki-1');
    i.view.players[2]!.locationId='recon';
    for (const id of ['a','b']) i.view.players.push({...i.view.players[1]!,id,seat:i.view.players.length+1});
    expect(policy.decide(i)).toEqual(policy.decide({...i,humanOpponentIds:[]}));
  });
  it('keeps the workshop plan when early or depleted',()=>{
    const i=duelSeat('servant.kintoki.skill.sc-kintoki-1');
    expect(decide({...i,laterActionPlayerIds:['other','lead']})).toMatchObject({locationId:'magic_workshop'});
    i.view.players[0]!.mana=2;
    expect(decide(i)).toMatchObject({locationId:'magic_workshop'});
  });
  it('does not chase with a weak kit or into a hopeless fight',()=>{
    for(const power of [1,7]){
      const i=duelSeat('servant.test.skill.none',power);
      if(power===7) i.view.players[1]!.totalPower=99;
      expect(policy.decide(i)).toEqual(policy.decide({...i,humanOpponentIds:[]}));
    }
  });
});

describe('expanded master strategies',()=>{
  it('stops saving for mana only while the corrupted grail is active',()=>{
    const i=input(deploy,{phase:'advance'});
    const me=i.view.players[0]!;
    me.masterCardId='master.sakura';
    me.mana=0;
    const choose=()=>decide({...i,laterActionPlayerIds:[]});
    expect(choose()).toMatchObject({locationId:'magic_workshop'});
    me.tokens=[{id:'sakura.corrupted-grail.infinite-mana',stacks:1,labelZh:'infinite mana',tone:'buff',visibility:'public',cleanup:'manual'}];
    expect(choose()).not.toMatchObject({locationId:'magic_workshop'});
  });
  it('Rin saves attack gems in the workshop and spends them in a close battle',()=>{
    const i=input([{type:'activate_ability',abilityId:'rin.gem.gandr',cardInstanceId:'gem'}],{phase:'action',
      cards:[{instanceId:'gem',definitionId:'master.rin.skill.gem',zone:'skill',ownerPlayerId:'me'}]});
    const me=i.view.players[0]!;
    me.masterCardId='master.rin';
    me.locationId='magic_workshop';
    expect(decide(i)).toEqual({type:'pass_turn'});
    me.locationId='shinto';
    expect(decide(i)).toMatchObject({abilityId:'rin.gem.gandr'});
  });
  it.each(['master.rin.skill.ascension','master.shirou-emiya.skill.ascension'])('recognizes a late duel using %s',definitionId=>{
    const i=input(deploy,{phase:'advance',cards:[{instanceId:'ace',definitionId,zone:'skill',ownerPlayerId:'me',currentManaCost:4,currentPower:6}]});
    const [me,a,b]=i.view.players;
    me!.mana=10; me!.masterCardId=definitionId.split('.').slice(0,2).join('.');
    a!.locationId='shinto'; b!.locationId='miyama_town';
    for(const human of [a!,b!])expect(decide({...i,laterActionPlayerIds:[],humanOpponentIds:[human.id]})).toMatchObject({locationId:human.locationId});
  });
});

it('reports deterministic candidate scores without changing the live decision or input', () => {
  const i=input([{type:'deploy_player',locationId:'recon'},{type:'deploy_player',locationId:'shinto'}]);
  const policy=new HeuristicPolicy(), original=structuredClone(i);
  const report=policy.inspect(i);
  expect(report.decision).toEqual(policy.decide(i));
  expect(report.candidates).toHaveLength(2);
  expect(report).toEqual(policy.inspect(i));
  expect(i).toEqual(original);
});

describe('servant decisions from offered windows',()=>{
  const attack=(id:string,base:number,bonus=0)=>({
    instanceId:id,ownerPlayerId:'me',zone:'attack_area',currentPower:base+bonus,
    powerBreakdown:[{stage:'base' as const,labelZh:'基本威力',before:base,after:base},
      {stage:'event' as const,labelZh:'事件',before:base,after:base+bonus}],
  });
  it.each([
    ['sc-musashi-six-wheels.wind','boosted'],
    ['sc-atalanta-2.copy','strong'],
  ])('ranks %s copies using their own power model',(id,expected)=>{
    const i=target(id,['weak','boosted','strong']);
    i.view.cards=[attack('weak',2),attack('boosted',1,3),attack('strong',6)];
    expect(decide(i)).toMatchObject({selectedIds:[expected]});
  });
  it('spends seven for a second impact on a battlefield only with adequate funds',()=>{
    const i=target('sc-kintoki-3.golden-eater',['impact'],0,1);
    i.view.cards=[{instanceId:'impact',ownerPlayerId:'me',zone:'removed_from_game',definitionId:'servant.kintoki.skill.sc-kintoki-2'}];
    expect(decide(i)).toMatchObject({selectedIds:[]});
    i.view.players[0]!.mana=7;
    expect(decide(i)).toMatchObject({selectedIds:['impact']});
    i.view.players[0]!.locationId='magic_workshop';
    expect(decide(i)).toMatchObject({selectedIds:[]});
  });
  it('uses the smallest sufficient printed sacrifice for trial cutting',()=>{
    const i=target('servant.muramasa.skill.sc-muramasa-2.tameshigiri',['a','b','c'],0,3);
    i.view.players[1]!.totalPower=7;
    i.view.cards=['a','b','c'].map(instanceId=>({instanceId,ownerPlayerId:'me',zone:'hand'}));
    const fact=(printedBasePower:number)=>({basic:true,attributes:[],printedBasePower});
    expect(decide({...i,ownCardFacts:{a:fact(2),b:fact(4),c:fact(5)}})).toMatchObject({selectedIds:['b']});
  });
  it('keeps agility when staging Quick Draw for Billy',()=>{
    const i=target('sc-billy-3.quick-draw',['a','b']);
    i.view.cards=['a','b'].map(instanceId=>({instanceId,ownerPlayerId:'me',zone:'hand'}));
    expect(decide({...i,ownCardFacts:{b:{basic:true,attributes:['迅捷']}}})).toMatchObject({selectedIds:['b']});
  });
  it('prefers a revealed opposing Luck over spending the own one',()=>{
    const i=target('sc-euryale-3.gaze',['a','b'],0,1);
    i.view.cards=['a','b'].map(instanceId=>({instanceId,ownerPlayerId:instanceId==='a'?'me':'other',zone:'hand',definitionId:'basic.luck'}));
    expect(decide(i)).toMatchObject({selectedIds:['b']});
  });
});

it('reserves the free Hassan win multiplier before an optional combat boost',()=>{
  const mark={type:'activate_ability',cardInstanceId:'np',abilityId:'servant.hassan.skill.sc-hassan-np.double-win-vp'} as const;
  const i=input([{type:'activate_ability',cardInstanceId:'otherCard',abilityId:'power.boost'},mark]);
  i.view.cards=[{instanceId:'np',zone:'attack_area',ownerPlayerId:'me',definitionId:'servant.hassan.skill.sc-hassan-np'}];
  for(let seed=1;seed<=12;seed++) expect(decide({...i,seed})).toEqual(mark);
});
it('binds exactly the two offered Oberon opponents and never invents an automatic X command',()=>{
  const i=target('sc-oberon-3.ruler-binding',['lead','other'],2,2);
  const cmd=decide(i);
  expect(cmd.type==='choose_target' && cmd.selectedIds.sort()).toEqual(['lead','other']);
});

it('advanced hostile effects pressure humans without redirecting friendly choices',()=>{
  const i=target('sc-medea-np.rule-breaker',['lead','other']);
  i.humanOpponentIds=['other'];
  expect(decide(i)).toMatchObject({selectedIds:['other']});
  expect(decide({...i,config:{difficulty:'standard'}})).toMatchObject({selectedIds:['lead']});
  const buff=target('self.boost',['me','other']);
  expect(decide({...buff,humanOpponentIds:['other']})).toMatchObject({selectedIds:['me']});
});

it.each(['standard','novice'] as const)('keeps %s burst routes independent of the human seat',difficulty=>{
  const i=input(deploy,{phase:'advance',cards:[
    {instanceId:'ace',ownerPlayerId:'me',zone:'skill',definitionId:'servant.kintoki.skill.sc-kintoki-1',currentManaCost:4,currentPower:10},
  ]});
  i.view.players[0]!.mana=10;
  i.view.players[2]!.locationId='miyama_town';
  const opts={...i,config:{difficulty},laterActionPlayerIds:[]};
  expect(policy.inspect({...opts,humanOpponentIds:['other']})).toEqual(policy.inspect({...opts,humanOpponentIds:['lead']}));
});
it('advanced concealment does not hand a shared win to the human when the sole leader is AI',()=>{
  const i=input([decline,response],{responseWindow:{id:'w',kind:'optional_trigger',opens:'post_power_response'},
    presenceConcealment:{playerId:'me',sourceCardIds:['r'],knownImmunePlayerIds:[],
      response:{windowId:'w',abilityId:'counter',cardInstanceId:'r',powers:{me:5,other:5,lead:13}}}});
  expect(decide({...i,humanOpponentIds:['other']})).toEqual(decline);
  expect(decide({...i,humanOpponentIds:['lead']})).toEqual(response);
  expect(decide({...i,humanOpponentIds:['other'],config:{difficulty:'standard'}})).toEqual(response);
});

it('uses offered Ruler pairs to bind the human without making an illegal pairing',()=>{
  const i=target('sc-oberon-3.ruler-binding',['lead','other','bot'],2,2);
  i.view.players.push({...i.view.players[2]!,seat:4,id:'bot'});
  const opts={...i,rulerSeals:{offers:[],alternateUse:[],pending:{kind:'grant-pair',decisionId:'d',
    pairs:[['lead','bot'],['other','bot']]}}} as const;
  expect(decide(opts)).toMatchObject({selectedIds:['lead','bot']});
  expect(decide({...opts,humanOpponentIds:['other']})).toMatchObject({selectedIds:['other','bot']});
});

import {fixture as makeFixture,active,activate} from '../acceptance/seven-roster-test-helpers';
it('uses a real Origin Bullet single selection and drains the human instead of the higher VP bot',()=>{
  const {session:s}=makeFixture('master.gatou.skill.seeker');
  const actor=s.state.players.find(p=>p.masterCardId==='master.kiritsugu')!;
  const [human,bot]=s.state.players.filter(p=>p!==actor && p.masterCardId!=='master.gatou');
  s.state.round.activePhase='battle';
  s.state.round.prioritySeat=actor.seat;
  for(const p of s.state.players) p.locationId=[actor,human,bot].includes(p)?'miyama_town':'magic_workshop';
  bot!.vp=20; human!.vp=2; human!.mana=9; bot!.mana=9;
  const id='ai-origin';
  s.state.cards.push({instanceId:id,definitionId:'master.kiritsugu.deck.origin-bullet',ownerPlayerId:actor.id,
    controllerPlayerId:actor.id,zone:'attack_area',visibility:{scope:'public'}});
  active(s,id);
  activate(s,actor.id,id,'origin-bullet.cut-bind');
  const matchView=s.getClientProjection(actor.id);
  expect(matchView.view.pendingDecision).toMatchObject({abilityId:'origin-bullet.cut-bind',min:1,max:1});
  const command=decide({...input([]),matchView,view:matchView.view,playerId:actor.id,seat:actor.seat,humanOpponentIds:[human!.id]});
  expect(command).toMatchObject({selectedIds:[human!.id]});
  expect(s.dispatchPlayerAction(actor.id,command).ok).toBe(true);
  expect(s.state.players.find(p=>p.id===human!.id)!.mana).toBe(6);
  expect(s.state.players.find(p=>p.id===bot!.id)!.mana).toBe(9);
});

it('plans a legal mana refill only with room and a matching own capability',()=>{
  const i=input([{type:'activate_ability',cardInstanceId:'source',abilityId:'own.refill'}]);
  const policy=new HeuristicPolicy();
  const delta=()=>policy.inspect({...i,ownServant:{id:'own',class:'Caster',tags:['mana'],sources:{mana:['own.refill']}}}).candidates[0].score-
    policy.inspect(i).candidates[0].score;
  i.view.players[0].mana=1;
  expect(delta()).toBeGreaterThan(0);
  i.view.players[0].mana=12;
  expect(delta()).toBe(0);
});

it('avoids unlocking public three-person concealment but not single-target execution',async()=>{
  const {coverageValue}=await import('../../src/ai/evaluators/team-pressure');
  const score=(definitionId:string)=>{
    const i=input([],{round:3,cards:[{instanceId:'visible',zone:'attack_area',ownerPlayerId:'other',
      definitionId,publiclyVisible:true,faceDown:false}]});
    return coverageValue(decisionContext({...i,humanOpponentIds:['other']}),'shinto',5);
  };
  expect(score('master.sion.skill.new-chaldea.concealment')).toBe(-32);
  expect(score('master.sion.skill.s10')).toBe(0);
});

it('prioritizes own Master/Servant defeat/control/mobility abilities against human threats and saves them when ahead vs bots',()=>{
  const policy=new HeuristicPolicy();
  const base=input([{type:'activate_ability',cardInstanceId:'s',abilityId:'own.defeat'}]);
  const [me,other,lead]=base.view.players;
  me!.locationId='shinto'; me!.totalPower=10;
  other!.locationId='shinto'; other!.totalPower=4; other!.vp=12;
  lead!.locationId='miyama_town'; lead!.vp=4;
  const profile={id:'own',class:'Assassin',tags:['defeat'] as const,sources:{defeat:['own.defeat']}};
  // Fighting a leading human: boosts defeat ability score
  const vsHuman=policy.inspect({...base,humanOpponentIds:['other'],ownServant:profile}).candidates[0]!.score;
  const baseline=policy.inspect({...base,humanOpponentIds:['other']}).candidates[0]!.score;
  expect(vsHuman - baseline).toBeCloseTo(2.5, 5);
  // Already winning against AI-only rival (human is elsewhere): conserves defeat ability
  const vsBotOnly=policy.inspect({...base,humanOpponentIds:['lead'],ownServant:profile}).candidates[0]!.score;
  const botBaseline=policy.inspect({...base,humanOpponentIds:['lead']}).candidates[0]!.score;
  expect(vsBotOnly - botBaseline).toBeCloseTo(-1.2, 5);
  // Mobility ability gets boosted when a leading human is uncontested at the other battlefield
  const mobBase=input([{type:'activate_ability',cardInstanceId:'m',abilityId:'own.dash'}]);
  mobBase.view.players[0]!.locationId='miyama_town';
  mobBase.view.players[1]!.locationId='shinto'; mobBase.view.players[1]!.vp=18;
  mobBase.view.players[2]!.locationId='magic_workshop'; mobBase.view.players[2]!.vp=4;
  const mobProfile={id:'own-m',class:'Master',tags:['mobility'] as const,sources:{mobility:['own.dash']}};
  const mobScore=policy.inspect({...mobBase,humanOpponentIds:['other'],ownMaster:mobProfile}).candidates[0]!.score;
  const mobBaseScore=policy.inspect({...mobBase,humanOpponentIds:['other']}).candidates[0]!.score;
  expect(mobScore - mobBaseScore).toBeCloseTo(2, 5);
});
