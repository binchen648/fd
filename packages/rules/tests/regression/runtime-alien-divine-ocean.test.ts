import { createAiPublicMemory, HeuristicPolicy } from '../../src/ai';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { expect,it } from 'vitest';
import { advanceAbilityPhase, isCanonicalGenericPendingDecisionForRestore, processAbilityEvent } from '../../src/ability/interpreter';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';

const id='event.alien_god.divine_ocean', abilityId=id+'.exchange-legacy', sourceId='divine-ocean-fixture';

function setup(){
  const session=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true});
  const state=session.state;
  advanceAbilityPhase(state,'action',3);
  const runtime=state.abilityRuntime!, [actor,other]=state.players;
  const existing=Object.values(runtime.pack.eventRules??{}).find(card=>card.cardType==='event'&&card.abilities.length)!;
  const ability={...existing.abilities[0]!,id:abilityId,kind:'phase_action' as const,
    activation:{phase:'action',opens:'controller_action_window'},effects:[],targets:[],conditions:[],ruleModifiers:[]};
  runtime.pack={...runtime.pack,eventRules:{...runtime.pack.eventRules,[id]:{...existing,id,name:'神代巨神海洋',abilities:[ability]}},
    eventCatalog:{...runtime.pack.eventCatalog,[id]:{id,name:'神代巨神海洋',tags:[],eventSetIds:[],printedReward:3}}};
  state.round.prioritySeat=actor!.seat;
  actor!.locationId='miyama_town'; actor!.mana=2;
  other!.locationId='shinto';
  state.eventPlacements=[{eventCardId:id,locationId:'miyama_town',visibility:{scope:'public'},ruleInstanceId:sourceId}];
  return {session,state,runtime,actor:actor!,other:other!};
}

it.each([[0,2],[3,0],[0,0]])('chooses separate X/Y only through the real local action (%d,%d)',(x,y)=>{
  const {session,state,runtime,actor,other}=setup();
  const command={type:'activate_ability' as const,cardInstanceId:sourceId,abilityId};
  expect(session.dispatchPlayerAction(other.id,command).ok).toBe(false);
  expect(session.getPlayerView(actor.id).legalActions).toContainEqual(expect.objectContaining(command));
  expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
  const before=actor.mana;
  expect(session.dispatchPlayerAction(actor.id,command).ok).toBe(true);
  const first=session.state.abilityRuntime!.pendingDecision!;
  expect(Object.values(session.state.abilityRuntime!.abilityUsage).every(n=>Number.isSafeInteger(n)&&n>=0)).toBe(true);
  expect(first.candidates).toContain('power:0');
  expect(first.candidates).toContain('power:3');
  expect(session.dispatchPlayerAction(other.id,{type:'choose_target',decisionId:first.id,selectedIds:['power:0']}).ok).toBe(false);
  expect(session.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:first.id,selectedIds:['power:4']}).ok).toBe(false);
  expect(session.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:first.id,selectedIds:['power:'+x]}).ok).toBe(true);
  const second=session.state.abilityRuntime!.pendingDecision!;
  expect(second.candidates).toContain('mana:0');
  expect(second.candidates).not.toContain('mana:'+ (Math.floor((9-x*3)/4)+1));
  expect(session.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:first.id,selectedIds:['power:0']}).ok).toBe(false);
  expect(session.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:second.id,selectedIds:['mana:'+y]}).ok).toBe(true);
  expect(state.players.find(p=>p.id===actor.id)?.mana).toBe(before+y);
  state.players.find(p=>p.id===actor.id)!.locationId='shinto';
  state.eventPlacements[0]!.visibility={scope:'hidden_until_trigger'};
  const result=resolveBattlefield(state,{battlefieldId:'shinto',participants:[
    {playerId:actor.id,totalPower:15},{playerId:other.id,totalPower:10}]}).nextState.battleResults.at(-1);
  const rows=result?.participantBreakdowns.find(row=>row.playerId===actor.id)?.modifiers
    .filter(row=>row.payload?.sourceId===id);
  expect(rows?.map(row=>row.value)).toEqual(x===0?[]:[x]);
  expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(session.dispatchPlayerAction(actor.id,command).ok).toBe(false);
});

it('does not expose an automatic gain when a local valid player declines to activate',()=>{
  const {session,state,runtime,actor}=setup();
  const command={type:'activate_ability' as const,cardInstanceId:sourceId,abilityId};
  expect(session.getPlayerView(actor.id).legalActions).toContainEqual(expect.objectContaining(command));
  expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
  actor.locationId='shinto';
  expect(session.dispatchPlayerAction(actor.id,command).ok).toBe(false);
  expect(JSON.stringify(state.abilityRuntime?.structuredPlayerFlagsByPlayer??{})).not.toContain('lostbelt.divine-ocean.legacy');
  expect(actor.mana).toBe(2);
});
it('grants actual U entry +3 once and validates an immutable pending continuation for restore',()=>{
  const {session,state,actor,other}=setup();
  actor.masterCardId='master.u-olga-marie';other.locationId='miyama_town';
  const entry={id:'ocean-alien-real-entry',type:'after_controller_enters_location',playerId:actor.id,
    locationId:'miyama_town' as const,locationChanged:true};
  processAbilityEvent(state,entry);
  processAbilityEvent(state,entry);
  processAbilityEvent(state,{...entry,id:'ocean-ordinary-entry',playerId:other.id});
  const flags=state.abilityRuntime!.structuredPlayerFlagsByPlayer!;
  expect(flags[actor.id]!['lostbelt.divine-ocean.legacy']).toBe(3);
  expect(flags[other.id]?.['lostbelt.divine-ocean.legacy']).toBeUndefined();
  expect(session.dispatchPlayerAction(actor.id,{type:'activate_ability',cardInstanceId:sourceId,abilityId}).ok).toBe(true);
  const d=state.abilityRuntime!.pendingDecision!;
  expect(session.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:d.id,selectedIds:['power:0']}).ok).toBe(true);
  const cold=structuredClone(state), pending=cold.abilityRuntime!.pendingDecision!;
  expect(pending.candidates).toEqual(['mana:0','mana:1','mana:2','mana:3']);
  expect(isCanonicalGenericPendingDecisionForRestore(cold,pending)).toBe(true);
  const incoherent=structuredClone(pending);
  incoherent.context.variables.oceanPower=4;
  expect(isCanonicalGenericPendingDecisionForRestore(cold,incoherent)).toBe(false);
  expect(isCanonicalGenericPendingDecisionForRestore(cold,d)).toBe(false);
});
it('publishes both affordable Divine Ocean choice windows through the formal viewer projection',()=>{
  const session=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true});
  const state=session.state;
  expect(state.abilityRuntime!.pack.eventRules?.[id]?.abilities).toEqual(expect.arrayContaining([expect.objectContaining({id:abilityId})]));
  advanceAbilityPhase(state,'action',10);
  state.round.prioritySeat=state.players[0]!.seat;
  const actor=state.players[0]!;
  actor.locationId='miyama_town';actor.mana=2;
  state.eventPlacements=[{eventCardId:id,locationId:'miyama_town',visibility:{scope:'public'},ruleInstanceId:sourceId}];
  const offer=session.getPlayerView(actor.id).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===abilityId);
  expect(offer).toMatchObject({eventSource:{name:'神代巨神海洋',locationId:'miyama_town'}});
  expect(session.dispatchPlayerAction(actor.id,offer!).ok).toBe(true);
  const first=session.getPlayerView(actor.id).pendingDecision!;
  expect(first.candidates).toEqual(['power:0','power:1','power:2','power:3']);
  const window=session.getClientProjection(actor.id).interactionWindows.find(w=>w.id===first.id);
  expect(window?.candidates?.map(row=>row.id)).toEqual(first.candidates);
  expect(window?.candidates?.map(row=>row.label)).toEqual(['不兑换','消耗 3 遗产，合计威力 +1','消耗 6 遗产，合计威力 +2','消耗 9 遗产，合计威力 +3']);
  const action=session.getPlayerView(actor.id).legalActions.find(a=>a.type==='choose_target'&&a.decisionId===first.id);
  expect(action?.candidates).toEqual(first.candidates);
  expect(session.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:first.id,selectedIds:['power:1']}).ok).toBe(true);
  const second=session.getPlayerView(actor.id).pendingDecision!;
  expect(second.candidates).toEqual(['mana:0','mana:1']);
  expect(session.getClientProjection(actor.id).interactionWindows.find(w=>w.id===second.id)?.candidates?.map(row=>row.label)).toEqual(['不兑换','消耗 4 遗产，获得 1 魔力']);
  const token=(viewer:string)=>session.getPlayerView(viewer).players.find(p=>p.id===actor.id)?.tokens?.find(t=>t.id==='lostbelt.divine-ocean.legacy');
  // Stage-one choice must not change the actual inventory ahead of commit.
  for(const viewer of [actor.id,'p2','spectator:test'])expect(token(viewer)?.stacks).toBe(9);
  expect(session.getPlayerView('p2').pendingDecision).toBeUndefined();
  expect(session.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:second.id,selectedIds:['mana:1']}).ok).toBe(true);
  for(const viewer of [actor.id,'p2','spectator:test'])expect(token(viewer)?.stacks).toBe(2);
  expect(session.state.players[0]!.mana).toBe(3);
  expect(session.getPlayerView(actor.id).pendingDecision).toBeUndefined();
});

it('AI consumes the same projected Divine Ocean choices without stalling',()=>{
  const session=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true});
  const state=session.state;
  advanceAbilityPhase(state,'action',10);
  const actor=state.players[0]!;
  state.round.prioritySeat=actor.seat;
  actor.locationId='miyama_town';actor.mana=2;
  state.eventPlacements=[{eventCardId:id,locationId:'miyama_town',visibility:{scope:'public'},ruleInstanceId:sourceId}];
  expect(session.dispatchPlayerAction(actor.id,{type:'activate_ability',cardInstanceId:sourceId,abilityId}).ok).toBe(true);
  for(let stage=0;stage<2;stage++){
    const pending=state.abilityRuntime!.pendingDecision!;
    expect(isCanonicalGenericPendingDecisionForRestore(state,pending)).toBe(true);
    const matchView=session.getClientProjection(actor.id);
    const command=new HeuristicPolicy().decide({playerId:actor.id,seat:actor.seat,seed:31,view:matchView.view,matchView,
      config:{difficulty:'standard'},memory:createAiPublicMemory(matchView)}).command;
    expect(command.type).toBe('choose_target');
    if(command.type!=='choose_target')throw Error('Ocean must resolve through an authorized choice');
    expect(command.decisionId).toBe(pending.id);
    expect(command.selectedIds).toHaveLength(1);
    expect(pending.candidates).toContain(command.selectedIds[0]);
    expect(session.dispatchPlayerAction(actor.id,command).ok).toBe(true);
  }
  expect(session.getPlayerView(actor.id).pendingDecision).toBeUndefined();
  expect(session.dispatchPlayerAction(actor.id,{type:'activate_ability',cardInstanceId:sourceId,abilityId}).ok).toBe(false);
});
