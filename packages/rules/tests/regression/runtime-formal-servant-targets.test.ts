import { describe, expect, it } from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {groupedAt} from '../../src/ability/moon-merge';
import {processAbilityEvent, collectTriggeredAbilities, executeAbility, advanceAbilityPhase} from '../../src/ability/interpreter';
function setup(servant:string,phase:'action'|'battle'='action'){
 const sess=createMatchSession({seed:20260907,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:[servant,'servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=sess.state,r=s.abilityRuntime!;
 delete r.pendingDecision;r.responseWindows=[];r.hostRequests=[];s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:2,activePhase:phase,prioritySeat:1};
 Object.assign(s,{modeState:{...((s as unknown as {modeState:object}).modeState),moonMerge:{round:2,other:'miyama_town',source:'fixture'}}});
 s.players.forEach((p,i)=>{p.locationId=i===0||i===2?'miyama_town':i===1?'moon_holy_grail':'shinto';p.mana=10;});
 const put=(id:string,owner='p1')=>{const c=s.cards.find(c=>c.definitionId===id&&c.controllerPlayerId===owner)!;
 Object.assign(c,{zone:'attack_area',visibility:{scope:'public'}});r.cardState[c.instanceId]={active:true,faceDown:false,playedRound:2,revealedByFaceUpPlay:true};return c.instanceId;};
 return {sess,s,put};
}
describe('formal servant target and merged field regressions',()=>{
 it('tracks opponents in both halves of the merged battlefield',()=>{
  const {sess,s,put}=setup('servant.hassanhf');
  const cardInstanceId=put('servant.hassanhf.skill.sc-hassanhf-1');
  expect(groupedAt(s,'miyama_town','moon_holy_grail')).toBe(true);
  expect(sess.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId,abilityId:'sc-hassanhf-1.track'}).ok).toBe(true);
  expect(Object.keys(s.abilityRuntime!.abilityUsage).filter(key=>key.includes('hassan:tracking')).map(k=>JSON.parse(k)[3])).toEqual(['p2','p3']);
 });
 it('drains entrants to either half of the merged battlefield',()=>{
  const {s,put}=setup('servant.ozymandias');
  put('servant.ozymandias.skill.sc-ozymandias-2');
  for(const id of ['p2','p3']){
   const locationId=s.players.find(p=>p.id===id)!.locationId!;
   processAbilityEvent(s,{type:'after_controller_enters_location',id:'test-entry-'+id,playerId:id,locationId,locationChanged:true});
  }
  expect(s.players.slice(1,3).map(p=>p.mana)).toEqual([8,8]);
 });
 it('rewards players on both halves on the source controller losing battle',()=>{
  const {sess,s,put}=setup('servant.ozymandias','battle');
  const source=put('servant.ozymandias.skill.sc-ozymandias-2');
  const attack=s.cards.find(c=>c.controllerPlayerId==='p3'&&c.zone==='deck')!;
  attack.definitionId='basic.strength.5';
  attack.zone='attack_area';attack.visibility={scope:'public'};
  s.abilityRuntime!.cardState[attack.instanceId]={active:true,faceDown:false,playedRound:2,permanentPowerBonus:10};
  for(const p of s.players)p.mana=4;
  (sess as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(s.abilityRuntime!.events.filter(e=>e.sourceCardId===source&&e.type==='same_location_mana_granted_before_close')
    .map(e=>[e.playerId,e.delta])).toEqual([['p1',3],['p2',3],['p3',3]]);
  expect(s.abilityRuntime!.cardState[source]?.active).toBe(false);
 });
 it('uses the formal Luck identity when resolving Blasphemy',()=>{
  const {sess,s,put}=setup('servant.nobunaga','battle');
  const cardInstanceId=put('servant.nobunaga.skill.sc-nobunaga-1');
  const luck=put('basic.luck','p3');
  const nonLuck=put('basic.preparation','p1');
  expect(sess.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId,abilityId:'servant.nobunaga.skill.sc-nobunaga-1.blasphemy'}).ok).toBe(true);
  expect(s.abilityRuntime!.cardState[luck]?.active).toBe(false);
  expect(s.abilityRuntime!.cardState[nonLuck]?.active).toBe(true);
  expect(s.abilityRuntime!.effectDefeats?.flatMap(f=>f.targetPlayerIds)).toContain('p3');
 });
});

import { initializeActionTurns } from '../../src/ability/interpreter';
import { countCommittedSkillCards } from '../../src/ability/round-skill-card-use';
import { createPostOpeningSession, dispatch, humans, referenceSevenMasters, playPair, choose } from '../acceptance/seven-roster-test-helpers';

function redSkillScenario(firstServant: 'servant.hassanhf' | 'servant.achilles' | 'servant.astolfo') {
 const sess=createPostOpeningSession({seed:20261223,preserveRosterOrder:true,humanPlayerIds:humans,
   startingMasterIds:[referenceSevenMasters[0],'master.caren',...referenceSevenMasters.slice(2)],
   startingServantIds:[firstServant,'servant.shakespeare','servant.drake','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=sess.state;
 Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});
 s.eventPlacements=[];s.currentSituationModifiers=[];
 Object.assign(s.modeState,{cardPlayForbids:[],closedLocations:[]});
 for (const p of s.players) {p.locationId=['p1','p2','p3'].includes(p.id)?'miyama_town':'magic_workshop';p.mana=12;p.vp=20;}
 initializeActionTurns(s);
 const own=(owner:string,definitionId:string)=>s.cards.find(c=>c.controllerPlayerId===owner&&c.definitionId===definitionId)!;
 const turn=(owner:string)=>{s.round.prioritySeat=s.players.find(p=>p.id===owner)!.seat;dispatch(sess,owner,{type:'skip_normal_move'});};
 const activate=(owner:string,id:string,abilityId:string)=>dispatch(sess,owner,{type:'activate_ability',cardInstanceId:own(owner,id).instanceId,abilityId});
 // Actual Shakespeare declaration provisions the official red-back Caren ascension AND native S3.
 const unlock=()=>activate('p2','servant.shakespeare.skill.sc-shakespeare-2','sc-shakespeare-2.role-reversal');
 const bind=()=>{activate('p2','master.caren.skill.s3','caren.s3.bind-opponent');choose(sess,'p2',['p1::penalty:1']);};
 return {sess,s,own,turn,activate,unlock,bind};
}

it('Hundred Faces tracks successful physical red skill uses once, not an innate master activation',()=>{
 const {sess,s,own,turn,activate,unlock,bind}=redSkillScenario('servant.hassanhf');
 turn('p1');
 playPair(sess,'p1',own('p1','servant.hassanhf.skill.sc-hassanhf-1').instanceId);
 activate('p1','servant.hassanhf.skill.sc-hassanhf-1','sc-hassanhf-1.track');
 expect(countCommittedSkillCards(s.abilityRuntime!.abilityUsage,s.round.roundNumber,'p1')).toBe(1);
 turn('p2');
 unlock();
 expect(countCommittedSkillCards(s.abilityRuntime!.abilityUsage,s.round.roundNumber,'p2')).toBe(1);
 bind();
 expect.soft(countCommittedSkillCards(s.abilityRuntime!.abilityUsage,s.round.roundNumber,'p2')).toBe(1);
 const ascension=own('p2','master.caren.skill.ascension');
 expect(ascension.zone).toBe('skill');
 playPair(sess,'p2',ascension.instanceId);
 expect.soft(countCommittedSkillCards(s.abilityRuntime!.abilityUsage,s.round.roundNumber,'p2')).toBe(2);
 turn('p3');
 const drake=own('p3','servant.drake.skill.sc-drake-1');
 playPair(sess,'p3',drake.instanceId);
 expect(countCommittedSkillCards(s.abilityRuntime!.abilityUsage,s.round.roundNumber,'p3')).toBe(1);
 const before=s.players.slice(1,3).map(p=>p.vp);
 s.round.activePhase='round_end';
 processAbilityEvent(s,{type:'round_end',id:'red-skill-tracking-round-end'});
 expect.soft(s.players.slice(1,3).map((p,i)=>before[i]!-p.vp)).toEqual([3,2]);
 processAbilityEvent(s,{type:'round_end',id:'red-skill-tracking-round-end'});
 expect(s.players.slice(1,3).map((p,i)=>before[i]!-p.vp)).toEqual([3,2]);
});

it('Blue Sky rejects physical red-backed master and servant skill plays atomically but not native master abilities',()=>{
 const {sess,s,own,turn,activate,unlock,bind}=redSkillScenario('servant.achilles');
 turn('p1');
 playPair(sess,'p1',own('p1','servant.achilles.skill.sc-achilles-2').instanceId);
 activate('p1','servant.achilles.skill.sc-achilles-2','sc-achilles-2.blue-sky');
 choose(sess,'p1',['forbid_skills']);
 turn('p2');
 unlock();
 bind();
 const master=own('p2','master.caren.skill.ascension');
 const cmd={type:'stage_attack_card' as const,cardInstanceId:master.instanceId,faceDown:false};
 expect.soft(sess.getPlayerView('p2').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===master.instanceId&&!a.faceDown)).toBe(false);
 const snapshot=structuredClone(s);
 expect.soft(sess.dispatchPlayerAction('p2',cmd).ok).toBe(false);
 expect.soft(s).toEqual(snapshot);
 turn('p3');
 const servant=own('p3','servant.drake.skill.sc-drake-1');
 const servantCmd={type:'stage_attack_card' as const,cardInstanceId:servant.instanceId,faceDown:false};
 expect(sess.getPlayerView('p3').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===servant.instanceId&&!a.faceDown)).toBe(false);
 expect(sess.dispatchPlayerAction('p3',servantCmd).ok).toBe(false);
});


it('Astolfo formal payment accepts a real red-backed target but rejects native master ability forced submission',()=>{
 const {sess,s,own,turn,activate,unlock}=redSkillScenario('servant.astolfo');
 turn('p1');
 playPair(sess,'p1',own('p1','servant.astolfo.skill.sc-astolfo-3').instanceId);
 turn('p2');
 unlock();
 const red=own('p2','master.caren.skill.ascension');
 const innate=own('p2','master.caren.skill.s3');
 expect(innate.zone).toBe('skill');
 playPair(sess,'p2',red.instanceId);
 Object.assign(s.round,{activePhase:'battle',prioritySeat:1});
 activate('p1','servant.astolfo.skill.sc-astolfo-3','servant.astolfo.skill.sc-astolfo-3.casseur-de-logistille');
 const choice=sess.getPlayerView('p1').pendingDecision!;
 expect(choice.candidates).toContain(red.instanceId);
 expect(choice.candidates).not.toContain(innate.instanceId);
 const before=structuredClone(s);
 expect(sess.dispatchPlayerAction('p1',{type:'choose_target',decisionId:choice.id,selectedIds:[innate.instanceId]}).ok).toBe(false);
 expect(s).toEqual(before);
 choose(sess,'p1',[red.instanceId]);
 const pay=sess.getPlayerView('p1').pendingDecision!;
 expect(pay.candidates).toContain('pay_alone');
 expect(sess.getPlayerView('p1').legalActions.every(a=>a.type==='choose_target')).toBe(true);
 for (const other of humans.slice(1)) expect(sess.getPlayerView(other).legalActions).toEqual([]);
 const beforeMana=s.players[0]!.mana;
 choose(sess,'p1',['pay_alone']);
 expect(s.players[0]!.mana).toBe(beforeMana-1);
 expect(s.cards.find(c=>c.instanceId===red.instanceId)?.zone).toBe('skill');
 expect(s.cards.find(c=>c.instanceId===innate.instanceId)?.zone).toBe('skill');
});

it.each([false, true])('Hundred Faces combat recon checks actual occupancy (occupied=%s)', occupied => {
 const {sess,s,own,turn}=redSkillScenario('servant.hassanhf');
 s.players[1]!.locationId=occupied?'recon':'shinto';
 const source=own('p1','servant.hassanhf.skill.sc-hassanhf-2');
 turn('p1');
 playPair(sess,'p1',source.instanceId);
 s.round.activePhase='battle';s.round.prioritySeat=1;
 const player=s.players[0]!;
 player.mana=8;
 // Seed the additional dark card a previous legal additional-attack effect could leave.
 // The source and first extra attack above still use regular formal staging.
 const second=s.cards.find(card=>card.controllerPlayerId==='p1'&&card.zone==='deck'&&card.definitionId.startsWith('basic.')&&s.abilityRuntime!.pack.cards[card.definitionId]?.cardFace.basePower!==undefined)!;
 expect(second).toBeDefined();
 second.zone='attack_area';
 second.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 s.abilityRuntime!.cardState[second.instanceId]={active:false,faceDown:true,playedRound:s.round.roundNumber};
 const pair={type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-hassanhf-2.activate-two'} as const;
 const recon={type:'activate_ability', cardInstanceId:source.instanceId, abilityId:'sc-hassanhf-2.recon'} as const;
 const offered=()=>sess.getPlayerView('p1').legalActions;
 if(occupied){
  const before=structuredClone(sess.state);
  expect(sess.dispatchPlayerAction('p1',recon).ok).toBe(false);
  expect(sess.state).toEqual(before);
  expect(sess.getPlayerView('p1').pendingDecision).toBeUndefined();
  expect(offered()).not.toContainEqual(recon);
  expect(offered()).toContainEqual(pair);
  dispatch(sess,'p1',pair);
  const pending=sess.getPlayerView('p1').pendingDecision!;
  expect(pending.candidates).toHaveLength(2);
  expect(pending.candidates).toContain(second.instanceId);
  choose(sess,'p1',pending.candidates);
  expect(sess.state.abilityRuntime!.usedAbilities['hassan:phantasm:'+source.instanceId]).toBe(s.round.roundNumber);
  expect(sess.state.abilityRuntime!.cardState[second.instanceId]?.faceDown).toBe(false);
  expect(sess.dispatchPlayerAction('p1',recon).ok).toBe(false);
 }else{
  expect(offered()).toContainEqual(recon);
  dispatch(sess,'p1',recon);
  expect(sess.state.players[0]!.locationId).toBe('recon');
  expect(sess.state.players[0]!.mana).toBe(10);
  expect(offered()).not.toContainEqual(recon);
  expect(offered()).not.toContainEqual(pair);
  expect(sess.dispatchPlayerAction('p1',pair).ok).toBe(false);
 }
});

it.each(['same-location','different-location','opponent-closed','not-played','no-temple','foreign-temple','rejected-play'] as const)('Ozymandias temple follows the committed S3 play (%s)',branch=>{
 let sess=createPostOpeningSession({seed:20261223,preserveRosterOrder:true,humanPlayerIds:humans,
   startingServantIds:['servant.ozymandias','servant.astolfo','servant.drake','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=sess.state;
 Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});
 s.eventPlacements=[];s.currentSituationModifiers=[];
 Object.assign(s.modeState,{cardPlayForbids:[],closedLocations:[]});
 for(const p of s.players){p.locationId=p.id==='p1'?'miyama_town':'magic_workshop';p.mana=12;p.vp=20;}
 initializeActionTurns(s);
 const temple=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.definitionId==='servant.ozymandias.skill.sc-ozymandias-1')!;
 const source=s.cards.find(c=>c.controllerPlayerId==='p1'&&c.definitionId==='servant.ozymandias.skill.sc-ozymandias-3')!;
 dispatch(sess,'p1',{type:'skip_normal_move'});
 if(branch!=='no-temple'){
   dispatch(sess,'p1',{type:'activate_ability',cardInstanceId:temple.instanceId,abilityId:temple.definitionId+'.place-temple'});
   expect(sess.state.cards.find(c=>c.instanceId===temple.instanceId)?.zone).toBe('field');
 }
 if(branch==='rejected-play'){
   const before=structuredClone(sess.state.abilityRuntime!.attackPlayFacts);
   expect(sess.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:source.instanceId,faceDown:true}).ok).toBe(false);
   expect(sess.state.abilityRuntime!.attackPlayFacts).toEqual(before);
 }
 if(branch==='different-location'||branch==='opponent-closed')s.players[0]!.locationId='shinto';
 if(branch!=='not-played'&&branch!=='rejected-play'){
   for(let i=0;i<2;i++){
     const basic=sess.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&sess.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand')&&!!a.faceDown===!!i);
     expect(basic).toBeDefined();dispatch(sess,'p1',basic!);
   }
   dispatch(sess,'p1',{type:'stage_attack_card',cardInstanceId:source.instanceId});
   dispatch(sess,'p1',{type:'confirm_staged_attack'});
   expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===source.instanceId&&!f.faceDown)).toBe(true);
   expect(s.abilityRuntime!.cardState[source.instanceId]?.active).toBe(branch==='different-location'||branch==='opponent-closed');
 }
 if(branch==='opponent-closed'){
   s.players[1]!.locationId='shinto';s.round.prioritySeat=2;
   dispatch(sess,'p2',{type:'skip_normal_move'});
   const astolfo=s.cards.find(c=>c.controllerPlayerId==='p2'&&c.definitionId==='servant.astolfo.skill.sc-astolfo-3')!;
   playPair(sess,'p2',astolfo.instanceId);
   s.players[1]!.mana=12;s.round.prioritySeat=2;s.round.activePhase='battle';
   const offered=sess.getPlayerView('p2').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId.endsWith('casseur-de-logistille'))!;
   dispatch(sess,'p2',offered);
   choose(sess,'p2',[source.instanceId]);
   for(let i=0;i<10&&s.abilityRuntime!.pendingDecision;i++){
     const next=s.abilityRuntime!.pendingDecision!;
     const target=next.candidates.find(id=>id==='pay_alone')??next.candidates.find(id=>id==='decline')??next.candidates[0]!;
     choose(sess,next.controllerId,[target]);
   }
   expect(s.abilityRuntime!.cardState[source.instanceId]?.active).toBe(false);
 }
 if(branch==='foreign-temple')sess.state.cards.find(c=>c.instanceId===temple.instanceId)!.controllerPlayerId='p2';
 s.round.activePhase='battle';
 if(branch==='different-location'){
   const forged={id:'battle-phase:'+s.round.roundNumber+':after_battle_ended',type:'after_battle_ended' as const,battlePhaseResolutionId:'battle-phase:'+s.round.roundNumber};
   expect(collectTriggeredAbilities(s,forged).some(t=>t.cardInstanceId===source.instanceId&&t.abilityId===source.definitionId+'.return-temple-after-battle')).toBe(false);
   expect(()=>executeAbility(s,{sourceCardId:source.instanceId,controllerId:'p1',abilityId:source.definitionId+'.return-temple-after-battle',event:forged,variables:{},selections:{}})).toThrow('Temple return requires');
   expect(s.cards.find(c=>c.instanceId===temple.instanceId)?.zone).toBe('field');
 }
 if(branch==='opponent-closed')sess=restoreMatchSession(sess.serializeSession());
 (sess as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 const expected=branch==='not-played'||branch==='rejected-play'||branch==='foreign-temple'?'field':'skill';
 expect(sess.state.cards.find(c=>c.instanceId===temple.instanceId)?.zone).toBe(expected);
 if(branch==='opponent-closed'||branch==='same-location'){
   expect(sess.state.abilityRuntime!.cardState[source.instanceId]?.active).toBe(false);
   const resultEvents=sess.state.abilityRuntime!.events.filter(e=>e.sourceCardId===source.instanceId&&e.abilityId===source.definitionId+'.return-temple-after-battle').length;
   (sess as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
   expect(sess.state.abilityRuntime!.events.filter(e=>e.sourceCardId===source.instanceId&&e.abilityId===source.definitionId+'.return-temple-after-battle')).toHaveLength(resultEvents);
 }
 if(branch==='same-location'){
   const nextRound=sess.state.round.roundNumber+1;
   advanceAbilityPhase(sess.state,'action',nextRound);
   sess.state.round.prioritySeat=1;sess.state.round.startingSeat=1;
   sess.state.players[0]!.locationId='miyama_town';sess.state.players[0]!.mana=12;
   // Bounded next-round setup: replenish two ordinary hand cards; the engine performs all actual plays and terminal moves.
   const stock=sess.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'&&sess.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
   expect(stock).toHaveLength(2);
   for(const c of stock){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
   initializeActionTurns(sess.state);
   dispatch(sess,'p1',{type:'skip_normal_move'});
   dispatch(sess,'p1',{type:'activate_ability',cardInstanceId:temple.instanceId,abilityId:temple.definitionId+'.place-temple'});
   for(let i=0;i<2;i++){
     const basic=sess.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&sess.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand')&&!!a.faceDown===!!i);
     expect(basic).toBeDefined();dispatch(sess,'p1',basic!);
   }
   dispatch(sess,'p1',{type:'stage_attack_card',cardInstanceId:source.instanceId});
   dispatch(sess,'p1',{type:'confirm_staged_attack'});
   expect(sess.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===source.instanceId&&f.round===nextRound&&!f.faceDown)).toBe(true);
   sess.state.round.activePhase='battle';
   (sess as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
   expect(sess.state.cards.find(c=>c.instanceId===temple.instanceId)?.zone).toBe('skill');
 }
});
