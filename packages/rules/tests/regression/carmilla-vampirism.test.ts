import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect,it } from 'vitest';
import { compileLoadedPlaytestPack,loadPlaytestContentPack,type CompiledPlaytestContentLibrary } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { CARMILLA_S1,CARMILLA_VAMPIRISM,rawCarmillaVampirism,isCarmillaVampirism } from '../../src/ability/carmilla-vampirism';
import { hasStorageManaOverflowReaction } from '../../src/ability/mana-transaction-capability';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { CardInstance } from '../../src/schema/card';
import * as rules from '../../src/index';
import { committedResourceEffect } from '../../src/projection/committed-resource-effect';
import { redactCarmillaVampirismReceipts } from '../../src/ability/carmilla-deployment-choice';

const owner='servant.carmilla';
type Options={donorMana?:number;actorMana?:number;bars?:boolean;nearMatch?:boolean;gainCap?:number;reactiveOverflow?:boolean;carenDonor?:boolean};
function setup({donorMana=8,actorMana=3,bars=false,nearMatch=false,gainCap,reactiveOverflow=false,carenDonor=false}:Options={}) {
  const archive=JSON.parse(readFileSync(new URL('../fixtures/carmilla-vampirism-source-unregistered.json',import.meta.url),'utf8')) as CompiledPlaytestContentLibrary['rules']['archives'][number];
  const source=archive.cards.find(c=>c.id===CARMILLA_S1)!;
  const authored=rawCarmillaVampirism();
  if(nearMatch)authored.effects[0]!.amount=-3;
  (source.abilities??=[]).push(authored);
  const {library}=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:fileURLToPath(new URL('../../../../',import.meta.url))}));
  library.rules.archives=library.rules.archives.filter(a=>a.id!==owner);
  library.rules.archives.push(archive);
  const pack=compileExecutableCardPack(library);
  expect(isCarmillaVampirism(pack.cards[CARMILLA_S1]!.abilities.find(a=>a.id===CARMILLA_VAMPIRISM)!)).toBe(!nearMatch);
  const session=rules.createMatchSession({humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3','p4','p5'],restorePackKind:'trusted_authoring_fixture'});
  const state=createSeededGameState({activeSeats:[1,2,3,4,5]});
  state.round.activePhase='battle';state.round.prioritySeat=1;
  state.players[0]!.servantCardId=owner;
  for(const p of state.players){if(p.status==='active')p.locationId=p.seat<=3?'shinto':'miyama_town';p.mana=5;}
  state.players[0]!.mana=actorMana;state.players[1]!.mana=donorMana;
  session.state=state;session.logs=[];session.replay=[];session.replaySnapshots=[];session.battleHistory=[];
  const put=(instanceId:string,definitionId:string,player:string):CardInstance=>({
    instanceId,definitionId,zone:'attack_area',ownerPlayerId:player,controllerPlayerId:player,visibility:{scope:'public'},
  });
  state.cards=[put('c1',CARMILLA_S1,'p1'),put('p2-win','basic.strength.1','p2'),
    put('p4-other-win','basic.strength.5','p4'),put('p5-other-lose','basic.strength.1','p5')];
  if(carenDonor){
    state.players[1]!.masterCardId='master.caren';
    state.cards.push({...put('private-caren-s1','master.caren.skill.s1','p2'),zone:'skill',
      visibility:{scope:'owner_only',ownerPlayerId:'p2'}});
  }
  if(reactiveOverflow) state.cards.push(put('real-tesla-overflow','servant.tesla.skill.sc-tesla-2','p2'));
  rules.initializeAbilityRuntime(state,pack);rules.initializeActionTurns(state);
  if(gainCap!==undefined)state.ruleOverrides={...state.ruleOverrides,roundTotalManaGainCapByPlayer:{p1:{regular:gainCap,climax:gainCap}}};
  for(const c of state.cards)state.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  if(carenDonor){
    state.abilityRuntime!.cardState['private-caren-s1']!.active=false;
    rules.processAbilityEvent(state,{type:'game_start',id:'match-session-game-start'});
  }
  if(bars)state.abilityRuntime!.manaGainBlocked.push('p1');
  return session;
}
type Session=ReturnType<typeof setup>;
function resolve(session:Session) {
  (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
}
function window(session:Session,actor='p1') {
  return session.getPlayerView(actor).legalActions.find(a=>a.type==='resolve_response'&&a.abilityId===CARMILLA_VAMPIRISM);
}
const restore=(session:Session)=>rules.restoreMatchSession(session.serializeSession(),{restorePackKind:'trusted_authoring_fixture'});
const mana=(session:Session)=>session.state.players.map(p=>p.mana);
const receipts=(session:Session)=>session.state.abilityRuntime!.events.filter(e=>e.type==='carmilla_vampirism_mana_transferred');

it('picks another actual shared winner from the attested same battle; restores both stages and transfers exactly two only once',()=>{
  const start=setup();
  resolve(start);
  expect(start.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual(['p1','p2']);
  expect(start.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toEqual(['p4']);
  const offered=restore(start);
  const accept=window(offered)!;expect(accept).toBeDefined();
  expect(window(offered,'p2')).toBeUndefined();
  expect(window(offered,'spectator')).toBeUndefined();
  expect(offered.dispatchPlayerAction('p2',accept).ok).toBe(false);
  const before=mana(offered);
  const accepted=offered.dispatchPlayerAction('p1',accept);expect(accepted.ok,JSON.stringify(accepted.rejection)).toBe(true);
  expect(mana(offered)).toEqual(before);
  const selection=restore(offered);
  const detail=selection.getPlayerView('p1').pendingDecision!;
  expect(detail.candidates).toEqual(['p2']);
  expect(selection.getPlayerView('p2').pendingDecision).toBeUndefined();
  expect(selection.getPlayerView('spectator').pendingDecision).toBeUndefined();
  expect(selection.getClientProjection('spectator').interactionWindows.some(w=>w.id===detail.id)).toBe(false);
  for(const [actor,ids] of [['p2',['p2']],['p1',['p1']],['p1',['p3']],['p1',['p4']],['p1',['p2','p2']]] as const){
    expect(selection.dispatchPlayerAction(actor,{type:'choose_target',decisionId:detail.id,selectedIds:[...ids]}).ok).toBe(false);
    expect(mana(selection)).toEqual(before);expect(receipts(selection)).toEqual([]);
  }
  const choice={type:'choose_target' as const,decisionId:detail.id,selectedIds:['p2']};
  const done=selection.dispatchPlayerAction('p1',choice);expect(done.ok,JSON.stringify(done.rejection)).toBe(true);
  expect(mana(selection)).toEqual(before.map((value,index)=>value+(index===0?2:index===1?-2:0)));
  expect(receipts(selection)).toEqual([expect.objectContaining({playerId:'p2',controllerId:'p1',delta:2,visibility:'p1',battlefieldId:'shinto',abilityId:CARMILLA_VAMPIRISM})]);
  const completed=restore(selection);expect(receipts(completed)).toEqual(receipts(selection));
  expect(completed.dispatchPlayerAction('p1',choice).ok).toBe(false);
  expect(completed.dispatchPlayerAction('p1',accept).ok).toBe(false);
  expect(mana(completed)).toEqual(mana(selection));
});
it('declines cleanly and never creates receipts for zero balance, zero permitted gain, or a near-match source',()=>{
  const session=setup();resolve(session);const before=mana(session);
  const decline=session.getPlayerView('p1').legalActions.find(a=>a.type==='decline_this_window')!;
  expect(session.dispatchPlayerAction('p1',decline).ok).toBe(true);
  expect(mana(session)).toEqual(before);expect(receipts(session)).toEqual([]);
  for (const options of [{donorMana:0},{actorMana:12},{bars:true},{gainCap:0},{nearMatch:true}]){
    const bounded=setup(options);const initial=mana(bounded);resolve(bounded);
    expect(window(bounded)).toBeUndefined();expect(mana(bounded)).toEqual(initial);expect(receipts(bounded)).toEqual([]);
  }
});

it('rechecks a live, independently scored solo winner after the window and target were opened',()=>{
  const start=setup();
  start.state.cards.find(c=>c.instanceId==='p2-win')!.definitionId='basic.strength.5';
  resolve(start);
  expect(start.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual(['p2']);
  expect(start.dispatchPlayerAction('p1',window(start)!).ok).toBe(true);
  const atTarget=restore(start);
  const detail=atTarget.getPlayerView('p1').pendingDecision!;
  expect(detail.candidates).toEqual(['p2']);
  // Authoritative state can change due to other effects; a stale selection never becomes a drain.
  atTarget.state.players.find(p=>p.id==='p2')!.mana=0;
  const before=mana(atTarget);
  const d={type:'choose_target' as const,decisionId:detail.id,selectedIds:['p2']};
  const snapshot=structuredClone(atTarget.state.abilityRuntime!.pendingDecision);
  expect(atTarget.dispatchPlayerAction('p1',d).ok).toBe(false);
  expect(mana(atTarget)).toEqual(before);
  expect(receipts(atTarget)).toEqual([]);
  expect(atTarget.state.abilityRuntime!.pendingDecision).toEqual(snapshot);
});

it.each([
  ['partial donor balance', {donorMana:1}, 1],
  ['recipient storage cap and live Tesla overflow', {actorMana:11,reactiveOverflow:true}, 1],
  ['normal round gain cap', {gainCap:1}, 1],
  ['full transfer', {gainCap:2}, 2],
] as const)('conserves the actual amount under %s without an excess loss or fabricated reward',(_label,options,amount)=>{
  const start=setup(options);
  if('reactiveOverflow' in options)expect(hasStorageManaOverflowReaction(start.state,'p1')).toBe(true);
  resolve(start);
  expect(start.dispatchPlayerAction('p1',window(start)!).ok).toBe(true);
  const session=restore(start);
  const before=mana(session);
  const beforeSpent=structuredClone(session.state.abilityRuntime!.manaSpentThisRound);
  const detail=session.getPlayerView('p1').pendingDecision!;
  expect(detail.candidates).toEqual(['p2']);
  const result=session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:detail.id,selectedIds:['p2']});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(mana(session)).toEqual(before.map((value,index)=>value+(index===0?amount:index===1?-amount:0)));
  expect(receipts(session)).toEqual([expect.objectContaining({delta:amount,before:before[1],after:before[1]!-amount})]);
  expect(session.state.abilityRuntime!.manaSpentThisRound).toEqual(beforeSpent);
  expect(session.state.abilityRuntime!.manaGainedThisRound.byPlayer.p1).toBe(amount);
  expect(session.state.abilityRuntime!.events.some(e=>e.type==='player_defeated_by_mana_overflow'||e.type==='mana_storage_overflow_power_added')).toBe(false);
});

it('re-quotes a still-positive smaller amount after restoring the already-open choice',()=>{
  const start=setup();resolve(start);
  expect(start.dispatchPlayerAction('p1',window(start)!).ok).toBe(true);
  const session=restore(start);
  session.state.players[1]!.mana=1;
  const before=mana(session);
  const choice=session.getPlayerView('p1').pendingDecision!;
  expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:choice.id,selectedIds:['p2']}).ok).toBe(true);
  expect(mana(session)).toEqual(before.map((value,index)=>value+(index===0?1:index===1?-1:0)));
  expect(receipts(restore(session))).toEqual([expect.objectContaining({delta:1,playerId:'p2',controllerId:'p1'})]);
});

it.each([
  ['ordinary and donor crossing', {donorMana:3}, 2],
  ['capped at actual gain', {actorMana:11,reactiveOverflow:true}, 1],
] as const)('emits both actual mana transfers without disclosing private provenance: %s',(_label,options,amount)=>{
  const start=setup(options);resolve(start);
  expect(start.dispatchPlayerAction('p1',window(start)!).ok).toBe(true);
  const session=restore(start), before=mana(session);
  const d=session.getPlayerView('p1').pendingDecision!;
  const choice={type:'choose_target' as const,decisionId:d.id,selectedIds:['p2']};
  const applied=session.dispatchPlayerAction('p1',choice);
  expect(applied.ok,JSON.stringify(applied.rejection)).toBe(true);
  expect(mana(session).slice(0,2)).toEqual([before[0]!+amount,before[1]!-amount]);
  const sourceEvents=(m:Session)=>m.state.abilityRuntime!.events.filter(e=>e.sourceCardId==='c1'&&e.abilityId===CARMILLA_VAMPIRISM);
  const expected=[{player:'p1',resource:'mana',amount},{player:'p2',resource:'mana',amount:-amount}];
  const settled=restore(session);
  for(const m of [session,settled]){
    const emitted=sourceEvents(m);
    expect(emitted.flatMap(e=>committedResourceEffect(e)??[])).toEqual(expect.arrayContaining(expected));
    expect(emitted.flatMap(e=>committedResourceEffect(e)??[])).toHaveLength(2);
    expect(emitted.filter(e=>committedResourceEffect(e)).every(e=>e.visibility==='p1')).toBe(true);
    for(const viewer of ['p2','p3','spectator:p02']){
      expect(redactCarmillaVampirismReceipts(emitted,viewer).flatMap(e=>committedResourceEffect(e)??[])).toEqual([]);
      const raw=JSON.stringify(m.projectToClientState(viewer).logs);
      // The active face-up response itself can be public. Only its private
      // transfer facts and selection continuation must not appear.
      expect(raw).not.toContain('carmilla_vampirism_mana_adjusted');
      expect(raw).not.toContain('carmilla_vampirism_mana_transferred');
      expect(raw).not.toContain(d.id);
    }
  }
  expect(settled.dispatchPlayerAction('p1',choice).ok).toBe(false);
  expect(mana(settled)).toEqual(mana(session));
});

it('retires a donor Caren media at the first real mana crossing without revealing it to the thief',()=>{
  const start=setup({donorMana:3,carenDonor:true});
  const media=start.state.cards.find(c=>c.definitionId==='master.caren.skill.s2'&&c.ownerPlayerId==='p2')!;
  expect(media?.zone).toBe('skill');
  resolve(start);
  expect(start.dispatchPlayerAction('p1',window(start)!).ok).toBe(true);
  const session=restore(start), d=session.getPlayerView('p1').pendingDecision!;
  const applied=session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']});
  expect(applied.ok,JSON.stringify(applied.rejection)).toBe(true);
  expect(session.state.players[1]!.mana).toBe(1);
  expect(session.state.cards.find(c=>c.instanceId===media.instanceId)?.zone).toBe('removed_from_game');
  const restored=restore(session);
  const removal=restored.state.abilityRuntime!.events.filter(e=>e.type==='definition_skill_removed_on_first_mana_crossing');
  expect(removal).toEqual([expect.objectContaining({playerId:'p2',sourceCardId:'private-caren-s1',visibility:'p2',before:3,after:1})]);
  expect(JSON.stringify(applied.events)).not.toContain('private-caren-s1');
  expect(redactCarmillaVampirismReceipts(removal,'p2')).toEqual(removal);
  for(const viewer of ['p1','p3','spectator:p02']){
    expect(redactCarmillaVampirismReceipts(removal,viewer)).toEqual([]);
    expect(JSON.stringify(restored.projectToClientState(viewer).logs)).not.toContain('private-caren-s1');
  }
});
