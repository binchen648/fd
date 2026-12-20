import { seedPaidRulerPlay } from '../acceptance/ruler-paid-play-fixture';
import { expect, it } from 'vitest';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import type { AbilityCommand } from '../../src/ability/types';
import { rulerSealMovementLocked } from '../../src/core/rule-overrides';
import { HeuristicPolicy, type AiDecisionInput } from '../../src/ai';

const grant='sc-morgan-3.ruler-binding';
function setup(bots=[1]){
  const policy=new HeuristicPolicy();
  const seen:AiDecisionInput[]=[];
  const s=createPostOpeningSession({seed:8832,preserveRosterOrder:true,humanPlayerIds:humans.filter((_,i)=>!bots.includes(i+1)),
    startingServantIds:['servant.morgan','servant.oberon','servant.carmilla','servant.sasaki','servant.darius','servant.stheno','servant.hassan'],
    aiPolicy:{decide(input){seen.push(input);return policy.decide(input);}},
    aiSeatConfigs:{p1:{difficulty:'standard',archetype:'balanced'}},
  });
  const state=s.state;
  const me=state.players.find(p=>p.servantCardId==='servant.morgan')!;
  expect(me.id).toBe('p1');
  const [a,b,...rest]=state.players.filter(p=>p.id!==me.id);
  advanceAbilityPhase(state,'action',state.round.roundNumber);
  state.round.prioritySeat=me.seat;
  delete state.currentSituationCardId;state.currentSituationModifiers=[];state.eventPlacements=[];
  const rt=state.abilityRuntime!;
  rt.hostRequests=[];rt.responseWindows=[];delete rt.pendingDecision;
  state.modeState={...state.modeState,closedLocations:[],cardPlayForbids:[],actionTurns:{
    version:1,round:state.round.roundNumber,byPlayer:Object.fromEntries(state.players.map(p=>[p.id,{movement:'skipped',regularPlay:'complete'}])),
  }};
  state.players.forEach(p=>{p.locationId='recon';p.mana=8;p.vp=0;});
  state.players.find(p=>p.id===me.id)!.locationId='shinto';
  for(const c of state.cards.filter(c=>c.controllerPlayerId===me.id&&c.zone==='hand'))c.zone='deck';
  const send=(command:AbilityCommand)=>{
    const r=s.dispatchPlayerAction(me.id,command);
    expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  };
  const openGrant=()=>{
    seedPaidRulerPlay(state, me.id, 'servant.morgan.skill.sc-morgan-3');
    const action=s.getPlayerView(me.id).legalActions.find(o=>o.type==='activate_ability'&&o.abilityId===grant)!;
    expect(action).toBeDefined();
    send(action as AbilityCommand);
  };
  const issue=(ids:string[])=>{
    openGrant();
    const d=s.getPlayerView(me.id).pendingDecision!;
    expect(d.candidates).toEqual(expect.arrayContaining(ids));
    send({type:'choose_target',decisionId:d.id,selectedIds:ids});
  };
  const add=(instanceId:string,def:string,owner:string)=>{
    state.cards.push({instanceId,definitionId:def,ownerPlayerId:owner,controllerPlayerId:owner,zone:'attack_area',visibility:{scope:'public'}});
    state.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  };
  return {s,state,me,a:a!,b:b!,rest,add,openGrant,issue,send,seen,p:(id:string)=>state.players.find(p=>p.id===id)!,bindings:()=>state.abilityRuntime!.rulerSealBindings};
}

it('chooses a threat using the exact ordered least-bound pair, not two independent VP ranks',()=>{
  const {s,state,me,a,b,rest,p,bindings,issue,openGrant,seen}=setup();
  issue([a.id,b.id]);
  advanceAbilityPhase(state,'action',2);state.round.prioritySeat=me.seat;
  issue([rest[0]!.id,rest[1]!.id]);
  advanceAbilityPhase(state,'action',3);state.round.prioritySeat=me.seat;
  const forced=rest[2]!;
  p(rest[3]!.id).status='eliminated'; // leaves a unique minimum-count eligible player
  p(a.id).vp=15; p(b.id).vp=9;
  openGrant();
  expect(s.stepAiOnce()).toMatchObject({acted:true,playerId:me.id,summary:'ruler.grant-pair'});
  expect(bindings().slice(-2).map(row=>row.boundPlayerId)).toEqual([forced.id,a.id]);
  expect(seen.at(-1)?.rulerSeals?.pending?.kind).toBe('grant-pair');
});

it('moves the dangerous bound opponent away via the native private destination, not the already-beaten player',()=>{
  const {s,state,me,a,b,rest,add,issue,seen,p,bindings}=setup();
  p(a.id).locationId=p(b.id).locationId=p(rest[0]!.id).locationId='shinto';
  add('own1','basic.strength.5',me.id);add('own2','basic.strength.4',me.id);
  add('chief1','basic.strength.5',a.id);add('chief2','basic.strength.5',a.id);
  add('weak','basic.strength.3',b.id);
  add('third','basic.strength.4',rest[0]!.id);
  issue([a.id,b.id]);
  const ca=bindings().find(x=>x.boundPlayerId===a.id)!;
  const cb=bindings().find(x=>x.boundPlayerId===b.id)!;
  const step=s.stepAiOnce();
  expect(step,JSON.stringify({facts:seen.at(-1)?.rulerSeals,offers:seen.at(-1)?.view.legalActions,players:seen.at(-1)?.view.players})).toMatchObject({acted:true,playerId:me.id,actionType:'use_ruler_seal_binding',summary:'ruler.move'});
  expect(seen.at(-1)?.rulerSeals?.offers.map(o=>o.bindingId)).toEqual(expect.arrayContaining([ca.id,cb.id]));
  expect(s.stepAiOnce()).toMatchObject({acted:true,playerId:me.id,summary:'ruler.move'});
  expect(s.getClientProjection(a.id).view.pendingDecision).toBeUndefined();
  expect(s.getClientProjection(b.id)).not.toHaveProperty('rulerSeals');
  expect(s.stepAiOnce()).toMatchObject({acted:true,playerId:me.id,summary:'ruler.destination'});
  expect(state.players.find(p=>p.id===a.id)?.locationId).toBe('miyama_town');
  expect(state.players.find(p=>p.id===b.id)?.locationId).toBe('shinto');
  expect(bindings().find(x=>x.id===ca.id)?.spent).toBe(true);
  expect(bindings().find(x=>x.id===cb.id)?.spent).toBe(false);
  expect(s.stepAiOnce().actionType).not.toBe('use_ruler_seal_binding');
  state.round.activePhase='battle';
  (s as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(s.battleHistory.find(row=>row.battlefieldId==='shinto')?.winnerPlayerIds).toEqual([me.id]);
});

it('locks a still-pending Workshop route instead of spending on someone whose move already ended',()=>{
  const {s,state,me,a,b,issue,seen,p,bindings}=setup();
  p(a.id).locationId=p(b.id).locationId='magic_workshop';
  const turn=state.modeState!.actionTurns as {byPlayer:Record<string,{movement:string;regularPlay:string}>};
  turn.byPlayer[a.id]={movement:'pending',regularPlay:'pending'};
  for(const def of ['basic.strength.2','basic.agility.3']) state.cards.push({
    instanceId:'own-visible-to-target-'+def,definitionId:def,ownerPlayerId:a.id,controllerPlayerId:a.id,zone:'hand',
    visibility:{scope:'owner_only',ownerPlayerId:a.id},
  });
  issue([a.id,b.id]);
  const step=s.stepAiOnce();
  expect(step,JSON.stringify({facts:seen.at(-1)?.rulerSeals,offers:seen.at(-1)?.view.legalActions})).toMatchObject({acted:true,playerId:me.id,actionType:'use_ruler_seal_binding',summary:'ruler.lock_movement'});
  expect(s.stepAiOnce()).toMatchObject({acted:true,playerId:me.id,summary:'ruler.lock_movement'});
  expect(rulerSealMovementLocked(state,a.id)).toBe(true);
  expect(rulerSealMovementLocked(state,b.id)).toBe(false);
  expect(bindings().find(row=>row.boundPlayerId===b.id)?.spent).toBe(false);
});


it.each([6,10])('free-play recipient keeps the decision private and only spends a card for a useful swing (rival %s)', rivalPower=>{
  const {s,state,me,a,b,p,add,issue,send,bindings,seen}=setup([1,2]);
  p(a.id).locationId=p(b.id).locationId='miyama_town';
  add('recipient-existing','basic.strength.5',a.id);
  add('rival-b1','basic.strength.5',b.id);
  add('rival-b2',rivalPower===6?'basic.agility.1':'basic.strength.5',b.id);
  for(const c of state.cards.filter(c=>c.zone==='hand'&&c.controllerPlayerId===a.id))c.zone='deck';
  state.cards.push({instanceId:'private-ruler-hand', definitionId:'basic.agility.2',ownerPlayerId:a.id,controllerPlayerId:a.id,
    zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:a.id}});
  issue([a.id,b.id]);
  const binding=bindings().find(row=>row.boundPlayerId===a.id)!;
  send({type:'use_ruler_seal_binding',bindingId:binding.id});
  send({type:'choose_target',decisionId:s.getPlayerView(me.id).pendingDecision!.id,selectedIds:['free_play_reward']});
  expect(s.getPlayerView(me.id).pendingDecision).toBeUndefined();
  expect(s.getPlayerView(b.id).pendingDecision).toBeUndefined();
  const step=s.stepAiOnce();
  expect(step).toMatchObject({acted:true,playerId:a.id,summary:'ruler.free-play'});
  const quote=seen.at(-1)?.rulerSeals?.pending;
  expect(quote).toMatchObject({kind:'free-play',issuerPlayerId:me.id});
  expect(quote).not.toHaveProperty('candidates');
  expect(state.cards.find(x=>x.instanceId==='private-ruler-hand')?.zone).toBe(rivalPower===6?'attack_area':'hand');
  expect(p(a.id).mana).toBe(8);
});
it('J05 publishes the committed direct Ruler lock once without exposing the binding or private menu',()=>{
  const {s,state,me,a,b,p,issue,send,bindings}=setup();
  p(a.id).locationId=p(b.id).locationId='magic_workshop';
  issue([a.id,b.id]);
  const paid=bindings().find(x=>x.boundPlayerId===a.id)!;
  const ordinary=me.commandSeals;
  send({type:'use_ruler_seal_binding',bindingId:paid.id});
  const choice=s.getPlayerView(me.id).pendingDecision!;
  expect(choice.candidates).toContain('lock_movement');
  send({type:'choose_target',decisionId:choice.id,selectedIds:['lock_movement']});
  expect(rulerSealMovementLocked(state,a.id)).toBe(true);
  expect(bindings().find(x=>x.id===paid.id)?.spent).toBe(true);
  expect(state.players.find(x=>x.id===me.id)?.commandSeals).toBe(ordinary);
  expect(state.abilityRuntime!.events.filter(x=>x.type==='ruler_seal_spent'&&x.playerId===a.id)).toHaveLength(1);
  for(const viewer of [me.id,a.id,'spectator:j05']){
    const projection=s.projectToClientState(viewer);
    const rows=projection.logs.flatMap(log => log.payload?.tableJournal as Record<string,unknown>[] ?? [])
      .filter(f=>f.kind==='ruler_seal_spent');
    expect(rows).toEqual([{kind:'ruler_seal_spent',actor:me.id,players:[a.id]}]);
    expect(projection.recentVisualEvents.filter(e=>String(e.kind)==='ruler_seal_spent')).toMatchObject([
      {kind:'ruler_seal_spent',actorPlayerId:me.id,targetPlayerIds:[a.id]},
    ]);
  }
});
