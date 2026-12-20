import {expect,it} from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {advanceAbilityPhase,processAbilityEvent} from '../../src/ability/interpreter';
import {MatchSession} from '../../src/match-session';

it('expires only the real played Sphinx power bonus after a win, retaining the residual until actual defeat',()=>{
  const mates=Object.entries(pack.rules.decks).filter(([id,deck])=>deck.length===12&&id!=='servant.ozymandias').slice(0,6).map(([id])=>id);
  const session=new MatchSession({seed:17,preserveRosterOrder:true,
    startingMasterIds:['master.kayneth','master.bazett','master.waver','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.ozymandias',...mates],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  const state=session.state;
  const perform=(id:string,action:Parameters<MatchSession['dispatchPlayerAction']>[1])=>{
    const result=session.dispatchPlayerAction(id,action);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  for(let i=0;i<24;i++){
    const runtime=session.state.abilityRuntime!,d=runtime.pendingDecision,w=runtime.responseWindows[0];
    if(d)perform(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w)perform(w.controllerId,{type:'decline_this_window',windowId:w.id});
    else break;
  }
  const sphinx=state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.ozymandias.skill.sc-ozymandias-2')!;
  const id=sphinx.instanceId, source=()=>state.cards.find(c=>c.instanceId===id)!;
  const effect=()=>state.abilityRuntime!.ongoingEffects.find(e=>e.sourceCardId===id&&e.abilityId==='sc-ozymandias-2.on-play-double');
  state.eventPlacements=[];state.currentSituationModifiers=[];
  for(const p of state.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'magic_workshop';p.mana=20;}
  advanceAbilityPhase(state,'action',4);state.round.prioritySeat=1;
  perform('p1',{type:'skip_normal_move'});
  perform('p1',{type:'stage_attack_card',cardInstanceId:id});
  perform('p1',{type:'stage_attack_card',cardInstanceId:'p1-basic.luck-1'});
  perform('p1',{type:'confirm_staged_attack'});
  expect(effect()?.expiresAtRound).toBe(5);
  const settle=()=>{state.round.activePhase='battle';(session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();};
  settle();
  expect(session.battleHistory.at(-1)?.winnerPlayerIds).toContain('p1');
  expect(source().zone).toBe('attack_area');
  const count=()=>state.abilityRuntime!.events.filter(e=>e.sourceCardId===id&&e.type==='attack_closed').length;
  expect(count()).toBe(0);
  (session as unknown as {startRound(round:number):void}).startRound(5);
  expect(effect()).toBeUndefined();
  expect(source().zone).toBe('attack_area');
  expect(source().visibility.scope).toBe('public');
  expect(state.abilityRuntime!.cardState[id]?.active).toBe(true);
  expect(count()).toBe(0);
  state.eventPlacements=[];state.currentSituationModifiers=[];
  for(const p of state.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'magic_workshop';p.mana=5;}
  processAbilityEvent(state,{id:'r5-entry',type:'after_controller_enters_location',playerId:'p2',locationId:'miyama_town',locationChanged:true});
  expect(state.players[1]!.mana).toBe(3);
  state.abilityRuntime!.roundTotalPowerAdjustments={round:5,byPlayer:{p2:100}};
  settle();
  expect(count()).toBe(1);
  expect(source().zone).toBe('skill');
});

it.each([
  ['expire_after_duration','attack_area'],
  ['when_card_leaves_active_area','attack_area'],
  ['remain_active','attack_area'],
  ['close_at_round_end','discard'],
  ['discard_at_round_end','discard'],
  ['remove_from_game','removed_from_game'],
] as const)('routes %s independently from expiry', (cleanup,zone)=>{
  const session=new MatchSession({seed:33});
  const state=session.state,r=state.abilityRuntime!;
  delete r.pendingDecision;r.responseWindows=[];r.hostRequests=[];
  const source=state.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck')!;
  source.zone='attack_area';source.visibility={scope:'public'};
  r.cardState[source.instanceId]={active:true,faceDown:false,playedRound:1};
  state.round.roundNumber=1;
  r.ongoingEffects.push({id:'independent-probe',sourceCardId:source.instanceId,abilityId:'synthetic.expiry',
    controllerId:'p1',starts:'immediate',duration:'this_round',startRound:1,expiresAtRound:2,cleanup,
    publicZones:[],ruleModifiers:[]});
  advanceAbilityPhase(state,'preparation',2);
  expect(state.abilityRuntime!.ongoingEffects.some(e=>e.id==='independent-probe')).toBe(false);
  expect(state.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe(zone);
});
