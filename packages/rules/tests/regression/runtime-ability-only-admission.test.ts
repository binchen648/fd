import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { reactionCounterValue, setReactionCounterValue } from '../../src/ability/reaction-counter-capability';
import { loadAuthoringJson } from '../../src/ability/loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { classifyCardPlay, getLegalActions, initializeActionTurns, playAbilityCardBatch, resolveEffect, processAbilityEvent, projectAbilityState } from '../../src/ability/interpreter';
import type { ExecutableCardPack } from '../../src/ability/types';

// Runtime contract fixture only. Production authoring and generated files are untouched.
// B-approved mode/source identities:6b6cc38f and d48a47a8; use current production abilities.
const sources=[['achilles',1],['billy',1],['hokusai',1],['ibaraki',1],['ozymandias',1],['suzuka',1],['xiangyu',1],['xiangyu',2]] as const;
const ids=sources.map(([role,n])=>`servant.${role}.skill.sc-${role}-${n}`);
function raw(role:string) { return JSON.parse(readFileSync(`data/authoring/servants/servant.${role}.json`,'utf8')); }
function identity(c:any) { c.playTiming={mode:'ability_only'}; c.playRequirements=[]; delete c.cardFace.cost;delete c.cardFace.basePower;return c; }
let cached:ExecutableCardPack;
function pack() {
 if(cached)return cached;
 const input=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
 for(const archive of input.rules.archives)for(const c of archive.cards)if(ids.includes(c.id))identity(c);
 return cached=compileExecutableCardPack(input);
}
function setup(definitionId='servant.ibaraki.skill.sc-ibaraki-1',zone:'hand'|'skill'='skill',mana=12) {
 const session=afterKiritsuguSetup(createMatchSession({startingServantIds:['ibaraki','xiangyu','achilles','billy','hokusai','ozymandias','suzuka'].map(id=>'servant.'+id),humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],seed:20261130}));
 const state=session.state;state.abilityRuntime!.pack=structuredClone(pack());
 const source=state.cards.find(c=>c.definitionId===definitionId)!;const actor=state.players.find(p=>p.id===source.controllerPlayerId)!;
 for(const p of state.players){p.locationId='shinto';p.mana=12;p.vp=6;}actor.mana=mana;source.zone=zone;
 state.round={roundNumber:1,activePhase:'action',prioritySeat:actor.seat};state.modeState={};state.eventPlacements=[];state.currentSituationModifiers=[];
 state.abilityRuntime!.hostRequests=[];state.abilityRuntime!.responseWindows=[];delete state.abilityRuntime!.pendingDecision;
 initializeActionTurns(state);expect(session.dispatchPlayerAction(actor.id,{type:'skip_normal_move'}).ok).toBe(true);
 return {session,state,source,actor};
}
describe('explicit ability-only source admission',()=>{
 it.each(sources)('%s S%s loads and compiles without fabricated printed values',(role,n)=>{
  const archive=raw(role);identity(archive.cards.find((c:any)=>c.id===`servant.${role}.skill.sc-${role}-${n}`));
  expect(loadAuthoringJson(archive).report).toEqual([]);
  const d=pack().cards[`servant.${role}.skill.sc-${role}-${n}`]!;
  expect(d.playKind).toBe('ability_only');expect(d.cardFace).not.toHaveProperty('cost');expect(d.cardFace).not.toHaveProperty('basePower');
  expect(classifyCardPlay({...d,playKind:'attack'})).toEqual({playKind:'ability_only',destinationZone:'field'});
 });
 it.each([{mode:'unknown',phase:'action',window:'controller_play_card_window'},{mode:'ability_only',phase:'action',window:'controller_play_card_window'}])('rejects unknown or conflicting timing %j',timing=>{
  const archive=raw('ibaraki');archive.cards[0].playTiming=timing;
  expect(loadAuthoringJson(archive).report.some(issue=>issue.path==='playTiming')).toBe(true);
 });
 for(const id of ['servant.ibaraki.skill.sc-ibaraki-1','servant.xiangyu.skill.sc-xiangyu-1'])for(const zone of ['hand','skill'] as const)for(const mana of [7,8,12])for(const faceDown of [false,true])it(`rejects all ordinary entry points atomically ${id}/${zone}/${mana}/${faceDown}`,()=>{
  const {session,state,source,actor}=setup(id,zone,mana);const before=JSON.stringify(state);
  const actions=getLegalActions(state,actor.id);
  expect(actions.some(a=>['play_card','stage_attack_card'].includes(a.type)&&'cardInstanceId'in a&&a.cardInstanceId===source.instanceId)).toBe(false);
  expect(JSON.stringify(state)).toBe(before);
  for(const type of ['play_card','stage_attack_card'] as const){expect(session.dispatchPlayerAction(actor.id,{type,cardInstanceId:source.instanceId,faceDown}).ok).toBe(false);expect(JSON.stringify(state)).toBe(before);}
  expect(()=>playAbilityCardBatch(state,actor.id,[{cardInstanceId:source.instanceId,faceDown}])).toThrow();expect(JSON.stringify(state)).toBe(before);
 });
 it('rejects forged staged confirmation and preserves source/ledger',()=>{
  const {session,state,source,actor}=setup();(state.modeState as any).stagedAttacks={[actor.id]:[{type:'play_card',cardInstanceId:source.instanceId}]};const before=JSON.stringify(state);
  expect(session.dispatchPlayerAction(actor.id,{type:'confirm_staged_attack'}).ok).toBe(false);expect(JSON.stringify(state)).toBe(before);
 });
 it('blocks direct play_source_card effect before any state change',()=>{
  const {state,source,actor}=setup(undefined,'hand');const before=JSON.stringify(state);
  expect(()=>resolveEffect(state,{controllerId:actor.id,sourceCardId:source.instanceId,abilityId:'great-river-ogre-rampage',selections:{}},{type:'play_source_card'})).toThrow();expect(JSON.stringify(state)).toBe(before);
 });
 it('preserves Xiangyu own action ability and public/owner legal-action projection',()=>{
  const {session,state,source,actor}=setup('servant.xiangyu.skill.sc-xiangyu-1');
  const action={type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-xiangyu-1.arm-matrix'} as const;
  expect(getLegalActions(state,actor.id)).toContainEqual(action);
  expect(projectAbilityState(state,actor.id).legalActions).toContainEqual(action);
  expect(session.dispatchPlayerAction(actor.id,action).ok).toBe(true);expect(state.cards.find(c=>c.instanceId===source.instanceId)!.zone).toBe('skill');
  expect(state.abilityRuntime!.reactionArms).toEqual(expect.arrayContaining([expect.objectContaining({sourceCardId:source.instanceId,controllerId:actor.id})]));
 });
 it('preserves real printed zero attacks and passive abilities on normally playable cards',()=>{
  const d=pack().cards['servant.billy.skill.sc-billy-3']!;expect(d.cardFace).toMatchObject({cost:0,basePower:0});expect(classifyCardPlay(d).playKind).toBe('attack');
  const {session,state,actor}=setup();const source=state.cards.find(c=>c.definitionId==='servant.billy.skill.sc-billy-3')!;source.controllerPlayerId=actor.id;source.ownerPlayerId=actor.id;source.zone='hand';
  expect(session.dispatchPlayerAction(actor.id,{type:'stage_attack_card',cardInstanceId:source.instanceId}).ok).toBe(true);
 });
 it('does not let legacy classification restore attack identity',()=>{
  const {session,state,source,actor}=setup();state.abilityRuntime!.playRulesVersion='legacy-v0';const before=JSON.stringify(state);
  expect(session.dispatchPlayerAction(actor.id,{type:'stage_attack_card',cardInstanceId:source.instanceId}).ok).toBe(false);expect(JSON.stringify(state)).toBe(before);
 });
 it('rejects a passive deck-top effect play and rolls back spent Reaction',()=>{
  const {session,state,source,actor}=setup('servant.xiangyu.skill.sc-xiangyu-2');
  const passive=state.cards.find(c=>c.definitionId==='servant.xiangyu.skill.sc-xiangyu-1')!;
  for(const c of state.cards)if(c.controllerPlayerId===actor.id&&c.zone==='deck')c.zone='discard';
  passive.zone='deck';state.round.activePhase='battle';setReactionCounterValue(state,actor.id,'xiangyu.reaction',7);
  const before=JSON.stringify(state);
  expect(session.dispatchPlayerAction(actor.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-xiangyu-2.play-top'}).ok).toBe(false);
  expect(JSON.stringify(state)).toBe(before);expect(reactionCounterValue(state,actor.id,'xiangyu.reaction')).toBe(7);
 });
 it('filters passive hand cards from free-play choices and rejects a forged choice without spending',()=>{
  const {session,state,source,actor}=setup('servant.xiangyu.skill.sc-xiangyu-2');
  const passive=state.cards.find(c=>c.definitionId==='servant.xiangyu.skill.sc-xiangyu-1')!;passive.zone='hand';
  state.round.activePhase='battle';setReactionCounterValue(state,actor.id,'xiangyu.reaction',7);
  expect(session.dispatchPlayerAction(actor.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-xiangyu-2.play-hand-free'}).ok).toBe(true);
  const pending=state.abilityRuntime!.pendingDecision!;expect(pending).toBeDefined();
  expect(projectAbilityState(state,actor.id).pendingDecision!.candidates).not.toContain(passive.instanceId);
  const before=JSON.stringify(state);
  expect(session.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:pending.id,selectedIds:[passive.instanceId]}).ok).toBe(false);
  expect(JSON.stringify(state)).toBe(before);expect(reactionCounterValue(state,actor.id,'xiangyu.reaction')).toBe(7);
 });
 it('keeps passive battle-end halving without first playing the source',()=>{
  const {state,source,actor}=setup('servant.xiangyu.skill.sc-xiangyu-1');
  // Isolate this passive consumer; unrelated terminal-reward sources require full battle provenance.
  state.cards=[source];
  setReactionCounterValue(state,actor.id,'xiangyu.reaction',5);
  processAbilityEvent(state,{id:'ability-only-battle-end',type:'after_battle_ended',playerId:actor.id});
  expect(reactionCounterValue(state,actor.id,'xiangyu.reaction')).toBe(2);expect(source.zone).toBe('skill');
 });
 it('preserves compiled candidate identity through restore and rejects integrity tampering',()=>{
  const {session,state,source,actor}=setup();
  const snapshot=JSON.parse(JSON.stringify(session.serializeSession()));
  // A valid compiled contract fixture exercises normal restore; this is not production content admission.
  const restored=restoreMatchSession(snapshot);
  expect(restored.state.abilityRuntime!.pack.cards[source.definitionId]!.playTiming).toEqual({mode:'ability_only'});
  const before=JSON.stringify(restored.state);
  expect(restored.dispatchPlayerAction(actor.id,{type:'stage_attack_card',cardInstanceId:source.instanceId}).ok).toBe(false);
  expect(JSON.stringify(restored.state)).toBe(before);
  const tampered=structuredClone(snapshot);delete tampered.state.abilityRuntime.pack.cards[source.definitionId].playTiming.mode;
  expect(()=>restoreMatchSession(tampered)).toThrow();
 });
});

it('J05 projects the committed Xiang Yu battle-end Reaction decay without exposing the skill instance',()=>{
 const {session,state,source,actor}=setup('servant.xiangyu.skill.sc-xiangyu-1');
 state.cards=[source];
 state.round.activePhase='battle';
 setReactionCounterValue(state,actor.id,'xiangyu.reaction',5);
 const n=state.abilityRuntime!.events.length;
 (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 const ended=state.abilityRuntime!.events.slice(n);
 expect(reactionCounterValue(state,actor.id,'xiangyu.reaction')).toBe(2);
 expect(ended.filter(e=>e.type==='reaction_counter_halved_after_battle')).toMatchObject([
   {playerId:actor.id,before:5,after:2,delta:-3},
 ]);

 const projection=session.projectToClientState('spectator:j05');
 const rows=projection.logs.flatMap(l=>l.payload?.tableJournal as Record<string,unknown>[]??[])
   .filter(f=>f.kind==='reaction_counter_changed');
 expect(rows).toEqual([{kind:'reaction_counter_changed',actor:actor.id,deltas:[{player:actor.id,resource:'reaction',amount:-3}]}]);
 expect(projection.recentVisualEvents.filter(e=>String(e.kind)==='reaction_counter_changed')).toMatchObject([
   {kind:'reaction_counter_changed',actorPlayerId:actor.id,targetPlayerIds:[actor.id],delta:-3},
 ]);
});
