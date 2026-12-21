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