import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadPlaytestContentPack} from '../packages/content/src/playtest-pack-loader';
import {MatchSession,createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson,BOUDICA_OATH_ADVANCE} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,initializeAbilityRuntime,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
const raw=JSON.parse(readFileSync('batch3-evidence/boudica-oath-advance-pilot.json','utf8'));
const skill=raw.cards[0];
const pids=['p1','p2','p3','p4','p5','p6','p7'];
const restorePackKind='trusted_authoring_fixture' as const;
const authoredBoudica=loadPlaytestContentPack('batch3-evidence/preflight/medusa-with-seventeen-pilot.json',{workspaceRoot:process.cwd()})
 .servants.find(x=>x.id==='servant.boudica')!;
it.each(['win','tie','loss','nero-order','no-battle','decline'] as const)('settles the advance oath only after a paid real choice (%s)',mode=>{
 const loaded=loadAuthoringJson(raw);
 expect(loaded.report).toEqual([]);
 let m=createMatchSession({seed:20261205,restorePackKind,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:pids});
 let s=m.state;
 const pack=s.abilityRuntime!.pack;
 const modeState=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete modeState.roundOpening;delete modeState.matchReveal;
 const wins=mode==='win'||mode==='nero-order'||mode==='tie';
 const hasBattle=wins||mode==='loss';
 if(mode==='nero-order') modeState.neroRoundOrder={round:s.round.roundNumber,playerId:'p2',sourceId:'test-nero-order-receipt',position:'first'};
 s.players[0]!.servantCardId='servant.boudica';
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='advance';s.round.prioritySeat=1;s.round.startingSeat=6;
 for(const p of s.players){p.vp=6;p.mana=7;if(p.id==='p1'||(p.id==='p2'&&hasBattle)) p.locationId='shinto'; else delete p.locationId;}
 s.cards=s.cards.filter(c=>!['attack_area','field'].includes(c.zone));
 const add=(instanceId:string,definitionId:string,ownerPlayerId:string,zone:'hand'|'deck'|'skill'|'attack_area')=>s.cards.unshift({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
 const normalizedLuck=authoredBoudica.startingDeck.entries.find(e=>e.entryType==='named'&&e.cardId==='basic.luck');
 expect(normalizedLuck).toMatchObject({entryType:'named',cardId:'basic.luck',copies:2});
 if(normalizedLuck?.entryType!=='named'||!normalizedLuck.cardId) throw new Error('Missing Luck in source deck');
 expect(pack.cards[normalizedLuck.cardId]).toBeDefined();
 add('oath',skill.id,'p1','skill'); add('luck',normalizedLuck.cardId,'p1','hand'); add('other-luck','basic.luck','p2','hand'); add('not-luck','basic.strength.3','p1','hand'); add('drawn','basic.strength.3','p1','deck');
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});
 const command={type:'activate_ability',cardInstanceId:'oath',abilityId:BOUDICA_OATH_ADVANCE} as const;
 expect(m.getPlayerView('p1').legalActions).toContainEqual(command);
 if (mode!=='decline'){
  const a=m.dispatchPlayerAction('p1',command);expect(a.ok, JSON.stringify(a.rejection)).toBe(true);
  const d=m.getPlayerView('p1').pendingDecision!;
  expect(d.candidates).toContain('luck');expect(d.candidates).not.toContain('not-luck');expect(d.candidates).not.toContain('other-luck');
  expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['other-luck']}).ok).toBe(false);
  expect(s.abilityRuntime!.ongoingEffects.some(o=>o.abilityId===BOUDICA_OATH_ADVANCE)).toBe(false);
  const choose=m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['luck']});
  expect(choose.ok,JSON.stringify(choose.rejection)).toBe(true);
  expect(s.cards.find(c=>c.instanceId==='luck')?.zone).toBe('discard');
  expect(s.cards.find(c=>c.instanceId==='drawn')?.zone).toBe('hand');
  expect(s.abilityRuntime!.ongoingEffects.find(o=>o.abilityId===BOUDICA_OATH_ADVANCE)?.ruleModifiers.map(m=>m.definition)).toMatchObject([{rule:'battle.totalPower',value:5},{laterPlayers:mode==='nero-order'?3:4}]);
  expect(m.getPlayerView('p1').legalActions).not.toContainEqual(command);
 }
 if(mode==='win'){
  const persistenceSecret='batch3-boudica-recovery-fixture',persistenceScope='batch3-boudica-oath';
  const recovery=new MatchSession({humanPlayerIds:pids,restorePackKind,persistenceSecret,persistenceScope},false);
  recovery.state=s;
  const snapshot=JSON.parse(JSON.stringify(recovery.serializeSession()));
  m=restoreMatchSession(snapshot,{restorePackKind,persistenceSecret,persistenceScope});
  s=m.state;
  expect(s.abilityRuntime!.ongoingEffects.some(o=>o.abilityId===BOUDICA_OATH_ADVANCE)).toBe(true);
 }
 if(hasBattle){
  add('p1-attack','basic.strength.3','p1','attack_area');
  add('p2-attack','basic.strength.5','p2','attack_area');
  const attacks=['p1-attack','p2-attack'];
  if(mode==='tie'||mode==='loss'){
   add('p2-extra',mode==='tie'?'basic.strength.3':'basic.strength.5','p2','attack_area');
   attacks.push('p2-extra');
  }
  for (const id of attacks) s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 if(!hasBattle) for (const player of s.players) delete player.locationId;
 advanceAbilityPhase(s,'battle');
 const before=m.state.players[0]!.vp;
 // Isolate the Oath's trust gate from unrelated global terminal triggers.
 const actualCards=s.cards;
 s.cards=actualCards.filter(c=>c.instanceId==='oath');
 try {
  processAbilityEvent(s,{id:'fake-boudica',type:'after_battle_ended',battlePhaseResolutionId:'battle-phase:'+s.round.roundNumber});
 } finally {
  s.cards=actualCards;
 }
 expect(m.state.players[0]!.vp).toBe(before);
 expect(s.abilityRuntime!.events.some(e=>e.abilityId===BOUDICA_OATH_ADVANCE&&e.type==='victory_points_adjusted')).toBe(false);
 (m as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 const winners=m.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds;
 if(hasBattle) expect(winners?.slice().sort()).toEqual(mode==='tie'?['p1','p2']:mode==='loss'?['p2']:['p1']);
 const awards=s.abilityRuntime!.events.filter(e=>e.abilityId===BOUDICA_OATH_ADVANCE&&e.type==='victory_points_adjusted').map(x=>x.delta);
 expect(awards).toEqual(wins?[mode==='nero-order'?3:4]:mode==='decline'?[]:[-2]);
 if(!hasBattle) expect(m.state.players[0]!.vp).toBe(before+(mode==='no-battle'?-2:0));
});
