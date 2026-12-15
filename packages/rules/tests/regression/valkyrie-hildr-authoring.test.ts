import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CardInstance } from '../../src/schema/card';
import type { MatchSession } from '../../src/match-session';
import { expect,it } from 'vitest';
import { compileLoadedPlaytestPack,loadPlaytestContentPack,type CompiledPlaytestContentLibrary } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { createSeededGameState } from '../../src/tools/seeded-state';
import * as rules from '../../src/index';
import { HILDR_RECALL_ABILITY,rawHildrRecallAbility } from '../../src/ability/hildr-exact-recall';
const owner='servant.valkyrie',hildr='card.x-commanderhildr',ortlinde='card.x-commanderortlinde',thrud='card.x-commanderthrud';
function setup(zones:string[]=['removed_from_game','discard']) {
 const archive=JSON.parse(readFileSync(new URL('../fixtures/valkyrie-hildr-candidate-authoring.json', import.meta.url),'utf8')) as CompiledPlaytestContentLibrary['rules']['archives'][number];
 expect(archive.cards.find(x=>x.id===hildr).abilities.find(x=>x.id===HILDR_RECALL_ABILITY)).toEqual(rawHildrRecallAbility());
 const {library}=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:fileURLToPath(new URL('../../../../',import.meta.url))}));
 library.rules.archives=library.rules.archives.filter(a=>a.id!==owner);library.rules.archives.push(archive);
 const pack=compileExecutableCardPack(library);
 const session=rules.createMatchSession({humanPlayerId:'p1',humanPlayerIds:['p1','p2'],restorePackKind:'trusted_authoring_fixture'});
 const s=createSeededGameState({activeSeats:[1,2,3]});s.round.activePhase='action';s.round.prioritySeat=1;
 s.players[0]!.servantCardId=owner;s.players[0]!.locationId='miyama_town';
 session.state=s;session.logs=[];session.replay=[];session.replaySnapshots=[];session.battleHistory=[];
 const put=(instanceId:string,definitionId:string,zone:string,player='p1',controller=player):CardInstance=>({instanceId,definitionId,zone,controllerPlayerId:controller,ownerPlayerId:player,visibility:{scope:'public' as const}});
 s.cards=[put('h',hildr,'attack_area'),put('deck',thrud,'deck'),put('basic','card.cardb1','discard'),
  ...['discard','removed_from_game'].flatMap(zone=>[
   put('enemy-'+zone,ortlinde,zone,'p2'),
   put('borrowed-'+zone,thrud,zone,'p2','p1'),
  ]),
  ...(zones.includes('removed_from_game')?[put('o',ortlinde,'removed_from_game')]:[]),
  ...(zones.includes('discard')?[put('t',thrud,'discard')]:[])];
 rules.initializeAbilityRuntime(s,pack);rules.initializeActionTurns(s);
 s.abilityRuntime!.cardState.h={active:true,faceDown:false,playedRound:s.round.roundNumber};
 return {s,session};
}
const start={type:'activate_ability' as const,cardInstanceId:'h',abilityId:HILDR_RECALL_ABILITY};
const choose=(session:MatchSession,actor:string,id:string)=>session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:session.state.abilityRuntime!.pendingDecision!.id,selectedIds:[id]});
it.each([['removed_from_game','o'],['discard','t']])('chooses a legal card in %s, restores before payment, then closes and recalls exactly once',(zone,id)=>{
 const {s,session}=setup();
 expect(session.dispatchPlayerAction('p1',start).ok).toBe(true);
 expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual(['removed_from_game','discard']);
 expect(choose(session,'p2',zone).ok).toBe(false);
 expect(choose(session,'p1',zone).ok).toBe(true);
 expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual([id]);
 const privateId=s.abilityRuntime!.pendingDecision!.id;
 expect(session.getPlayerView('p1').pendingDecision?.candidates).toEqual([id]);
 for(const viewer of ['p2','spectator']){
  expect(session.getPlayerView(viewer).pendingDecision).toBeUndefined();
  expect(session.getClientProjection(viewer).interactionWindows.some(window=>window.id===privateId)).toBe(false);
 }
 expect(s.cards.find(c=>c.instanceId==='h')!.zone).toBe('attack_area');
 expect(s.abilityRuntime!.cardState.h.active).toBe(true);
 const restored=rules.restoreMatchSession(session.serializeSession(),{restorePackKind:'trusted_authoring_fixture'});
 expect(restored.getPlayerView('p1').pendingDecision?.candidates).toEqual([id]);
 const atomicSnapshot=()=>({
  cards:restored.state.cards,
  sourceState:restored.state.abilityRuntime!.cardState.h,
  events:restored.state.abilityRuntime!.events,
  pending:restored.state.abilityRuntime!.pendingDecision,
 });
 const beforeForged=structuredClone(atomicSnapshot());
 for(const illegal of ['enemy-'+zone,'borrowed-'+zone,'basic']){
  expect(choose(restored,'p1',illegal).ok).toBe(false);
  expect(atomicSnapshot()).toEqual(beforeForged);
 }
 const choice={type:'choose_target' as const,decisionId:restored.state.abilityRuntime!.pendingDecision!.id,selectedIds:[id]};
 const resolved=restored.dispatchPlayerAction('p1',choice);
 expect(resolved.ok,JSON.stringify(resolved.rejection)).toBe(true);
 const ownReceipts=restored.getClientProjection('p1').recentVisualEvents?.filter(e=>e.kind==='card_zone_transition' && e.fromZone==='discard') ?? [];
 expect(ownReceipts).toEqual(zone==='discard'?[expect.objectContaining({actorPlayerId:'p1',fromZone:'discard',toZone:'hand',cardInstanceId:id})]:[]);
 expect(restored.getClientProjection('p2').recentVisualEvents?.some(e=>e.kind==='card_zone_transition' && e.fromZone==='discard')).toBe(false);
 expect(restored.state.cards.find(c=>c.instanceId===id)).toMatchObject({zone:'hand',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 expect(restored.state.abilityRuntime!.cardState.h).toMatchObject({active:false,faceDown:true});
 expect(restored.state.cards.find(c=>c.instanceId==='h')!.zone).toBe('attack_area');
 expect(restored.state.abilityRuntime!.attackPlayFacts??[]).toEqual([]);
 expect(restored.dispatchPlayerAction('p1',choice).ok).toBe(false);
 const final=rules.restoreMatchSession(restored.serializeSession(),{restorePackKind:'trusted_authoring_fixture'});
 expect(final.state.cards).toEqual(restored.state.cards);
 expect(final.state.abilityRuntime!.events.filter(e=>e.type==='attack_closed'&&e.sourceCardId==='h')).toHaveLength(1);
});
it('no-target and stale decisions do not close or expose the source',()=>{
 const {s,session}=setup(['discard']);
 expect(session.dispatchPlayerAction('p1',start).ok).toBe(true);
 expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual(['discard']);
 expect(choose(session,'p1','removed_from_game').ok).toBe(false);
 expect(choose(session,'p1','discard').ok).toBe(true);
 s.cards.find(c=>c.instanceId==='t')!.zone='hand';
 expect(choose(session,'p1','t').ok).toBe(false);
 expect(s.abilityRuntime!.cardState.h.active).toBe(true);
 const none=setup([]);
 expect(none.session.dispatchPlayerAction('p1',start).ok).toBe(false);
 expect(none.s.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(none.s.abilityRuntime!.cardState.h.active).toBe(true);
});
