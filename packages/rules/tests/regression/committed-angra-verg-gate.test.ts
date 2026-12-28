import { describe, expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import type { AbilityCommand, AbilityEvent } from '../../src/ability/types';
import { advanceAbilityPhase, collectTriggeredAbilities, getLegalActions, isCanonicalPostScoringCursorForRestore, processAbilityEvent, validAngraVergState } from '../../src/ability/interpreter';

const auth={persistenceSecret:'angra-verg-committed-gate',persistenceScope:'angra-verg-committed-gate'};
const VERG='servant.angra.skill.sc-angra-1', ARM='sc-angra-1.arm-for-battle-end', SETTLE='sc-angra-1.verg-settlement';
const AST='servant.astolfo.skill.sc-astolfo-3', DIARMUID='servant.diarmuid.skill.sc-diarmuid-1';
const clients=['p1','p2','p3','p4','p5','p6','p7'];
const card=(m:MatchSession,p:string,def:string)=>m.state.cards.find(c=>c.ownerPlayerId===p&&c.definitionId===def)!;
function send(m:MatchSession,p:string,cmd:AbilityCommand) {
  const out=m.dispatchPlayerAction(p,cmd);expect(out.ok,JSON.stringify([p,cmd,out.rejection])).toBe(true);
}
function lead(m:MatchSession,p:string,phase:'action'|'battle'='action') {
  m.state.round.activePhase=phase;m.state.round.prioritySeat=m.state.players.find(q=>q.id===p)!.seat;
}
function play(m:MatchSession,p:string,defs:string[]) {
  lead(m,p);send(m,p,{type:'skip_normal_move'});
  for(const def of defs){
    const action=getLegalActions(m.state,p).find(a=>a.type==='stage_attack_card'&&(def===':dark'?a.faceDown:a.cardInstanceId===card(m,p,def).instanceId));
    expect(action).toBeDefined();send(m,p,action!);
  }
  send(m,p,{type:'confirm_staged_attack'});
}
function use(m:MatchSession,p:string,id:string) {
  const action=getLegalActions(m.state,p).find(a=>a.type==='activate_ability'&&a.abilityId===id);
  expect(action,id).toBeDefined();send(m,p,action!);
}
function choose(m:MatchSession,p:string,ids:string[]) {
  const d=m.state.abilityRuntime!.pendingDecision!;expect(d).toBeDefined();
  send(m,p,{type:'choose_target',decisionId:d.id,selectedIds:ids});
}
function prepare(seed=17,armed=true,handCount=5,win=false) {
  const roles=['servant.astolfo','servant.angra','servant.diarmuid'];
  const extra=Object.entries(pack.rules.decks).filter(([id,d])=>d.length===12&&!roles.includes(id)).slice(0,4).map(([id])=>id);
  const m=new MatchSession({...auth,seed,preserveRosterOrder:true,humanPlayerIds:clients,
    startingMasterIds:['master.alice','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:[...roles,...extra]});
  for(let i=0;i<24;i++){
    const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
    if(!d&&!w)break;
    if(d)choose(m,d.controllerId,d.candidates.slice(0,d.min));
    else send(m,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  const s=m.state;
  for(const p of s.players){p.locationId=['p1','p2','p3'].includes(p.id)?'miyama_town':'recon';p.mana=25;p.vp=20;}
  s.eventPlacements=[];s.currentSituationModifiers=[];
  s.modeState={...s.modeState,closedLocations:[],cardPlayForbids:[]};
  play(m,'p2',[VERG,':dark']);
  const sourceId=card(m,'p2',VERG).instanceId;
  if(armed)use(m,'p2',ARM);
  play(m,'p1',[AST,':dark']);play(m,'p3',[DIARMUID,':dark']);
  advanceAbilityPhase(s,'battle');
  lead(m,'p1','battle');use(m,'p1',AST+'.casseur-de-logistille');
  choose(m,'p1',[sourceId]);choose(m,'p1',['pay_alone']);
  expect(card(m,'p2',VERG).zone).toBe('skill');
  lead(m,'p3','battle');use(m,'p3','sc-diarmuid-1.set-aside');
  // Bounded allocation of original deck instances after real play; no source/ability facts forged.
  const available=s.cards.filter(c=>c.ownerPlayerId==='p2'&&['hand','deck'].includes(c.zone));
  const priority=[...available.filter(c=>c.definitionId==='card.x-avenger'),...available.filter(c=>c.definitionId!=='card.x-avenger')];
  expect(priority.length).toBeGreaterThanOrEqual(handCount);
  const hand=priority.slice(0,handCount);
  for(const c of available){c.zone=hand.includes(c)?'hand':'deck';c.visibility={scope:'owner_only',ownerPlayerId:'p2'};}
  if(win)s.abilityRuntime!.roundTotalPowerAdjustments.byPlayer.p2=100;
  return {m,s,sourceId,hand:hand.map(c=>c.instanceId),avengers:hand.filter(c=>c.definitionId==='card.x-avenger').map(c=>c.instanceId)};
}
function battle(m:MatchSession){(m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();}
const receipts=(m:MatchSession,type='angra_verg_cards_discarded')=>m.state.abilityRuntime!.events.filter(e=>e.type===type&&e.abilityId===SETTLE);

describe('Angra committed Verg terminal obligations',()=>{
  it.each([17,18])('settles named declaration regardless of actual Diarmuid set-aside (seed %s)', seed=>{
    const {m,s,sourceId,hand}=prepare(seed,true,5);
    expect(s.abilityRuntime!.usedAbilities[sourceId+':'+ARM]).toBe(s.round.roundNumber);
    battle(m);
    expect(m.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toEqual(['p3']);
    expect(s.cards.find(c=>c.instanceId===sourceId)?.zone).toBe(seed===17?'removed_from_game':'skill');
    const d=s.abilityRuntime!.pendingDecision;
    expect(d?.context.abilityId).toBe(SETTLE);
    expect(d?.candidates).toEqual(expect.arrayContaining(hand));
  },40000);

  it('signed restored discard of four, theft only per actual discarded Avenger and against the true winner',()=>{
    const {m,s,sourceId,hand,avengers}=prepare(17,true,5);
    battle(m);
    expect(s.cards.find(c=>c.instanceId===sourceId)?.zone).toBe('removed_from_game');
    expect(avengers.length).toBeGreaterThan(0);
    const d=s.abilityRuntime!.pendingDecision!;
    expect(d).toMatchObject({controllerId:'p2',min:4,max:4,target:{id:'angra-verg-discard'}});
    const terminalRoot=s.abilityRuntime!.pendingBattleTerminalEvent!;
    expect(terminalRoot.id).toBe(d.context.event!.id);
    expect(s.abilityRuntime!.pendingPostScoringCursor?.rootId).toBe(terminalRoot.id);
    expect(isCanonicalPostScoringCursorForRestore(s)).toBe(true);
    expect(m.logs.filter(l=>l.type==='battle_terminal_event_dispatched'&&l.message===terminalRoot.id)).toHaveLength(1);
    const resumed=restoreMatchSession(m.serializeSession(),auth);
    expect(resumed.state.abilityRuntime!.pendingDecision).toEqual(d);
    expect(resumed.state.abilityRuntime!.pendingBattleTerminalEvent).toEqual(terminalRoot);
    expect(resumed.state.abilityRuntime!.pendingPostScoringCursor?.rootId).toBe(terminalRoot.id);
    const selected=[...avengers,...hand.filter(id=>!avengers.includes(id))].slice(0,4);
    const invalid=(p:string,cmd:AbilityCommand)=>{
      const before=JSON.stringify(resumed.state);
      expect(resumed.dispatchPlayerAction(p,cmd).ok).toBe(false);
      expect(JSON.stringify(resumed.state)).toBe(before);
    };
    invalid('p1',{type:'choose_target',decisionId:d.id,selectedIds:selected});
    invalid('p2',{type:'choose_target',decisionId:d.id,selectedIds:selected.slice(0,3)});
    invalid('p2',{type:'choose_target',decisionId:d.id,selectedIds:[...selected,selected[0]!]});
    invalid('p2',{type:'choose_target',decisionId:d.id,selectedIds:[...selected.slice(0,3),sourceId]});
    choose(resumed,'p2',selected);
    expect(receipts(resumed)).toHaveLength(1);
    expect(resumed.state.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='hand').map(c=>c.instanceId)).toEqual(hand.filter(id=>!selected.includes(id)));
    invalid('p2',{type:'choose_target',decisionId:d.id,selectedIds:selected});
    const winners=restoreMatchSession(resumed.serializeSession(),auth);
    const discardedAvengers=selected.filter(id=>avengers.includes(id));
    const vp=(p:string)=>winners.state.players.find(q=>q.id===p)!.vp;
    const before=[vp('p2'),vp('p3'),vp('p1')];
    for(const [i,id] of discardedAvengers.entries()){
      const w=winners.state.abilityRuntime!.pendingDecision!;
      expect(w).toMatchObject({controllerId:'p2',target:{id:'angra-verg-winner'},candidates:['p3'],min:0,max:1});
      const snapshot=JSON.stringify(winners.state);
      expect(winners.dispatchPlayerAction('p2',{type:'choose_target',decisionId:w.id,selectedIds:['p1']}).ok).toBe(false);
      expect(JSON.stringify(winners.state)).toBe(snapshot);
      choose(winners,'p2',['p3']);
      expect(receipts(winners,'angra_verg_theft_opportunity_settled').map(e=>e.cardInstanceId)).toEqual(discardedAvengers.slice(0,i+1));
      // Intermediate theft choices settle exactly two points from the recorded actual winner.
      if(i<discardedAvengers.length-1)expect([vp('p2'),vp('p3'),vp('p1')]).toEqual([before[0]!+2*(i+1),before[1]!-2*(i+1),before[2]]);
    }
    expect(receipts(winners)).toHaveLength(1);
    const transfers=winners.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.abilityId===SETTLE&&e.sourceCardId===sourceId);
    expect(transfers.map(e=>[e.playerId,e.delta])).toEqual(discardedAvengers.flatMap(()=>[['p3',-2],['p2',2]]));
    if(winners.state.abilityRuntime!.pendingBattleTerminalEvent)battle(winners);
    expect(winners.state.abilityRuntime!.pendingBattleTerminalEvent).toBeUndefined();
    expect(winners.state.abilityRuntime!.pendingPostScoringCursor).toBeUndefined();
    expect(winners.logs.filter(l=>l.type==='battle_terminal_event_dispatched'&&l.message===terminalRoot.id)).toHaveLength(1);
    const terminal=d.context.event!;
    processAbilityEvent(winners.state,terminal);
    expect(receipts(winners)).toHaveLength(1);
    expect(receipts(winners,'angra_verg_theft_opportunity_settled')).toHaveLength(discardedAvengers.length);
    expect(winners.state.abilityRuntime!.pendingDecision?.context.abilityId).not.toBe(SETTLE);
  },40000);

  it('automatically discards all actual hand cards when fewer than four, with one optional theft per Avenger',()=>{
    const {m,s,sourceId,hand,avengers}=prepare(17,true,3);
    battle(m);
    expect(s.cards.find(c=>c.instanceId===sourceId)?.zone).toBe('removed_from_game');
    expect(receipts(m)).toHaveLength(1);
    expect(hand.every(id=>s.cards.find(c=>c.instanceId===id)?.zone==='discard')).toBe(true);
    expect(s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='hand')).toHaveLength(0);
    for(const id of avengers){
      expect(s.abilityRuntime!.pendingDecision?.target.id).toBe('angra-verg-winner');
      choose(m,'p2',[]); // Decline is independently permitted for each discarded Avenger.
    }
    expect(receipts(m,'angra_verg_theft_opportunity_settled').map(e=>e.cardInstanceId)).toEqual(avengers);
    expect(s.abilityRuntime!.pendingDecision?.context.abilityId).not.toBe(SETTLE);
  },40000);

  it('actual win requires discard but provides no theft even when the discarded hand contains Avengers',()=>{
    const {m,s,hand,avengers}=prepare(17,true,3,true);
    battle(m);
    expect(m.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toEqual(['p2']);
    expect(avengers.length).toBeGreaterThan(0);
    expect(receipts(m)).toHaveLength(1);
    expect(hand.every(id=>s.cards.find(c=>c.instanceId===id)?.zone==='discard')).toBe(true);
    expect(receipts(m,'angra_verg_theft_opportunity_settled')).toHaveLength(0);
    expect(s.abilityRuntime!.pendingDecision?.context.abilityId).not.toBe(SETTLE);
  },40000);

  it.each(['never-declared','expired','forged-primary-ledger','outside_game'] as const)('does not create a retired terminal settlement (%s)',mode=>{
    const {m,s,sourceId,hand}=prepare(17,mode!=='never-declared',3);
    if(mode==='expired')s.abilityRuntime!.usedAbilities[sourceId+':'+ARM]=s.round.roundNumber-1;
    if(mode==='forged-primary-ledger')delete s.abilityRuntime!.abilityUsage[`phase_action:${s.round.roundNumber}:${sourceId}:${ARM}`];
    if(mode==='outside_game')s.cards.find(c=>c.instanceId===sourceId)!.zone='outside_game';
    battle(m);
    expect(receipts(m)).toHaveLength(0);
    expect(s.abilityRuntime!.pendingDecision?.context.abilityId).not.toBe(SETTLE);
  },40000);

  it('rejects forged terminal and stale continuation credentials without reopening a retired source',()=>{
    const {m,s,sourceId}=prepare(17,true,5);
    const forged:AbilityEvent={id:`battle-phase:${s.round.roundNumber}:after_battle_ended`,type:'after_battle_ended',battlePhaseResolutionId:`battle-phase:${s.round.roundNumber}`};
    s.cards.find(c=>c.instanceId===sourceId)!.zone='removed_from_game';
    expect(collectTriggeredAbilities(s,forged).some(a=>a.cardInstanceId===sourceId&&a.abilityId===SETTLE)).toBe(false);
    expect(getLegalActions(s,'p2')).not.toContainEqual(expect.objectContaining({cardInstanceId:sourceId,abilityId:ARM}));
    const {m:live}=prepare(17,true,5);battle(live);
    const saved=live.serializeSession();
    for(const mode of ['outside_game','expired','forged-terminal','forged-ledger'] as const){
      const restored=restoreMatchSession(saved,auth),state=restored.state,r=state.abilityRuntime!,d=r.pendingDecision!;
      if(mode==='outside_game')state.cards.find(c=>c.instanceId===d.context.sourceCardId)!.zone='outside_game';
      if(mode==='expired')r.usedAbilities[d.context.sourceCardId+':'+ARM]=state.round.roundNumber-1;
      if(mode==='forged-terminal')delete r.battleTerminalRefundEventId;
      if(mode==='forged-ledger')delete r.abilityUsage[`phase_action:${state.round.roundNumber}:${d.context.sourceCardId}:${ARM}`];
      expect(validAngraVergState(state)).toBe(false);
      const before=JSON.stringify(state);
      expect(restored.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,4)}).ok).toBe(false);
      expect(JSON.stringify(state)).toBe(before);
      expect(()=>restoreMatchSession(restored.serializeSession(),auth)).toThrow();
    }
  },40000);
  it('requires the complete unique authoritative terminal result list across a signed discard continuation',()=>{
    const {m,s,sourceId}=prepare(17,true,5);
    battle(m);
    expect(s.cards.find(c=>c.instanceId===sourceId)?.zone).toBe('removed_from_game');
    const pending=s.abilityRuntime!.pendingDecision!;
    expect(pending.context.abilityId).toBe(SETTLE);
    const actual=pending.context.event!.resultIds!;
    expect(actual).toHaveLength(1);
    const saved=m.serializeSession();
    expect(restoreMatchSession(saved,auth).state.abilityRuntime!.pendingDecision).toEqual(pending);
    const badLists=[[],[actual[0]!,actual[0]!],[actual[0]!.replace('battle-phase:1:','battle-phase:2:')]];
    for(const resultIds of badLists){
      const restored=restoreMatchSession(saved,auth),state=restored.state,d=state.abilityRuntime!.pendingDecision!;
      d.context.event!.resultIds=resultIds;
      expect(validAngraVergState(state)).toBe(false);
      const before=JSON.stringify(state);
      expect(restored.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,4)}).ok).toBe(false);
      expect(JSON.stringify(state)).toBe(before);
      expect(()=>restoreMatchSession(restored.serializeSession(),auth)).toThrow();
    }
  },40000);

});
