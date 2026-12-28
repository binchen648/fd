import { expect, it } from 'vitest';
import { createAiPublicMemory, HeuristicPolicy } from '../../src/ai';
import type { AbilityCommand } from '../../src/ability/types';
import { projectCurrentPlayerPowers } from '../../src/core/combat-resolver';
import { createPostOpeningSession, humans, type Session } from '../acceptance/seven-roster-test-helpers';

const riding = 'servant.drake.skill.sc-drake-1';
const standard = { difficulty:'standard', archetype:'balanced' } as const;
const ai = new HeuristicPolicy();
function choose(s: Session, id: string, laterActionPlayerIds?: string[]) {
  const matchView = s.getClientProjection(id);
  return ai.decide({ playerId:id, seat:matchView.view.players.find(p=>p.id===id)!.seat, seed:1,
    config:standard, memory:createAiPublicMemory(matchView), view:matchView.view, matchView,
    ...(laterActionPlayerIds ? {laterActionPlayerIds} : {}) });
}
function send(s: Session, id: string, a: AbilityCommand) {
  const r = s.dispatchPlayerAction(id,a);
  expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
}
function setup(kind: 'drake' | 'olga-marie' | 'artoria-alt', round = 1, bots = false, maxActionsPerPlayer = 2) {
  const s = createPostOpeningSession({ seed:20260904, humanPlayerIds:bots?[]:humans, maxActionsPerPlayer });
  const state = s.state;
  const source = state.cards.find(c=>c.definitionId === (kind==='drake' ? riding : kind==='artoria-alt' ? 'servant.artoria-alt.skill.sc-artoria-alt-1' : 'master.olga-marie.command-spell'))!;
  expect(source).toBeDefined();
  const me = state.players.find(p=>p.id===source.controllerPlayerId)!;
  const rival = state.players.find(p=>p.id!==me.id)!;
  state.round.roundNumber=round;
  state.round.activePhase='action';
  state.round.prioritySeat=me.seat;
  delete state.currentSituationCardId;
  state.eventPlacements=[];
  state.currentSituationModifiers=[];
  state.modeState={...state.modeState,cardPlayForbids:[],closedLocations:[],
    actionTurns:{version:1,round,byPlayer:Object.fromEntries(state.players.map(p=>[
      p.id,{movement:'skipped',regularPlay:kind!=='olga-marie' && p.id===me.id?'pending':'complete'},
    ]))}};
  for (const p of state.players) {p.locationId=p===me||p===rival?'shinto':'magic_workshop';p.vp=0;}
  for (const c of state.cards.filter(c=>c.zone==='hand' && c.controllerPlayerId===me.id)) c.zone='deck';
  me.mana=8;
  me.commandSpells=3;
  const add=(id:string, owner:string, definitionId:string, zone:'hand'|'attack_area'='hand')=>{
    state.cards.push({instanceId:id, definitionId, ownerPlayerId:owner, controllerPlayerId:owner,zone,
      visibility:zone==='hand'?{scope:'owner_only',ownerPlayerId:owner}:{scope:'public'}});
    if(zone==='attack_area')state.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:round};
    return id;
  };
  return {s,state,source,me,rival,add};
}
function settle(s: Session) {
  s.state.round.activePhase='battle';
  (s as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
}
const before = (s:Session,id:string)=>s.state.players.find(p=>p.id===id)!;

it('uses only enough cheap Riding cards to turn promoted agility into a real win',()=>{
  const {s,state,source,me,rival,add}=setup('drake');
  const event='event.waxing_moon_ritual.yokosuka';
  const modifiers=[
    {sourceId:event,targetTag:'\u654f\u6377',value:1,condition:'has_attribute' as const},
    {sourceId:event,targetTag:'\u654f\u6377',value:-1,condition:'lacks_attribute' as const},
  ];
  state.eventPlacements=[{locationId:'shinto',eventCardId:event,victoryPoints:2,battleModifiers:modifiers,visibility:{scope:'public'}}];
  const opener=add('opener',me.id,'basic.agility.5');
  add('rival1',rival.id,'basic.strength.5','attack_area');
  add('rival2',rival.id,'basic.strength.5','attack_area');
  for(const a of [{type:'stage_attack_card',cardInstanceId:source.instanceId},
    {type:'stage_attack_card',cardInstanceId:opener},{type:'confirm_staged_attack'}] as const) send(s,me.id,a);
  for(const c of state.cards.filter(c=>c.zone==='hand' && c.controllerPlayerId===me.id)) c.zone='deck';
  add('cheap-colour',me.id,'basic.agility.3');
  add('less-colour',me.id,'basic.agility.2');
  add('off-colour',me.id,'basic.strength.2');
  const d=choose(s,me.id);
  expect(d).toMatchObject({reasonCode:'battle.riding',command:{type:'activate_ability'}});
  send(s,me.id,d.command as AbilityCommand);
  const q=choose(s,me.id);
  expect(q).toMatchObject({reasonCode:'battle.riding-play',command:{type:'choose_target',selectedIds:['cheap-colour']}});
  send(s,me.id,q.command as AbilityCommand);
  expect(s.getPlayerView(me.id).cards.find(c=>c.instanceId==='less-colour')?.zone).toBe('hand');
  for (const viewer of [me.id,rival.id,'spectator:public']) {
    const row=s.getPlayerView(viewer).battlePowerBreakdownsByPlayer![me.id]!;
    expect(row).toMatchObject({basePower:8,totalModifier:2,effectivePower:10,abilityModifier:0,otherModifier:2});
    expect(row.modifiers.filter(m=>m.source==='event').map(m=>m.value).sort()).toEqual([-1,1,1]);
    expect(row.modifiers.filter(m=>m.source==='rule')).toEqual([{source:'rule',label:'单卡威力下限',value:1}]);
  }
  expect(projectCurrentPlayerPowers(state,[me.id,rival.id])).toMatchObject({[me.id]:10,[rival.id]:8});
  settle(s);
  expect(s.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual([me.id]);
  expect(before(s,me.id).mana).toBe(5);
  for (const viewer of [me.id,rival.id,'spectator:public']) {
    const history=s.projectToClientState(viewer).battleBreakdowns.find(b=>b.battlefieldId==='shinto')!;
    const row=history.participantBreakdowns.find(p=>p.playerId===me.id)!;
    expect(row).toMatchObject({basePower:8,effectivePower:10,totalModifier:2,abilityModifier:0,otherModifier:2});
    expect(row.modifiers.filter(m=>m.source==='rule')).toMatchObject([{label:'单卡威力下限',value:1}]);
  }
});

it.each([{early:true,gap:-3},{early:false,gap:3}])('saves seals when ahead, but stacks exactly two to cross the late cutoff (%j)',({early,gap})=>{
  const {s,state,me,rival,add}=setup('olga-marie',early?1:8);
  add('own-power',me.id,'basic.strength.5','attack_area');
  add('rival-power',rival.id,gap>0?'basic.strength.5':'basic.strength.2','attack_area');
  if(gap>0) add('rival-extra',rival.id,'basic.strength.3','attack_area');
  if(!early) {
    me.vp=14;
    state.players.filter(p=>p!==me).forEach((p,i)=>p.vp=[18,22,20,19,5,4][i]!);
    // setup already supplied eight real mana; never replace the balance with an absent DTO field.
    for(let i=0;i<2;i++){
      const d=choose(s,me.id);
      expect(d).toMatchObject({reasonCode:'battle.spend-seal',command:{type:'activate_ability',abilityId:'command-spell.power-victory'}});
      send(s,me.id,d.command as AbilityCommand);
    }
  }
  expect(choose(s,me.id).reasonCode).not.toBe('battle.spend-seal');
  settle(s);
  expect(s.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual([me.id]);
  expect(before(s,me.id).commandSpells).toBe(early?3:1);
  expect(state.abilityRuntime!.events.filter(e=>e.type==='command_spell_victory_reward'&&e.playerId===me.id)).toHaveLength(early?0:2);
  if(!early) expect(before(s,me.id).vp).toBe(22);
});

it('does not expose hidden event color or battlefield position in action planning',()=>{
  const {s,state,me}=setup('olga-marie');
  const id='event.waxing_moon_ritual.yokosuka';
  state.eventPlacements=[{locationId:'shinto',eventCardId:id,victoryPoints:2,visibility:{scope:'hidden_until_trigger'},
    battleModifiers:[{sourceId:id,targetTag:'\u654f\u6377',value:1,condition:'has_attribute'}]}];
  const a=s.getClientProjection(me.id).publicRouteFacts;
  expect(a?.locations.shinto).toMatchObject({eventVp:0,eventVpIncomplete:true});
  state.eventPlacements[0]!.locationId='miyama_town';
  state.eventPlacements[0]!.battleModifiers![0]!.value=95;
  expect(s.getClientProjection(me.id).publicRouteFacts).toEqual(a);
});

it('ranks two currently offerable ordinary cards by public color and dispatches one step at a time',()=>{
  const {s,state,me,rival,add}=setup('drake');
  const event='event.waxing_moon_ritual.yokosuka';
  state.eventPlacements=[{locationId:'shinto',eventCardId:event,victoryPoints:2,visibility:{scope:'public'},
    battleModifiers:[
      {sourceId:event,targetTag:'\u654f\u6377',value:1,condition:'has_attribute'},
      {sourceId:event,targetTag:'\u654f\u6377',value:-1,condition:'lacks_attribute'},
    ]}];
  add('main-color',me.id,'basic.agility.5');
  add('second-color',me.id,'basic.agility.3');
  add('off-color-higher-print',me.id,'basic.strength.4');
  add('opp1',rival.id,'basic.strength.5','attack_area');
  add('opp2',rival.id,'basic.strength.4','attack_area');
  add('opp3',rival.id,'basic.agility.1','attack_area');
  const picked:string[]=[];
  for(let i=0;i<2;i++){
    const d=choose(s,me.id);
    expect(d.reasonCode).toBe('battle.plan-play');
    if(d.command.type!=='stage_attack_card') throw Error(JSON.stringify(d));
    picked.push(d.command.cardInstanceId);
    send(s,me.id,d.command);
  }
  expect(picked.sort()).toEqual(['main-color','second-color']);
  const final=choose(s,me.id);
  expect(final.command).toEqual({type:'confirm_staged_attack'});
  send(s,me.id,final.command as AbilityCommand);
  expect(projectCurrentPlayerPowers(state,[me.id,rival.id])).toMatchObject({[me.id]:10,[rival.id]:9});
  settle(s);
  expect(s.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual([me.id]);
  expect(before(s,me.id).mana).toBe(8);
});


it('takes a cheap early flip once, then stops buying the same win again',()=>{
  const {s,state,me,rival,add}=setup('olga-marie');
  add('own',me.id,'basic.strength.5','attack_area');
  add('rival-a',rival.id,'basic.strength.5','attack_area');
  add('rival-b',rival.id,'basic.agility.1','attack_area');
  const decision=choose(s,me.id);
  expect(decision).toMatchObject({reasonCode:'battle.spend-seal',command:{type:'activate_ability',abilityId:'command-spell.power-victory'}});
  send(s,me.id,decision.command as AbilityCommand);
  expect(choose(s,me.id).reasonCode).not.toBe('battle.spend-seal');
  settle(s);
  expect(before(s,me.id).commandSpells).toBe(2);
  expect(s.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual([me.id]);
  expect(state.abilityRuntime!.events.filter(e=>e.type==='command_spell_victory_reward'&&e.playerId===me.id)).toHaveLength(1);
});

it('does not start a first-round rescue if it needs the last seal',()=>{
  const {s,me,rival,add}=setup('olga-marie');
  add('own',me.id,'basic.strength.5','attack_area');
  add('rival-a',rival.id,'basic.strength.5','attack_area');
  add('rival-b',rival.id,'basic.strength.5','attack_area');
  expect(projectCurrentPlayerPowers(s.state,[me.id,rival.id])).toMatchObject({[me.id]:5,[rival.id]:10});
  expect(choose(s,me.id).reasonCode).not.toBe('battle.spend-seal');
});

it('matches the actual native optional-action limit before buying the first seal',()=>{
  const {s,me,rival,add}=setup('olga-marie',8,true,1);
  add('own',me.id,'basic.strength.5','attack_area');
  add('rival-a',rival.id,'basic.strength.5','attack_area');
  add('rival-b',rival.id,'basic.strength.3','attack_area');
  me.vp=14;
  s.state.players.filter(p=>p!==me).forEach((p,i)=>p.vp=[18,22,20,19,5,4][i]!);
  expect(s.stepAiOnce().summary).not.toBe('battle.spend-seal');
  expect(before(s,me.id).commandSpells).toBe(3);
});

it('can spend the actual final seal to prevent elimination',()=>{
  const {s,state,me,rival,add}=setup('olga-marie',8);
  add('own',me.id,'basic.strength.5','attack_area');
  add('rival-a',rival.id,'basic.strength.5','attack_area');
  add('rival-b',rival.id,'basic.agility.1','attack_area');
  me.vp=14; me.commandSpells=1;
  state.players.filter(p=>p!==me).forEach((p,i)=>p.vp=[18,22,20,19,5,4][i]!);
  const decision=choose(s,me.id);
  expect(decision).toMatchObject({reasonCode:'battle.spend-seal',command:{type:'activate_ability',abilityId:'command-spell.power-victory'}});
  send(s,me.id,decision.command as AbilityCommand);
  settle(s);
  expect(before(s,me.id)).toMatchObject({commandSpells:0,vp:20});
});

it.each([true,false])('commits a seal only when it buys a worthwhile win against the same rival (acts first: %s)',first=>{
  const {s,state,me,rival,add}=setup('olga-marie',4,true);
  state.round.startingSeat=first?me.seat:rival.seat;
  state.modeState!.actionTurns!.byPlayer[rival.id]!.regularPlay=first?'pending':'complete';
  me.commandSpells=2;
  rival.commandSpells=3;
  rival.mana=8;
  for (const c of state.cards) if (c.ownerPlayerId===rival.id && c.zone==='hand') c.zone='deck';
  add('my-five',me.id,'basic.strength.5','attack_area');
  add('my-one',me.id,'basic.strength.1','attack_area');
  add('rival-five',rival.id,'basic.strength.5','attack_area');
  add('rival-two',rival.id,'basic.strength.2','attack_area');
  add('rival-hidden-a',rival.id,'basic.strength.5');
  add('rival-hidden-b',rival.id,'basic.strength.5');
  const view=s.getPlayerView(me.id);
  expect(view.players.find(p=>p.id===rival.id)?.totalPower).toBe(first?undefined:7);
  expect(view.cards.some(c=>c.instanceId==='rival-hidden-a')).toBe(false);
  const d=s.stepAiOnce();
  expect(d.acted).toBe(true);
  if(first) expect(d.summary).not.toBe('battle.spend-seal');
  else expect(d.summary).toBe('battle.spend-seal');
  expect(before(s,me.id).commandSpells).toBe(first?2:1);
});

it('as the last fighter, plays only enough power to win and keeps the stronger attack in hand',()=>{
  const {s,state,me,rival,add}=setup('drake',4,true);
  state.round.startingSeat=rival.seat;
  me.commandSpells=0;
  for (const c of state.cards) if(c.controllerPlayerId===me.id && c.zone==='skill') c.zone='deck';
  add('one',me.id,'basic.strength.1');
  add('two',me.id,'basic.strength.2');
  add('five',me.id,'basic.strength.5');
  add('rival-one',rival.id,'basic.strength.1','attack_area');
  add('rival-one-more',rival.id,'basic.agility.1','attack_area');
  for(let i=0;i<3;i++) expect(s.stepAiOnce().acted).toBe(true);
  expect(projectCurrentPlayerPowers(state,[me.id,rival.id])).toMatchObject({[me.id]:3,[rival.id]:2});
  expect(s.getPlayerView(me.id).cards.find(c=>c.instanceId==='five')?.zone).toBe('hand');
  settle(s);
  expect(s.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual([me.id]);
});

it.each([true,false])('saves blue before a late reply but pays for the cheapest confirmed winning line (acts first: %s)',first=>{
  const {s,state,source,me,rival,add}=setup('artoria-alt',4,true);
  state.round.startingSeat=first?me.seat:rival.seat;
  state.modeState!.actionTurns!.byPlayer[rival.id]!.regularPlay=first?'pending':'complete';
  me.mana=10;
  me.commandSpells=0;
  rival.mana=8;
  rival.commandSpells=3;
  for (const c of state.cards) {
    if (c.controllerPlayerId===me.id && c.zone==='skill' && c.instanceId!==source.instanceId ||
        c.ownerPlayerId===rival.id && c.zone==='hand') c.zone='deck';
  }
  add('hand-one',me.id,'basic.strength.1');
  add('hand-two',me.id,'basic.strength.2');
  add('hand-three',me.id,'basic.strength.3');
  add('rival-five',rival.id,'basic.strength.5','attack_area');
  add('rival-two',rival.id,'basic.strength.2','attack_area');
  add('rival-hidden-a',rival.id,'basic.strength.5');
  add('rival-hidden-b',rival.id,'basic.strength.5');
  expect(s.getPlayerView(me.id).legalActions).toContainEqual({type:'stage_attack_card',cardInstanceId:source.instanceId});
  for(let i=0;i<3;i++) expect(s.stepAiOnce().acted).toBe(true);
  expect(before(s,me.id).mana).toBe(first?10:8);
  expect(s.getPlayerView(me.id).cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe(first?'skill':'attack_area');
  if(!first) {
    expect(projectCurrentPlayerPowers(state,[me.id,rival.id])).toMatchObject({[me.id]:8,[rival.id]:7});
    expect(s.getPlayerView(me.id).cards.find(c=>c.instanceId==='hand-three')?.zone).toBe('hand');
  }
});

it.each(['front','last','cutoff','tie-cutoff','outclassed','public-stable'] as const)(
  'chooses from the same hand based on public position and score pressure (%s)', scenario => {
    const front = !['last','cutoff','tie-cutoff'].includes(scenario);
    const urgent = ['cutoff','tie-cutoff','outclassed'].includes(scenario);
    const {s,state,me,rival,source,add}=setup('artoria-alt',urgent?8:4,true);
    state.round.startingSeat=front?me.seat:rival.seat;
    state.modeState!.actionTurns!.byPlayer[rival.id]!.regularPlay=front?'pending':'complete';
    me.mana=10;
    me.commandSpells=0;
    rival.commandSpells=0;
    rival.mana=scenario==='front'?8:0;
    for(const c of state.cards) {
      if(c.controllerPlayerId===me.id && c.zone==='skill' && c.instanceId!==source.instanceId ||
          c.controllerPlayerId===rival.id && c.zone==='hand') c.zone='deck';
    }
    for(const n of [1,2,3]) add('option-'+n,me.id,'basic.strength.'+n);
    add('public-five',rival.id,'basic.strength.5','attack_area');
    const other=scenario==='tie-cutoff'?4:scenario==='cutoff'?3:scenario==='outclassed'?5:2;
    add('public-second',rival.id,'basic.strength.'+other,'attack_area');
    if(scenario==='outclassed') add('public-extra',rival.id,'basic.strength.2','attack_area');
    if(scenario!=='public-stable') add('unknown-hand-1',rival.id,'basic.strength.5');
    if(scenario!=='public-stable') add('unknown-hand-2',rival.id,'basic.strength.5');
    if(urgent) {
      me.vp=scenario==='tie-cutoff'?18:16;
      state.players.filter(p=>p!==me).forEach((p,i)=>p.vp=[12,23,22,20,5,4][i]!);
    }
    const view=s.getPlayerView(me.id);
    expect(view.players.find(p=>p.id===rival.id)?.totalPower).toBe(front?undefined:5+other);
    expect(view.cards.find(c=>c.instanceId==='public-five')).toMatchObject({publiclyVisible:true,currentPower:5});
    expect(view.cards.some(c=>c.instanceId==='unknown-hand-1')).toBe(false);
    if(scenario==='front') {
      const decision=choose(s,me.id,[rival.id]);
      const hidden=state.cards.find(c=>c.instanceId==='unknown-hand-1')!;
      hidden.definitionId='basic.agility.1';
      expect(choose(s,me.id,[rival.id])).toEqual(decision);
      hidden.definitionId='basic.strength.5';
    }
    for(let i=0;i<3;i++) expect(s.stepAiOnce()).toMatchObject({acted:true});
    const after=s.getPlayerView(me.id);
    const preserve = scenario === 'front' || scenario === 'outclassed';
    expect(before(s,me.id).mana).toBe(preserve?10:8);
    expect(after.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe(preserve?'skill':'attack_area');
    if(preserve) return;
    expect(projectCurrentPlayerPowers(state,[me.id,rival.id])[me.id]).toBe(urgent?9:8);
    expect(after.cards.find(c=>c.instanceId===(urgent?'option-2':'option-3'))?.zone).toBe('hand');
    settle(s);
    const winners=s.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds;
    expect(winners?.slice().sort()).toEqual((scenario==='tie-cutoff'?[me.id,rival.id]:[me.id]).sort());
    if(urgent) expect(before(s,me.id).vp).toBeGreaterThanOrEqual(20);
  },
);

it.each(['recon','miyama_town'] as const)(
  'spends the last seal when a remote %s payout would otherwise push the seat below the cutoff',
  location => {
    const {s,state,me,rival,add}=setup('olga-marie',8);
    add('own',me.id,'basic.strength.5','attack_area');
    add('leader-five',rival.id,'basic.strength.5','attack_area');
    add('leader-one',rival.id,'basic.strength.1','attack_area');
    me.vp=19;
    me.commandSpells=1;
    const others=state.players.filter(p=>p.id!==me.id && p.id!==rival.id);
    rival.vp=18;
    others.forEach((p,i)=>p.vp=[22,20,19,5,4][i]!);
    const remote=others[2]!;
    const remoteRival=others[3]!;
    remote.locationId=location;
    if(location==='miyama_town') {
      remoteRival.locationId=location;
      add('remote-win',remote.id,'basic.strength.5','attack_area');
      add('remote-loss',remoteRival.id,'basic.strength.1','attack_area');
    }
    const before=s.getClientProjection(me.id);
    expect(before.publicRouteFacts?.locations[location]).toBeDefined();
    expect(before.view.players.find(p=>p.id===remote.id)?.vp).toBe(19);
    if(location==='miyama_town') {
      expect(before.view.players.find(p=>p.id===remote.id)?.totalPower).toBe(5);
      expect(before.publicRouteFacts?.locations.miyama_town?.competitionVp).toBeGreaterThan(0);
    } else expect(before.publicRouteFacts?.locations.recon?.reconVp).toBeGreaterThan(0);
    const d=choose(s,me.id);
    expect(d).toMatchObject({reasonCode:'battle.spend-seal', command:{type:'activate_ability',abilityId:'command-spell.power-victory'}});
    send(s,me.id,d.command as AbilityCommand);
    expect(s.getPlayerView(me.id).players.find(p=>p.id===me.id)?.commandSpells).toBe(0);
    settle(s);
    expect(s.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual([me.id]);
  },
);

it('uses the last ordinary slot economically when both attacks secure the same result',()=>{
  const {s,me,add}=setup('drake');
  s.state.abilityRuntime!.playCounters={round:1,attacksDeclaredByPlayer:{[me.id]:1},cardsPlayedByPlayer:{[me.id]:1}};
  add('cheap',me.id,'basic.agility.2');
  add('strong',me.id,'basic.agility.5');
  const input=s.getClientProjection(me.id);
  expect(input.view.playSummary).toMatchObject({attackAllowance:2,attacksDeclaredThisRound:1});
  const decision=choose(s,me.id,[]);
  expect(decision).toMatchObject({reasonCode:'battle.plan-play',command:{cardInstanceId:'cheap'}});
  send(s,me.id,decision.command);
});

it('uses a tactical counter when human pressure justifies an otherwise costly contest',()=>{
  const {s,me,rival,add}=setup('olga-marie',4);
  me.commandSpells=3;
  add('me-5',me.id,'basic.strength.5','attack_area');
  add('them-5',rival.id,'basic.strength.5','attack_area');
  add('them-1',rival.id,'basic.strength.1','attack_area');
  const matchView=s.getClientProjection(me.id);
  const decision=ai.decide({playerId:me.id,seat:me.seat,seed:1,config:{difficulty:'advanced'},
    humanOpponentIds:[rival.id],laterActionPlayerIds:[],memory:createAiPublicMemory(matchView),view:matchView.view,matchView});
  expect(decision.reasonCode).toBe('battle.spend-seal');
  send(s,me.id,decision.command);
  expect(before(s,me.id).commandSpells).toBe(2);
});
