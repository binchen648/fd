import { expect, it } from 'vitest';
import contentLibrary from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import {compileLoadedPlaytestPack,loadPlaytestContentPack} from '../../../content/src/playtest-pack-loader';

it('production Jinako archive compiles natively and rejects incorrect source type or play mode',()=>{
 expect(contentLibrary.masters.some(m=>m.id==='master.jinako')).toBe(true);
 const library=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
 expect(compileExecutableCardPack(library).cards['master.jinako.skill.s1']).toBeDefined();
 for(const mutation of ['type','mode']){
   const bad=structuredClone(library);
   const archive=bad.rules.archives.find(a=>a.id==='master.jinako')!;
   const card=archive.cards[0] as any;
   if(mutation==='type')card.cardType='servant_skill';
   else {card.playTiming={phase:'action',window:'controller_play_card_window'};card.cardFace.cost=0;card.cardFace.basePower=1;}
   expect(()=>compileExecutableCardPack(bad)).toThrow(/Jinako/);
 }
});
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { projectCurrentPlayerPowers } from '../../src/core/combat-resolver';
import { calculateCardPower, initializeActionTurns } from '../../src/ability/interpreter';
import { createPostOpeningSession, finishOpening, humans, type Session } from '../acceptance/seven-roster-test-helpers';

const ID='master.jinako', SOURCE=ID+'.skill.s1';
const auth={persistenceSecret:'jinako-a1-wip-test',persistenceScope:'jinako-a1-wip-test'};
// Exact ordered rosters from the previously reviewed seed-17 scenarios.
const jinakoFixtureMasters = ['master.jinako','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'] as const;
function room(servant:string,extraMaster?:string){
  switch(extraMaster ? servant+':'+extraMaster : servant){
    case 'servant.artoriac': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
    case 'servant.atalanta': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.atalanta','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.drake': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
    case 'servant.hokusai': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.hokusai','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.ishtar': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.ishtar','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.jeanne': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.jeanne','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.kagetora': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.kagetora','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.melusine': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.melusine','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.mordred': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.mordred','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.morgan': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.morgan','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.mozart': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.mozart','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.nero': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.nero','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.oberon': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.oberon','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.okita': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.okita','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.sasaki': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.sasaki','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.shakespeare': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.shakespeare','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.skadi': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.skadi','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.xiangyu': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:jinakoFixtureMasters,startingServantIds:['servant.xiangyu','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.okita:master.tokiomi': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.jinako','master.tokiomi','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],startingServantIds:['servant.okita','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    case 'servant.artoriac:master.shiki-ryougi': return createPostOpeningSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.jinako','master.shiki-ryougi','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
    default: throw new Error('Unregistered Jinako fixture: '+servant+'/'+extraMaster);
  }
}
const special=(c:Session['state']['cards'][number])=>['basic.preparation','basic.surveil','basic.luck'].includes(c.definitionId);
it('gives the printed own basic-special current power from the actual opening native deck',()=>{
 const s=room('servant.nero'); const r=s.state.abilityRuntime!;
 expect(s.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===SOURCE)).toMatchObject({instanceId:'p1-'+SOURCE,zone:'skill'});
 const attack=s.state.cards.find(c=>c.ownerPlayerId==='p1'&&special(c))!;
 expect(attack).toBeDefined();
 // Bounded combat fixture: actual native card and true entry helper, no fabricated definition.
 attack.zone='attack_area';attack.visibility={scope:'public'};r.cardState[attack.instanceId]={active:true,faceDown:false};
 const printed=Number(r.pack.cards[attack.definitionId]!.cardFace.basePower);
 expect(calculateCardPower(s.state,attack.instanceId,0).value).toBe(printed+6);
});

import { openingNativePrintedBasicSpecialCount,jinakoPrintedSpecialPower, requireJinakoNativeOpeningComposition } from '../../src/ability/jinako-opening-power';
import { loadAuthoringJson } from '../../src/ability/loader';
import partial from '../../../../data/authoring/masters/master.jinako.json';

const actor='p1';
const restore=(s:Session)=>restoreMatchSession(JSON.parse(JSON.stringify(s.serializeSession())),auth);
const power=(s:Session,id:string)=>calculateCardPower(s.state,id,0);
function prepareAction(s:Session) {
  const st=s.state;st.round.activePhase='action';st.round.startingSeat=1;st.round.prioritySeat=1;
  st.eventPlacements=[];st.currentSituationModifiers=[];delete st.currentSituationCardId;
  for(const p of st.players){p.locationId=p.id===actor?'miyama_town':'shinto';if(p.id===actor)p.mana=12;}
  initializeActionTurns(st);
}
function playNative(s:Session,cardId:string) {
  prepareAction(s);
  const st=s.state, card=st.cards.find(c=>c.instanceId===cardId)!;
  if(card.zone!=='hand') {
    const hand=st.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!;
    expect(hand).toBeDefined();
    hand.zone='deck';card.zone='hand';card.visibility={scope:'owner_only',ownerPlayerId:actor};
  }
  const other=st.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==cardId)!;
  expect(other).toBeDefined();
  expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
  expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:cardId,faceDown:false}).ok).toBe(true);
  expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);
  expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
  expect(st.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===cardId&&f.playerId===actor)).toBe(true);
}
it.each([
 ['servant.artoriac',0,8],['servant.nero',1,6],['servant.drake',4,1],['servant.oberon',5,1],['servant.jeanne',6,1],
] as const)('reads real finalized native history for %s: Y=%i X=%i, restores after actual play',(servant,y,x)=>{
  let s=room(servant);
  expect(openingNativePrintedBasicSpecialCount(s.state,actor)).toBe(y);
  expect(jinakoPrintedSpecialPower(y)).toBe(x);
  const native=s.state.cards.find(c=>c.ownerPlayerId===actor&&(y?special(c):c.zone==='hand'&&s.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'))!;
  expect(native).toBeDefined();
  const id=native.instanceId, printed=Number(s.state.abilityRuntime!.pack.cards[native.definitionId]!.cardFace.basePower);
  playNative(s,id);
  expect(power(s,id).value).toBe(printed+(y?x:0));
  expect(openingNativePrintedBasicSpecialCount(s.state,actor)).toBe(y);
  s=restore(s);
  expect(openingNativePrintedBasicSpecialCount(s.state,actor)).toBe(y);
  expect(power(s,id).value).toBe(printed+(y?x:0));
  for(const viewer of ['p1','p2','spectator:jinako']) {
    const wire=JSON.stringify(s.projectToClientState(viewer));
    expect(wire).not.toContain('openingDeckMembership');
    expect(wire).not.toContain('membersByPlayer');
  }
});
it('uses only the old immutable complete membership, never current zone, ownership, definition, generated extras, or draw order',()=>{
 const s=room('servant.nero'), r=s.state.abilityRuntime!;
 const id=s.state.cards.find(c=>c.ownerPlayerId===actor&&special(c))!.instanceId;
 const source=s.state.cards.find(c=>c.instanceId===id)!;
 // Test-only altered current face and control, not claimed legal signed transitions.
 source.zone='removed_from_game';source.ownerPlayerId='p2';source.controllerPlayerId='p2';
 source.definitionId='card.carda1';
 s.state.cards.reverse();
 const late=s.state.cards.find(c=>c.ownerPlayerId!==actor&&c.instanceId!==id&&special(c))!;
 expect(late).toBeDefined();
 late.controllerPlayerId=actor;late.ownerPlayerId=actor;late.zone='deck';
 expect(openingNativePrintedBasicSpecialCount(s.state,actor)).toBe(1);
 expect(jinakoPrintedSpecialPower(-1)).toBeUndefined();
 expect(jinakoPrintedSpecialPower(NaN)).toBeUndefined();
 const ledger=r.openingDeckMembership!;
 delete r.openingDeckMembership;
 expect(openingNativePrintedBasicSpecialCount(s.state,actor)).toBeUndefined();
 r.openingDeckMembership={status:'pending',version:1};
 expect(openingNativePrintedBasicSpecialCount(s.state,actor)).toBeUndefined();
 r.openingDeckMembership=ledger;
 if(ledger.status!=='finalized')throw Error('missing witness');
 ledger.membersByPlayer[actor]!.pop();
 expect(openingNativePrintedBasicSpecialCount(s.state,actor)).toBeUndefined();
});
it('keeps the gain per own current basic attack; common face-down, source and global prevention gates still apply',()=>{
 const s=room('servant.drake'), st=s.state; let r=st.abilityRuntime!;
 const a=st.cards.find(c=>c.ownerPlayerId===actor&&special(c))!;
 const enemy=st.cards.find(c=>c.ownerPlayerId!==actor&&special(c));
 expect(enemy).toBeDefined();
 const printed=Number(r.pack.cards[a.definitionId]!.cardFace.basePower);
 const nonbasic=st.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.drake.skill.sc-drake-1')!;
 expect(r.pack.cards[nonbasic.definitionId]?.cardType).not.toBe('basic_attack');
 const enemyPower=Number(r.pack.cards[enemy!.definitionId]!.cardFace.basePower);
 playNative(s,a.instanceId);
 r=st.abilityRuntime!;
 expect(power(s,a.instanceId).value).toBe(printed+1);
 expect(r.pack.cards[a.definitionId]!.cardFace.basePower).toBe(printed);
 expect(power(s,enemy!.instanceId).value).toBe(enemyPower);
 expect(power(s,nonbasic.instanceId).lines.some(line=>line.label.includes('吉娜可'))).toBe(false);
 const active=st.cards.find(c=>c.instanceId===a.instanceId)!;
 active.controllerPlayerId='p2';expect(power(s,a.instanceId).value).toBe(printed);
 active.controllerPlayerId=actor;
 r.cardState[a.instanceId]!.faceDown=true;expect(power(s,a.instanceId).value).toBe(0);
 r.cardState[a.instanceId]!.faceDown=false;
 // Test-only effective-color boundary, not a claim of legitimate token generation.
 r.cardState[a.instanceId]!.colorTokenAttribute='力量';
 expect(power(s,a.instanceId).value).toBe(printed);
 expect(openingNativePrintedBasicSpecialCount(st,actor)).toBe(4);
 delete r.cardState[a.instanceId]!.colorTokenAttribute;
 r.preventEffects=true;expect(power(s,a.instanceId).value).toBe(printed);
 r.preventEffects=false;
 const activeTotal=projectCurrentPlayerPowers(st,[actor])[actor]!;
 r.cardState[a.instanceId]!.active=false;
 const closedTotal=projectCurrentPlayerPowers(st,[actor])[actor]!;
 expect(activeTotal-closedTotal).toBe(printed+1);
 r.cardState[a.instanceId]!.active=true;
 // Test-only control boundary on an actual other player's physical basic.
 const controlled=st.cards.find(c=>c.instanceId===enemy!.instanceId)!;
 controlled.controllerPlayerId=actor;
 expect(power(s,controlled.instanceId).value).toBe(enemyPower+1);
 const provider=st.cards.find(c=>c.definitionId===SOURCE)!;
 provider.zone='removed_from_game';expect(power(s,a.instanceId).value).toBe(printed);
});
it('rejects the wrong typed clause/source/formula; opening composition guard detects an in-place starter redefinition',()=>{
 const base=structuredClone(partial);
 expect(loadAuthoringJson(base).report).toEqual([]);
 for(const mode of ['floor','owner','source','scope'] as const){
  const candidate=structuredClone(partial);
  const c=candidate.cards[0]!, m=c.abilities[0]!.ruleModifiers[0]!;
  if(mode==='floor')m.min=0;
  if(mode==='owner')c.owner.id='master.fake';
  if(mode==='source')c.id='master.jinako.skill.fake';
  if(mode==='scope')m.scope.cardType='servant_skill';
  expect(loadAuthoringJson(candidate).report.length).toBeGreaterThan(0);
 }
 const s=room('servant.nero'), native=s.state.cards.find(c=>c.ownerPlayerId===actor&&special(c))!;
 native.definitionId='card.carda1';
 expect(()=>requireJinakoNativeOpeningComposition(s.state)).toThrow(/exact native opening/);
});

it('rejects a malformed signed native membership row without accepting fallback X=8',()=>{
 const s=room('servant.nero'), ledger=s.state.abilityRuntime!.openingDeckMembership!;
 if(ledger.status!=='finalized')throw Error('expected witness');
 ledger.membersByPlayer[actor]!.pop();
 expect(openingNativePrintedBasicSpecialCount(s.state,actor)).toBeUndefined();
 expect(()=>restore(s)).toThrow(/Invalid MatchSession state container/);
});

import { stepGameLoop } from '../../src/core/game-loop';
import { committedResourceEffect } from '../../src/projection/committed-resource-effect';
const departure='jinako.workshop-departure';
function workshopRoom(balance:number) {
  const s=room('servant.drake');
  Object.assign(s.state.round,{activePhase:'advance',startingSeat:1,prioritySeat:1});
  s.state.eventPlacements=[];s.state.currentSituationModifiers=[];delete s.state.currentSituationCardId;
  for(const p of s.state.players)delete p.locationId;
  const deploy=s.legalDeploymentActions(actor).find(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop')!;
  expect(deploy).toBeDefined();
  expect(s.dispatchPlayerAction(actor,deploy).ok).toBe(true);
  expect(current(s).locationId).toBe('magic_workshop');
  // Bounded remaining-seat preparation with the real workshop entry preserved.
  Object.assign(s.state.round,{activePhase:'action',startingSeat:1,prioritySeat:1});
  for(const p of s.state.players){if(p.id===actor)p.mana=balance;else p.locationId='recon';}
  initializeActionTurns(s.state);
  return s;
}
const current=(s:Session)=>s.state.players.find(p=>p.id===actor)!;
const losses=(s:Session)=>s.state.abilityRuntime!.events.filter(e=>e.abilityId===departure);
it.each([10,5,4,3])('charges actual workshop departure once after fee, floor at zero (%i mana)',balance=>{
  let s=workshopRoom(balance);
  const move=s.getPlayerView(actor).legalActions.find(a=>a.type==='normal_move'&&a.locationId==='shinto');
  expect(move).toMatchObject({manaCost:3});
  const paidBefore=s.state.abilityRuntime!.manaSpentThisRound?.[actor]??0;
  expect(s.dispatchPlayerAction(actor,{type:'normal_move',locationId:'shinto'}).ok).toBe(true);
  expect(s.state.abilityRuntime!.manaSpentThisRound?.[actor]).toBe(paidBefore+3);
  expect(current(s).locationId).toBe('shinto');
  expect(current(s).mana).toBe(Math.max(0,balance-6));
  expect(losses(s).length).toBe(balance>3?1:0);
  if(balance>3)expect(committedResourceEffect(losses(s)[0]!)).toEqual({player:actor,resource:'mana',amount:-Math.min(3,balance-3)});
  s=restore(s);expect(current(s).mana).toBe(Math.max(0,balance-6));
  expect(losses(s).length).toBe(balance>3?1:0);
});
it('does not levy while quoting, skipping, failing or merely remaining in workshop',()=>{
  const s=workshopRoom(2);s.getPlayerView(actor);const before=structuredClone(s.state);
  expect(s.dispatchPlayerAction(actor,{type:'normal_move',locationId:'shinto'}).ok).toBe(false);
  expect(s.state).toEqual(before);
  expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
  expect(current(s).mana).toBe(2);expect(losses(s)).toEqual([]);
});
it('offline actual movement applies same loss, leaving input unchanged',()=>{
  const s=workshopRoom(10), before=structuredClone(s.state);
  const result=stepGameLoop(s.state,{action:{type:'move',playerId:actor,to:'shinto',movementKind:'normal'}});
  expect(result.nextState.players.find(p=>p.id===actor)).toMatchObject({locationId:'shinto',mana:4});
  expect(result.nextState.abilityRuntime!.events.filter(e=>e.abilityId===departure)).toHaveLength(1);
  expect(s.state).toEqual(before);
});

it('real dash from the workshop levies loss, not a second movement payment',()=>{
  const s=workshopRoom(12);
  const dash=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='basic.surveil')!;
  expect(dash).toBeDefined();
  if(dash.zone!=='hand'){
    const hand=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!;
    hand.zone='deck';dash.zone='hand';dash.visibility={scope:'owner_only',ownerPlayerId:actor};
  }
  const other=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==dash.instanceId)!;
  const id=dash.instanceId;
  expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
  expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:id}).ok).toBe(true);
  expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);
  expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
  const activation=s.getPlayerView(actor).legalActions.find(a=>a.type==='activate_ability'&&a.cardInstanceId===id&&a.abilityId==='basic.surveil.battle-dash');
  expect(activation).toBeDefined();expect(s.dispatchPlayerAction(actor,activation!).ok).toBe(true);
  const decision=s.getPlayerView(actor).legalActions.find(a=>a.type==='choose_target');
  if(decision?.type!=='choose_target')throw Error('Dash target missing');
  expect(decision.candidates).toContain('miyama_town');
  const before=current(s).mana, paid=s.state.abilityRuntime!.manaSpentThisRound?.[actor];
  expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:decision.decisionId,selectedIds:['miyama_town']}).ok).toBe(true);
  expect(current(s)).toMatchObject({locationId:'miyama_town',mana:before-3});
  expect(losses(s)).toHaveLength(1);
  expect(s.state.abilityRuntime!.manaSpentThisRound?.[actor]).toBe(paid);
});
it('honors global prevention and rejects incorrect typed departure clause',()=>{
  const s=workshopRoom(10);s.state.abilityRuntime!.preventEffects=true;
  expect(s.dispatchPlayerAction(actor,{type:'normal_move',locationId:'shinto'}).ok).toBe(true);
  expect(current(s).mana).toBe(7);expect(losses(s)).toEqual([]);
  const bad=structuredClone(partial);
  bad.cards[0]!.abilities[1]!.ruleModifiers[0]!.value=-2;
  expect(loadAuthoringJson(bad).report.length).toBeGreaterThan(0);
});

it('real distinct workshop departures around the next deployment each levy independently, same-place and non-workshop legs do not',()=>{
  let s=workshopRoom(12);
  // Same location cannot levy. A normal committed move from a true deployment does.
  expect(s.dispatchPlayerAction(actor,{type:'normal_move',locationId:'magic_workshop'}).ok).toBe(false);
  expect(losses(s)).toHaveLength(0);
  expect(s.dispatchPlayerAction(actor,{type:'normal_move',locationId:'miyama_town'}).ok).toBe(true);
  expect(current(s).mana).toBe(8);expect(losses(s)).toHaveLength(1);
  // The offline core effect leg from non-workshop has no extra loss.
  const elsewhere=stepGameLoop(s.state,{action:{type:'move',playerId:actor,to:'shinto',movementKind:'effect'}});
  expect(elsewhere.nextState.players.find(p=>p.id===actor)?.locationId).toBe('shinto');
  expect(elsewhere.nextState.abilityRuntime!.events.filter(e=>e.abilityId===departure)).toHaveLength(1);
  // Bounded next-round advance setup. Explicitly NOT a test of unresolved board-removal semantics.
  s=restore(s);
  Object.assign(s.state.round,{activePhase:'advance',startingSeat:1,prioritySeat:1,roundNumber:s.state.round.roundNumber+1});
  for(const p of s.state.players)delete p.locationId;
  const deploy=s.legalDeploymentActions(actor).find(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop')!;
  expect(deploy).toBeDefined();expect(s.dispatchPlayerAction(actor,deploy).ok).toBe(true);
  expect(losses(s)).toHaveLength(1);
  Object.assign(s.state.round,{activePhase:'action',startingSeat:1,prioritySeat:1});
  for(const p of s.state.players){if(p.id===actor)p.mana=12;else p.locationId='recon';}
  initializeActionTurns(s.state);
  expect(s.dispatchPlayerAction(actor,{type:'normal_move',locationId:'miyama_town'}).ok).toBe(true);
  expect(current(s).mana).toBe(8);expect(losses(s)).toHaveLength(2);
});

// Conversion contract uses real compiled basic definitions, not synthetic claims.
it.each([['basic.strength.4','basic.luck'],['basic.agility.3','basic.surveil'],['basic.magecraft.2','basic.preparation']] as const)('maps %s to %s without changing its printed definition',(originalId,targetId)=>{
  const s=room('servant.nero');const pack=s.state.abilityRuntime!.pack;
  const original=pack.cards[originalId]!;const target=pack.cards[targetId]!;
  expect(basicAttackConversionTarget(original)).toBe(targetId);
  expect(basicAttackConversionDefinition(original,target,false)).toEqual(target);
  const ascended=basicAttackConversionDefinition(original,target,true)!;
  expect(ascended.cardFace.attributes).toEqual(expect.arrayContaining([...original.cardFace.attributes as string[],...target.cardFace.attributes as string[]]));
  expect(ascended.cardFace.cost).toBe(target.cardFace.cost);
  expect(ascended.abilities).toEqual(target.abilities);
  expect(pack.cards[originalId]).toBe(original);
});
it('does not convert a printed 5, nonbasic or already special card',()=>{
  const s=room('servant.nero');const pack=s.state.abilityRuntime!.pack;
  for(const id of ['basic.strength.5','basic.strength.1','basic.luck','basic.surveil','basic.preparation','card.carda5'])
    expect(basicAttackConversionTarget(pack.cards[id])).toBeUndefined();
  expect(basicAttackConversionDefinition(pack.cards['basic.strength.4']!,pack.cards['basic.surveil']!,true)).toBeUndefined();
});
import { basicAttackConversionTarget,basicAttackConversionDefinition } from '../../src/ability/basic-attack-conversion';

it('activates the native conversion once and offers normal / converted same physical card independently',()=>{
 const s=room('servant.artoriac');prepareAction(s);
 const st=s.state,rt=st.abilityRuntime!;
 const source=st.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='master.jinako.skill.s2')!;
 const attack=st.cards.find(c=>c.ownerPlayerId===actor&&basicAttackConversionTarget(rt.pack.cards[c.definitionId])==='basic.luck')!;
 if(attack.zone!=='hand') {
   st.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!.zone='deck';attack.zone='hand';attack.visibility={scope:'owner_only',ownerPlayerId:actor};
 }
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 const activation=s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'jinako.basic-conversion'});
 expect(activation.ok).toBe(true);
 expect(jinakoConversionGrant(s.state,actor),JSON.stringify({used:s.state.abilityRuntime!.usedAbilities,ongoing:s.state.abilityRuntime!.ongoingEffects.filter(o=>o.abilityId==='jinako.basic-conversion'),source,def:rt.pack.cards[source.definitionId]})).toBe(source.instanceId);
 expect(jinakoConversionForPlay(s.state,actor,{type:'play_card',cardInstanceId:attack.instanceId,basicAttackConversion:'basic.luck'})).toBeDefined();
 const actions=activation.view.legalActions.filter(a=>a.type==='stage_attack_card'&&a.cardInstanceId===attack.instanceId&&!a.faceDown);
 expect(actions).toEqual(expect.arrayContaining([
   expect.objectContaining({cardInstanceId:attack.instanceId}),
   expect.objectContaining({cardInstanceId:attack.instanceId,basicAttackConversion:'basic.luck'})
 ]));
 const selected=actions.find(a=>a.type==='stage_attack_card'&&a.basicAttackConversion==='basic.luck')!;
 const before=s.state.players.find(p=>p.id===actor)!.mana;
 const actualDefinition=attack.definitionId;
 expect(activation.view.basicAttackConversionQuotes).toEqual(expect.arrayContaining([expect.objectContaining({cardInstanceId:attack.instanceId,target:'basic.luck',mana:rt.pack.cards['basic.luck']!.cardFace.cost})]));
 for(const viewer of ['p2','spectator:jinako'])expect(s.projectToClientState(viewer).view.basicAttackConversionQuotes).toBeUndefined();
 expect(s.dispatchPlayerAction(actor,selected).ok).toBe(true);
 const staged=restore(s);
 const other=staged.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==attack.instanceId)!;
 expect(staged.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);
 expect(staged.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 const played=staged.state.cards.find(c=>c.instanceId===attack.instanceId)!;
 expect(played.definitionId).toBe(actualDefinition);
 expect(played.zone).toBe('attack_area');
 expect(staged.state.players.find(p=>p.id===actor)!.mana).toBe(before-Number(rt.pack.cards['basic.luck']!.cardFace.cost));
 expect(effectiveCardDefinition(staged.state,played.instanceId)?.id).toBe('basic.luck');
 expect(power(staged,played.instanceId).value).toBe(Number(rt.pack.cards['basic.luck']!.cardFace.basePower)+8);
 expect(effectiveCardDefinition(restore(staged).state,played.instanceId)?.id).toBe('basic.luck');
});
import {jinakoConversionGrant,jinakoConversionForPlay,validJinakoConversionsForRestore} from '../../src/ability/jinako-basic-conversion';

import {effectiveCardDefinition} from '../../src/ability/temporary-attacks';

import {activeJinakoAscension,hasJinakoSkippedDeployment} from '../../src/ability/jinako-basic-conversion';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
function grantJinakoAscension(s:Session) {
 const rt=s.state.abilityRuntime!,provider=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='skill'&&rt.pack.cards[c.definitionId]?.abilities.some(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension')))!;
 const ability=rt.pack.cards[provider.definitionId]!.abilities.find(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension'))!;
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:provider.instanceId,abilityId:ability.id}).ok).toBe(true);
 expect(activeJinakoAscension(s.state,actor)).toBe(true);
}
it('native ascension may skip the uncompleted next deployment and regain exactly the spent conversion',()=>{
 let s=room('servant.shakespeare');prepareAction(s);grantJinakoAscension(s);
 const id='p1-master.jinako.skill.s2';
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:id,abilityId:'jinako.basic-conversion'}).ok).toBe(true);
 expect(s.state.abilityRuntime!.abilityUsage[id+':jinako.basic-conversion']).toBe(1);
 const st=s.state;
 Object.assign(st.round,{roundNumber:st.round.roundNumber+1,activePhase:'advance',startingSeat:1,prioritySeat:1});
 for(const p of st.players)delete p.locationId;
 const skip={type:'activate_ability' as const,cardInstanceId:'master-ascension:p1:master.jinako.skill.ascension',abilityId:'jinako.ascension.skip-deployment'};
 expect(s.legalDeploymentActions(actor).length).toBeGreaterThan(0);
 expect(s.getPlayerView(actor).legalActions).toContainEqual(skip);
 expect(s.dispatchPlayerAction(actor,skip).ok).toBe(true);
 expect(hasJinakoSkippedDeployment(s.state,actor)).toBe(true);
 expect(s.state.abilityRuntime!.abilityUsage[id+':jinako.basic-conversion']).toBeUndefined();
 expect(s.state.cards.filter(c=>c.instanceId===id)).toHaveLength(1);
 expect(s.state.players.find(p=>p.id===actor)!.locationId).toBeUndefined();
 expect(s.legalDeploymentActions(actor)).toEqual([]);
 expect(s.getPlayerView(actor).legalActions).not.toContainEqual(skip);
 s=restore(s);
 expect(hasJinakoSkippedDeployment(s.state,actor)).toBe(true);
 expect(s.legalDeploymentActions(actor)).toEqual([]);
 expect(s.passPriority(actor).ok).toBe(true);
});
it('native ascension preserves printed color of active ordinary attacks after a color replacement, not an inactive card',()=>{
 const s=room('servant.shakespeare');prepareAction(s);grantJinakoAscension(s);
 const rt=s.state.abilityRuntime!,attack=s.state.cards.find(c=>c.ownerPlayerId===actor&&basicAttackConversionTarget(rt.pack.cards[c.definitionId])!==undefined)!;
 const original=(rt.pack.cards[attack.definitionId]!.cardFace.attributes as string[])[0]!;
 const replacement=original==='\u9b54\u672f'?'\u529b\u91cf':'\u9b54\u672f';
 playNative(s,attack.instanceId);
 s.state.abilityRuntime!.cardState[attack.instanceId]!.colorTokenAttribute=replacement;
 s.state.abilityRuntime!.cardState[attack.instanceId]!.colorTokenExpiresAtRound=s.state.round.roundNumber;
 expect(getEffectiveCardAttributes(s.state,attack.instanceId)).toEqual(expect.arrayContaining([original,replacement]));
 s.state.abilityRuntime!.cardState[attack.instanceId]!.active=false;
 expect(getEffectiveCardAttributes(s.state,attack.instanceId)).not.toEqual(expect.arrayContaining([original,replacement]));
});

import {INTIMIDATION} from '../../src/ability/event-movement-effects';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
it.each([['basic.surveil','basic.surveil.battle-dash'],['basic.preparation','basic.preparation.ranged-operation']] as const)('commits %s and its actual action phase capability without new physical identity',(target,abilityId)=>{
 let s=room('servant.artoriac');prepareAction(s);
 const st=s.state, rt=st.abilityRuntime!, attack=st.cards.find(c=>c.ownerPlayerId===actor&&basicAttackConversionTarget(rt.pack.cards[c.definitionId])===target)!;
 if(attack.zone!=='hand') {st.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!.zone='deck';attack.zone='hand';attack.visibility={scope:'owner_only',ownerPlayerId:actor};}
 const id=attack.instanceId, printed=attack.definitionId;
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:'p1-master.jinako.skill.s2',abilityId:'jinako.basic-conversion'}).ok).toBe(true);
 const before=s.state.players.find(p=>p.id===actor)!.mana;
 const command={type:'stage_attack_card' as const,cardInstanceId:id,basicAttackConversion:target};
 expect(s.dispatchPlayerAction(actor,command).ok).toBe(true);
 const other=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==id)!;
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(s.state.players.find(p=>p.id===actor)!.mana).toBe(before-Number(rt.pack.cards[target]!.cardFace.cost));
 expect(s.state.cards.find(c=>c.instanceId===id)!.definitionId).toBe(printed);
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:id,abilityId}).ok).toBe(true);
 const d=s.state.abilityRuntime!.pendingDecision;
 if(d) expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}).ok).toBe(true);
 s=restore(s);
 expect(effectiveCardDefinition(s.state,id)?.id).toBe(target);
});
it('current event special attack ban rejects converted play but preserves normal alternative without spending',()=>{
 const s=room('servant.artoriac');prepareAction(s);
 const st=s.state, rt=st.abilityRuntime!, attack=st.cards.find(c=>c.ownerPlayerId===actor&&basicAttackConversionTarget(rt.pack.cards[c.definitionId])==='basic.luck')!;
 if(attack.zone!=='hand') {st.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!.zone='deck';attack.zone='hand';attack.visibility={scope:'owner_only',ownerPlayerId:actor};}
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:'p1-master.jinako.skill.s2',abilityId:'jinako.basic-conversion'}).ok).toBe(true);
 s.state.eventPlacements=[{eventCardId:INTIMIDATION,ruleInstanceId:'event:jinako-test',locationId:'miyama_town',visibility:{scope:'public'}}];
 refreshDerivedCardPlayForbids(s.state);
 expect(s.getPlayerView(actor).legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===attack.instanceId&&!a.faceDown&&!a.basicAttackConversion)).toBe(true);
 expect(s.getPlayerView(actor).legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===attack.instanceId&&a.basicAttackConversion==='basic.luck')).toBe(false);
 const before=s.state.players.find(p=>p.id===actor)!.mana;
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attack.instanceId,basicAttackConversion:'basic.luck'}).ok).toBe(false);
 expect(s.state.players.find(p=>p.id===actor)!.mana).toBe(before);
});

import type {PlayCardAction} from '../../src/ability/types';

// Higher-risk native starter configurations in addition to the existing five Y-count cases.
it.each(['servant.hokusai','servant.atalanta','servant.morgan','servant.sasaki','servant.melusine'] as const)('completes a real native opening and signs the initial special count for %s',servant=>{
 const s=room(servant),r=s.state.abilityRuntime!;
 const expected=s.state.cards.filter(c=>c.ownerPlayerId===actor&&(c.zone==='hand'||c.zone==='deck')&&special(c)).length;
 expect(openingNativePrintedBasicSpecialCount(s.state,actor)).toBe(expected);
 expect(openingNativePrintedBasicSpecialCount(restore(s).state,actor)).toBe(expected);
});
it('formal same-print command spell is available and pays through the established command-spell gate',()=>{
 const s=room('servant.artoriac');prepareAction(s);
 const source=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='master.jinako.command-spell')!;
 expect(source).toBeDefined();
 const before=s.state.players.find(p=>p.id===actor)!;
 const mana=before.mana,seals=before.commandSpells;
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'command-spell.gain-mana'}).ok).toBe(true);
 const after=s.state.players.find(p=>p.id===actor)!;
 expect(after.commandSpells).toBe(Number(seals)-1);
 expect(after.mana).toBeGreaterThanOrEqual(mana);
});

it('conversion staged choice cancels without mutation; signed altered target is rejected',()=>{
 const s=room('servant.artoriac');prepareAction(s);
 const st=s.state,rt=st.abilityRuntime!,attack=st.cards.find(c=>c.ownerPlayerId===actor&&basicAttackConversionTarget(rt.pack.cards[c.definitionId])==='basic.luck')!;
 if(attack.zone!=='hand'){st.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!.zone='deck';attack.zone='hand';attack.visibility={scope:'owner_only',ownerPlayerId:actor};}
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:'p1-master.jinako.skill.s2',abilityId:'jinako.basic-conversion'}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attack.instanceId,basicAttackConversion:'basic.luck'}).ok).toBe(true);
 const canceled=restore(s);expect(canceled.dispatchPlayerAction(actor,{type:'cancel_staged_attack'}).ok).toBe(true);
 expect(effectiveCardDefinition(canceled.state,attack.instanceId)?.id).toBe(attack.definitionId);
 const staged=(s.state.modeState!.stagedAttacks as Record<string,PlayCardAction[]>)[actor]!;
 staged[0]!.basicAttackConversion='basic.surveil';expect(()=>restore(s)).toThrow(/Invalid MatchSession state container/);
},15000); // Two complete signature round-trips with cancellation and corruption are intentional.

it('Atalanta copies the actual converted attack face via the current play fact, not the original numeric face',()=>{
 let s=room('servant.atalanta');prepareAction(s);
 s.state.modeState!.terrainAssignments={miyama_town:['p1']};
 const st=s.state,rt=st.abilityRuntime!,attack=st.cards.find(c=>c.ownerPlayerId===actor&&basicAttackConversionTarget(rt.pack.cards[c.definitionId])==='basic.luck')!;
 const arrow=st.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.atalanta.skill.sc-atalanta-2')!;
 if(attack.zone!=='hand'){st.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!.zone='deck';attack.zone='hand';attack.visibility={scope:'owner_only',ownerPlayerId:actor};}
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:'p1-master.jinako.skill.s2',abilityId:'jinako.basic-conversion'}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:arrow.instanceId}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attack.instanceId,basicAttackConversion:'basic.luck'}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(s.state.abilityRuntime!.attackPlayFacts?.find(f=>f.instanceId===attack.instanceId)).toMatchObject({definitionId:attack.definitionId,effectiveDefinitionId:'basic.luck'});
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:arrow.instanceId,abilityId:'sc-atalanta-2.copy'}).ok).toBe(true);
 const d=s.state.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toContain(attack.instanceId);
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[attack.instanceId]}).ok).toBe(true);
 const copy=s.state.cards.find(c=>c.generatedBy===arrow.instanceId&&c.definitionId==='basic.luck')!;
 expect(copy).toBeDefined();expect(copy.instanceId).not.toBe(attack.instanceId);
 expect(effectiveCardDefinition(s.state,copy.instanceId)?.abilities.some(a=>a.id==='basic.luck.immune-to-defeat')).toBe(true);
 s=restore(s);expect(effectiveCardDefinition(s.state,copy.instanceId)?.id).toBe('basic.luck');
});

import {HeuristicPolicy,createAiPublicMemory,type AiOwnCardFact} from '../../src/ai';
import type {AbilityPlayerView} from '../../src/ability/types';
it('the native stock AI can activate the conversion before regular play and finish a legal converted batch',()=>{
 const s=room('servant.artoriac');prepareAction(s);s.state.players.find(p=>p.id==='p2')!.locationId='miyama_town';
 // Actual native printed 4 from this servant, only bounded hand draw permutation.
 const target=s.state.cards.find(c=>c.ownerPlayerId===actor&&basicAttackConversionTarget(s.state.abilityRuntime!.pack.cards[c.definitionId])==='basic.luck')!;
 if(target.zone!=='hand'){s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!.zone='deck';target.zone='hand';target.visibility={scope:'owner_only',ownerPlayerId:actor};}
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 const ai=new HeuristicPolicy();
 const decide=()=>{const m=s.projectToClientState(actor);return ai.decide({playerId:actor,seat:1,seed:99,view:m.view,matchView:m,
   ownCardFacts:(s as unknown as {projectAiOwnCardFacts(v:AbilityPlayerView,p:string):Record<string,AiOwnCardFact>}).projectAiOwnCardFacts(m.view,actor),
   config:{difficulty:'standard'},memory:createAiPublicMemory(m)}).command;};
 const first=decide();expect(first).toMatchObject({type:'activate_ability',abilityId:'jinako.basic-conversion'});
 if(first.type==='pass_turn')throw Error('Conversion is a legal pre-play action');
 expect(s.dispatchPlayerAction(actor,first).ok).toBe(true);
 let committed=false;
 for(let i=0;i<5&&!committed;i++){
  const cmd=decide();if(cmd.type==='pass_turn')break;
  expect(s.dispatchPlayerAction(actor,cmd).ok).toBe(true);
  committed=cmd.type==='confirm_staged_attack'||cmd.type==='play_card'||cmd.type==='complete_empty_regular_play';
 }
 expect(committed).toBe(true);
 expect(s.state.abilityRuntime!.attackPlayFacts?.some(f=>f.playerId===actor&&f.effectiveDefinitionId!==undefined)).toBe(true);
});

function putJinakoTargetInHand(s:Session,targetId:'basic.preparation'|'basic.surveil'|'basic.luck',color?:string) {
 const rt=s.state.abilityRuntime!,c=s.state.cards.find(c=>c.ownerPlayerId===actor&&basicAttackConversionTarget(rt.pack.cards[c.definitionId])===targetId&&(!color||(rt.pack.cards[c.definitionId]!.cardFace.attributes as string[]).includes(color)))!;
 expect(c,JSON.stringify(s.state.cards.filter(x=>x.ownerPlayerId===actor).map(x=>[x.definitionId,rt.pack.cards[x.definitionId]?.cardFace.attributes,basicAttackConversionTarget(rt.pack.cards[x.definitionId])]))).toBeDefined();
 if(c.zone!=='hand'){s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!.zone='deck';c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:actor};}
 return c;
}
function activateJinakoConversion(s:Session){expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:'p1-master.jinako.skill.s2',abilityId:'jinako.basic-conversion'}).ok).toBe(true);}
function okitaExtraSetup(discount=false){
 const s=room('servant.okita',discount?'master.tokiomi':undefined);prepareAction(s);
 const attack=putJinakoTargetInHand(s,'basic.preparation');
 if(discount){
  s.state.players.find(p=>p.id==='p2')!.locationId='miyama_town';
  s.state.round.startingSeat=2; // actor p1 is the final active seat, the genuine public tool eligibility
  const gem=s.getPlayerView(actor).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId==='tokiomi.tool.gem.use')!;
  expect(gem).toBeDefined();expect(s.dispatchPlayerAction(actor,gem).ok).toBe(true);
 }
 const flag=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.okita.skill.sc-okita-1')!;
 const other=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==attack.instanceId)!;
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);activateJinakoConversion(s);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:flag.instanceId}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 return {s,attack,flag};
}
it.each([false,true])('actual selected additional hand attack converts once, after normal/shared discount (gem=%s), restores before commit without repeat draw or payment',(discount)=>{
 let {s,attack,flag}=okitaExtraSetup(discount);
 const action={type:'activate_ability' as const,cardInstanceId:flag.instanceId,abilityId:'sc-okita-1.sincerity-flag'};
 expect(s.dispatchPlayerAction(actor,action).ok).toBe(true);
 const d=s.state.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(attack.instanceId);
 const beforeMana=s.state.players.find(p=>p.id===actor)!.mana, beforeHand=s.state.cards.filter(c=>c.ownerPlayerId===actor&&c.zone==='hand').length;
 const beforeFacts=s.state.abilityRuntime!.attackPlayFacts!.length;
 const choice=s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[attack.instanceId]});expect(choice.ok,JSON.stringify(choice.rejection)).toBe(true);
 expect(s.state.abilityRuntime!.pendingDecision?.target.id).toBe('effect-play-basic-conversion');
 expect(s.state.abilityRuntime!.pendingDecision!.candidates).toEqual(expect.arrayContaining(['original','basic.preparation']));
 expect(choice.events).toEqual([]);expect(s.state.players.find(p=>p.id===actor)!.mana).toBe(beforeMana);
 expect(s.state.cards.filter(c=>c.ownerPlayerId===actor&&c.zone==='hand')).toHaveLength(beforeHand);
 expect(s.state.abilityRuntime!.attackPlayFacts).toHaveLength(beforeFacts);
 s=restore(s);
 const mode=s.state.abilityRuntime!.pendingDecision!;
 const out=s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:mode.id,selectedIds:['basic.preparation']});expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
 expect(s.state.players.find(p=>p.id===actor)!.mana).toBe(beforeMana-(discount?0:1));
 expect(effectiveCardDefinition(s.state,attack.instanceId)?.id).toBe('basic.preparation');
 expect(s.state.abilityRuntime!.attackPlayFacts).toHaveLength(beforeFacts+1);
 expect(s.state.cards.filter(c=>c.ownerPlayerId===actor&&c.zone==='hand')).toHaveLength(beforeHand);
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:mode.id,selectedIds:['basic.preparation']}).ok).toBe(false);
},15000);

import {setReactionCounterValue,reactionCounterValue} from '../../src/ability/reaction-counter-capability';
it('Xiangyu native selected free hand play remains zero after conversion and consumes reaction exactly once',()=>{
 let s=room('servant.xiangyu');prepareAction(s);const attack=putJinakoTargetInHand(s,'basic.preparation');activateJinakoConversion(s);
 s.state.round.activePhase='battle';setReactionCounterValue(s.state,actor,'xiangyu.reaction',7);
 const source=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.xiangyu.skill.sc-xiangyu-2')!;
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-xiangyu-2.play-hand-free'}).ok).toBe(true);
 const d=s.state.abilityRuntime!.pendingDecision!,mana=s.state.players.find(p=>p.id===actor)!.mana;expect(d.candidates).toContain(attack.instanceId);
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[attack.instanceId]}).ok).toBe(true);
 expect(s.state.abilityRuntime!.pendingDecision?.target.id).toBe('effect-play-basic-conversion');
 expect(reactionCounterValue(s.state,actor,'xiangyu.reaction')).toBe(7);expect(s.state.players.find(p=>p.id===actor)!.mana).toBe(mana);
 s=restore(s);
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:s.state.abilityRuntime!.pendingDecision!.id,selectedIds:['basic.preparation']}).ok).toBe(true);
 expect(s.state.players.find(p=>p.id===actor)!.mana).toBe(mana);expect(reactionCounterValue(s.state,actor,'xiangyu.reaction')).toBe(0);
 expect(effectiveCardDefinition(s.state,attack.instanceId)?.id).toBe('basic.preparation');
},15000);

import {isFaceUpActualAttackPlayFact,isFaceDownPlayIntent} from '../../src/ability/attack-entry-facts';
it('separates explicit play intent from historical face-up facts without asking current card visibility',()=>{
 expect(isFaceDownPlayIntent({})).toBe(false);expect(isFaceDownPlayIntent({faceDown:false})).toBe(false);expect(isFaceDownPlayIntent({faceDown:true})).toBe(true);
 expect(isFaceUpActualAttackPlayFact({faceDown:false})).toBe(true);expect(isFaceUpActualAttackPlayFact({faceDown:true})).toBe(false);
 const unrelatedCurrentCard={faceDown:false};const historical={faceDown:true};
 expect(isFaceUpActualAttackPlayFact(historical)).toBe(false);expect(isFaceDownPlayIntent(unrelatedCurrentCard)).toBe(false);
});

it('conversion-only additional candidate remains selectable through the shared event color ban while original mode is not offered',()=>{
 const {s,attack,flag}=okitaExtraSetup();
 const original=(s.state.abilityRuntime!.pack.cards[attack.definitionId]!.cardFace.attributes as string[])[0]!;
 s.state.eventPlacements=[{eventCardId:INTIMIDATION,ruleInstanceId:'event:jinako-original-ban',locationId:'miyama_town',visibility:{scope:'public'},colorTokenAttribute:original}];refreshDerivedCardPlayForbids(s.state);
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:flag.instanceId,abilityId:'sc-okita-1.sincerity-flag'}).ok).toBe(true);
 const d=s.state.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(attack.instanceId);
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[attack.instanceId]}).ok).toBe(true);
 const mode=s.state.abilityRuntime!.pendingDecision!;expect(mode.target.id).toBe('effect-play-basic-conversion');
 expect(mode.candidates).toContain('basic.preparation');expect(mode.candidates).not.toContain('original');
 const before=s.state.players.find(p=>p.id===actor)!.mana;
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:mode.id,selectedIds:['original']}).ok).toBe(false);
 expect(s.state.players.find(p=>p.id===actor)!.mana).toBe(before);
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:mode.id,selectedIds:['basic.preparation']}).ok).toBe(true);
});
it('conversion mode canceled restores the prior target without costs, then the original mode commits normally',()=>{
 let {s,attack,flag}=okitaExtraSetup();
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:flag.instanceId,abilityId:'sc-okita-1.sincerity-flag'}).ok).toBe(true);
 const previous=s.state.abilityRuntime!.pendingDecision!;
 const before=s.state.players.find(p=>p.id===actor)!.mana,facts=s.state.abilityRuntime!.attackPlayFacts!.length;
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:previous.id,selectedIds:[attack.instanceId]}).ok).toBe(true);
 s=restore(s);
 const mode=s.state.abilityRuntime!.pendingDecision!;expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:mode.id,selectedIds:['cancel-effect-play']}).ok).toBe(true);
 expect(s.state.abilityRuntime!.pendingDecision?.id).toBe(previous.id);expect(s.state.players.find(p=>p.id===actor)!.mana).toBe(before);
 expect(s.state.abilityRuntime!.attackPlayFacts).toHaveLength(facts);
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:previous.id,selectedIds:[attack.instanceId]}).ok).toBe(true);
 const newMode=s.state.abilityRuntime!.pendingDecision!;expect(newMode.candidates).toContain('original');
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:newMode.id,selectedIds:['original']}).ok).toBe(true);
 expect(effectiveCardDefinition(s.state,attack.instanceId)?.id).toBe(attack.definitionId);
 expect(s.state.abilityRuntime!.attackPlayFacts).toHaveLength(facts+1);
},15000);
it('a special attack event prohibition yields no conversion prompt and preserves the ordinary extra play',()=>{
 const {s,attack,flag}=okitaExtraSetup();
 s.state.eventPlacements=[{eventCardId:INTIMIDATION,ruleInstanceId:'event:jinako-special-ban',locationId:'miyama_town',visibility:{scope:'public'}}];refreshDerivedCardPlayForbids(s.state);
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:flag.instanceId,abilityId:'sc-okita-1.sincerity-flag'}).ok).toBe(true);
 const d=s.state.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(attack.instanceId);
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[attack.instanceId]}).ok).toBe(true);
 expect(s.state.abilityRuntime!.pendingDecision?.target.id).not.toBe('effect-play-basic-conversion');
 expect(effectiveCardDefinition(s.state,attack.instanceId)?.id).toBe(attack.definitionId);
});
it('stock AI legally chooses the additional conversion mode once, without cancel cycling',()=>{
 const {s,attack,flag}=okitaExtraSetup();
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:flag.instanceId,abilityId:'sc-okita-1.sincerity-flag'}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:s.state.abilityRuntime!.pendingDecision!.id,selectedIds:[attack.instanceId]}).ok).toBe(true);
 const m=s.projectToClientState(actor),cmd=new HeuristicPolicy().decide({playerId:actor,seat:1,seed:99,view:m.view,matchView:m,config:{difficulty:'standard'},memory:createAiPublicMemory(m)}).command;
 expect(cmd).toMatchObject({type:'choose_target',selectedIds:['basic.preparation']});if(cmd.type==='pass_turn')throw Error('AI cannot pass this mandatory decision');
 expect(s.dispatchPlayerAction(actor,cmd).ok).toBe(true);expect(effectiveCardDefinition(s.state,attack.instanceId)?.id).toBe('basic.preparation');
});

it('Ishtar genuinely leaves the board from the magic workshop: same departure hook, not round cleanup',()=>{
 const s=room('servant.ishtar'),st=s.state;
 Object.assign(st.round,{activePhase:'advance',startingSeat:1,prioritySeat:1});st.eventPlacements=[];st.currentSituationModifiers=[];delete st.currentSituationCardId;
 for(const p of st.players)delete p.locationId;
 const deploy=s.legalDeploymentActions(actor).find(a=>a.type==='deploy_player'&&a.locationId==='magic_workshop')!;
 expect(s.dispatchPlayerAction(actor,deploy).ok).toBe(true);
 Object.assign(s.state.round,{activePhase:'action',startingSeat:1,prioritySeat:1});
 for(const p of s.state.players){if(p.id!==actor)p.locationId='shinto';else p.mana=12;}
 initializeActionTurns(s.state);
 const np=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.ishtar.skill.sc-ishtar-2')!;
 const hand=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!;
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:np.instanceId}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:hand.instanceId,faceDown:true}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(s.state.players.find(p=>p.id===actor)!.locationId).toBeUndefined();
 expect(s.state.players.find(p=>p.id===actor)!.mana).toBe(0);
 expect(s.state.abilityRuntime!.events.filter(e=>e.abilityId==='jinako.workshop-departure')).toHaveLength(1);
});

it('real ascension conversion preserves the original printed color and restores the dual attribute receipt',()=>{
 let s=room('servant.shakespeare');prepareAction(s);grantJinakoAscension(s);
 const attack=putJinakoTargetInHand(s,'basic.preparation');
 const original=s.state.abilityRuntime!.pack.cards[attack.definitionId]!.cardFace.attributes![0]!;
 const other=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==attack.instanceId)!;
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);activateJinakoConversion(s);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attack.instanceId,basicAttackConversion:'basic.preparation'}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(getEffectiveCardAttributes(s.state,attack.instanceId)).toEqual(expect.arrayContaining([original,'\u7279\u6b8a']));
 expect(s.state.abilityRuntime!.attackPlayFacts!.find(x=>x.instanceId===attack.instanceId)).toMatchObject({definitionId:attack.definitionId,effectiveDefinitionId:'basic.preparation',conversionRetainsOriginalAttributes:true});
 s=restore(s);expect(getEffectiveCardAttributes(s.state,attack.instanceId)).toEqual(expect.arrayContaining([original,'\u7279\u6b8a']));
},15000);

it.each([true,false])('Skadi signed two-step Hurricane may choose a converted real hand attack only when explicitly face up (%s)',(faceUp)=>{
 let s=room('servant.skadi');prepareAction(s);current(s).mana=28;
 const rt=s.state.abilityRuntime!,target=putJinakoTargetInHand(s,'basic.preparation');
 const pool=s.state.cards.filter(c=>c.ownerPlayerId===actor&&c.instanceId!==target.instanceId&&rt.pack.cards[c.definitionId]?.cardType==='basic_attack');
 const swift=pool.find(c=>['\u654f\u6377','\u8fc5\u6377'].some(a=>(rt.pack.cards[c.definitionId]!.cardFace.attributes as string[]).includes(a)))!;
 const magic=pool.find(c=>c.instanceId!==swift.instanceId&&(rt.pack.cards[c.definitionId]!.cardFace.attributes as string[]).includes('\u9b54\u672f'))!;
 expect(swift).toBeDefined();expect(magic).toBeDefined();
 for(const c of s.state.cards.filter(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==target.instanceId))c.zone='deck';
 for(const c of [swift,magic]){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:actor};}
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);activateJinakoConversion(s);
 for(const c of [swift,magic])expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:c.instanceId}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:'p1-servant.skadi.skill.sc-skadi-1',abilityId:'sc-skadi-1.staged-rune-choice'}).ok).toBe(true);
 let d=s.state.abilityRuntime!.pendingDecision!;expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[swift.instanceId,magic.instanceId]}).ok).toBe(true);
 d=s.state.abilityRuntime!.pendingDecision!;if(d.target.id==='skadi_rune_branch'){const branch=d.candidates.find(x=>x.includes('\u98d3\u98ce'))!;expect(branch).toBeDefined();expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[branch]}).ok).toBe(true);}
 d=s.state.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(target.instanceId);
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[target.instanceId]}).ok).toBe(true);
 s=restore(s);d=s.state.abilityRuntime!.pendingDecision!;const before=current(s).mana;
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[faceUp?'\u660e\u7f6e':'\u6697\u7f6e']}).ok).toBe(true);
 if(faceUp){expect(s.state.abilityRuntime!.pendingDecision?.target.id).toBe('effect-play-basic-conversion');s=restore(s);d=s.state.abilityRuntime!.pendingDecision!;expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:['basic.preparation']}).ok).toBe(true);expect(current(s).mana).toBe(before-1);expect(effectiveCardDefinition(s.state,target.instanceId)?.id).toBe('basic.preparation');}
 else {expect(s.state.abilityRuntime!.pendingDecision?.target.id).not.toBe('effect-play-basic-conversion');expect(current(s).mana).toBe(before);expect(effectiveCardDefinition(s.state,target.instanceId)?.id).toBe(target.definitionId);}
 expect(s.state.abilityRuntime!.cardState[target.instanceId]?.faceDown).toBe(!faceUp);
},20000);

it.each([true,false])('Biten actual movement selected hand only converts on explicit face up (%s)',faceUp=>{
 let s=room('servant.kagetora');prepareAction(s);current(s).mana=12;
 const target=putJinakoTargetInHand(s,'basic.preparation');activateJinakoConversion(s);
 const move=s.getPlayerView(actor).legalActions.find(a=>a.type==='normal_move'&&a.locationId==='shinto')!;expect(move).toBeDefined();
 expect(s.dispatchPlayerAction(actor,move).ok).toBe(true);
 const response=s.getPlayerView(actor).legalActions.find(a=>a.type==='resolve_response'&&a.abilityId==='sc-kagetora-2.after-move')!;expect(response).toBeDefined();
 expect(s.dispatchPlayerAction(actor,response).ok).toBe(true);
 let d=s.state.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(target.instanceId);
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[target.instanceId]}).ok).toBe(true);
 s=restore(s);d=s.state.abilityRuntime!.pendingDecision!;const mana=current(s).mana;
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[faceUp?'\u660e\u7f6e':'\u6697\u7f6e']}).ok).toBe(true);
 if(faceUp){expect(s.state.abilityRuntime!.pendingDecision?.target.id).toBe('effect-play-basic-conversion');s=restore(s);d=s.state.abilityRuntime!.pendingDecision!;expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:['basic.preparation']}).ok).toBe(true);expect(current(s).mana).toBe(mana-1);expect(effectiveCardDefinition(s.state,target.instanceId)?.id).toBe('basic.preparation');}
 else {expect(s.state.abilityRuntime!.pendingDecision?.target.id).not.toBe('effect-play-basic-conversion');expect(current(s).mana).toBe(mana);expect(effectiveCardDefinition(s.state,target.instanceId)?.id).toBe(target.definitionId);}
 expect(s.state.abilityRuntime!.cardState[target.instanceId]?.faceDown).toBe(!faceUp);
},20000);

it('Mordred close-and-play executes the converted actual remote action instead of the original plain basic card',()=>{
 let s=room('servant.mordred');prepareAction(s);current(s).mana=18;
 const target=putJinakoTargetInHand(s,'basic.preparation');
 const helm=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.mordred.skill.sc-mordred-1')!;
 const other=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==target.instanceId)!;
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);activateJinakoConversion(s);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:helm.instanceId}).ok).toBe(true);expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 s.state.round.activePhase='battle';s.state.round.prioritySeat=1;
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:helm.instanceId,abilityId:helm.definitionId+'.close-and-play'}).ok).toBe(true);
 let d=s.state.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(target.instanceId);
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[target.instanceId]}).ok).toBe(true);
 expect(s.state.abilityRuntime!.pendingDecision?.target.id).toBe('effect-play-basic-conversion');s=restore(s);d=s.state.abilityRuntime!.pendingDecision!;
 const before=current(s).mana;const result=s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:['basic.preparation']});expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(current(s).mana).toBe(before-1);expect(effectiveCardDefinition(s.state,target.instanceId)?.id).toBe('basic.preparation');
 expect(s.state.abilityRuntime!.cardState[helm.instanceId]?.active).toBe(false);
 expect(s.state.abilityRuntime!.events.some(e=>e.type==='mordred_helm_paid_play_completed'&&e.cardInstanceId===target.instanceId)).toBe(true);
 expect(s.state.abilityRuntime!.usedAbilities[target.instanceId+':basic.preparation.ranged-operation']).toBeDefined();
},20000);

it.each([true,false])('Ishtar Crown recognizes actual converted Special as Luck, not original ordinary attack (%s)',(positive)=>{
 let s=room('servant.ishtar');prepareAction(s);current(s).mana=16;
 const target=putJinakoTargetInHand(s,positive?'basic.luck':'basic.preparation',positive?'\u8fc5\u6377':'\u9b54\u672f');
 const rt=s.state.abilityRuntime!,spent=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.instanceId!==target.instanceId&&c.definitionId==='basic.surveil')!;
 expect(spent).toBeDefined();if(spent.zone!=='hand'){s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==target.instanceId)!.zone='deck';spent.zone='hand';spent.visibility={scope:'owner_only',ownerPlayerId:actor};}
 const other=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==target.instanceId&&c.instanceId!==spent.instanceId)!;
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);activateJinakoConversion(s);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:spent.instanceId}).ok).toBe(true);expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 s.state.round.activePhase='battle';s.state.round.prioritySeat=1;
 expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:'p1-servant.ishtar.skill.sc-ishtar-1',abilityId:'sc-ishtar-1.exchange-luck'}).ok).toBe(true);
 let d=s.state.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(spent.instanceId);expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[spent.instanceId]}).ok).toBe(true);
 d=s.state.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(target.instanceId);
 expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[target.instanceId]}).ok).toBe(true);
 d=s.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('effect-play-basic-conversion');expect(d.candidates).not.toContain('original');s=restore(s);d=s.state.abilityRuntime!.pendingDecision!;expect(s.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[positive?'basic.luck':'basic.preparation']}).ok).toBe(true);
 expect(effectiveCardDefinition(s.state,target.instanceId)?.id).toBe(positive?'basic.luck':'basic.preparation');expect(s.state.abilityRuntime!.cardState[spent.instanceId]?.active).toBe(false);s=restore(s);
 expect(effectiveCardDefinition(s.state,target.instanceId)?.id).toBe(positive?'basic.luck':'basic.preparation');
},20000);


it('rejects a signed Jinako retained printed attribute grant forged from native master S1',()=>{
 let s=room('servant.shakespeare');prepareAction(s);grantJinakoAscension(s);
 const attack=putJinakoTargetInHand(s,'basic.preparation');
 const other=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==attack.instanceId)!;
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);activateJinakoConversion(s);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attack.instanceId,basicAttackConversion:'basic.preparation'}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 const grant=s.state.cards.find(c=>c.definitionId==='master.jinako.skill.ascension')!;
 grant.generatedBy='p1-master.jinako.skill.s1';
 const receipt=s.state.abilityRuntime!.events.find(e=>e.type==='card_created'&&e.cardInstanceId===grant.instanceId)!;
 expect(receipt).toBeDefined();receipt.sourceCardId=grant.generatedBy;
 expect({active:activeJinakoAscension(s.state,actor),restorable:(()=>{try{restore(s);return true;}catch{return false;}})()}).toEqual({active:false,restorable:false});
});


it('preserves an established conversion grant after the real Shakespeare source and ascension leave play',()=>{
 let s=room('servant.shakespeare');prepareAction(s);grantJinakoAscension(s);
 const attack=putJinakoTargetInHand(s,'basic.preparation');
 const printed=s.state.abilityRuntime!.pack.cards[attack.definitionId]!.cardFace.attributes![0]!;
 const other=s.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==attack.instanceId)!;
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);activateJinakoConversion(s);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attack.instanceId,basicAttackConversion:'basic.preparation'}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);
 expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 const asc=s.state.cards.find(c=>c.definitionId==='master.jinako.skill.ascension')!;
 const provider=s.state.cards.find(c=>c.instanceId===asc.generatedBy)!;
 // Bounded post-grant zone change: historical grant remains, new-use eligibility is lost.
 for(const c of [asc,provider]){c.zone='removed';s.state.abilityRuntime!.cardState[c.instanceId]!.active=false;}
 expect(activeJinakoAscension(s.state,actor)).toBe(false);
 s=restore(s);expect(activeJinakoAscension(s.state,actor)).toBe(false);
 expect(getEffectiveCardAttributes(s.state,attack.instanceId)).toEqual(expect.arrayContaining([printed,'\u7279\u6b8a']));
});


import {advanceAbilityPhase} from '../../src/ability/interpreter';
import {MORGAN_AVALON_ABILITY} from '../../src/ability/morgan-avalon-advance';
import {validateMorganIdealRemovalHistory} from '../../src/ability/morgan-ideal-removals';
it('Morgan Avalon actual converted distant operation remains a valid removed attack in the next signed round',()=>{
 let session=room('servant.morgan');const st=session.state;
 advanceAbilityPhase(st,'advance',2);st.round.prioritySeat=1;st.round.startingSeat=1;
 expect(session.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:'p1-servant.morgan.skill.sc-morgan-2',abilityId:MORGAN_AVALON_ABILITY}).ok).toBe(true);
 advanceAbilityPhase(st,'action',2);prepareAction(session);
 for(const p of st.players)p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'magic_workshop';
 const attack=st.cards.find(c=>c.instanceId==='p1-card.cardb1-1')!;
 expect(attack).toBeDefined();expect(basicAttackConversionTarget(st.abilityRuntime!.pack.cards[attack.definitionId])).toBe('basic.preparation');
 if(attack.zone!=='hand'){st.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!.zone='deck';attack.zone='hand';attack.visibility={scope:'owner_only',ownerPlayerId:actor};}
 const other=st.cards.find(c=>c.zone==='hand'&&c.ownerPlayerId===actor&&c.instanceId!==attack.instanceId)!;
 expect(session.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);activateJinakoConversion(session);
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attack.instanceId,basicAttackConversion:'basic.preparation'}).ok).toBe(true);
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);
 expect(session.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 advanceAbilityPhase(st,'battle',2);st.round.prioritySeat=7;
 expect(session.passPriority('p7').ok).toBe(true);
 expect(st.abilityRuntime!.events.some(e=>e.type==='morgan_ideal_np_removed'&&e.cardInstanceId===attack.instanceId)).toBe(true);
 expect(validateMorganIdealRemovalHistory(st)).toBe(true);
 advanceAbilityPhase(st,'advance',3);expect(st.abilityRuntime!.attackPlayFacts??[]).toHaveLength(0);
 expect(validateMorganIdealRemovalHistory(st)).toBe(true);
 session=restore(session);expect(validateMorganIdealRemovalHistory(session.state)).toBe(true);
},20000);

it('an actual R8 converted attack remains historical after the normal elimination cutoff and signed round-end checkpoint',()=>{
 let session=room('servant.artoriac');let st=session.state;
 advanceAbilityPhase(st,'advance',8);advanceAbilityPhase(st,'action',8);prepareAction(session);
 const attack=putJinakoTargetInHand(session,'basic.luck');
 const other=st.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==attack.instanceId)!;
 expect(session.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);activateJinakoConversion(session);
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attack.instanceId,basicAttackConversion:'basic.luck'}).ok).toBe(true);
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);
 expect(session.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 const fact=()=>session.state.abilityRuntime!.attackPlayFacts?.find(f=>f.instanceId===attack.instanceId&&f.playerId===actor&&f.effectiveDefinitionId==='basic.luck');
 expect(fact()).toMatchObject({round:8,playerId:actor});
 // Bounded VP cutoff fixture; status, cutoff, cleanup and all receipts use the real Session paths.
 for(const p of st.players)p.vp=p.id===actor?0:20+p.seat;
 advanceAbilityPhase(st,'battle',8);
 (session as unknown as {finishBattleRound():void}).finishBattleRound();
 expect(session.state.round).toMatchObject({roundNumber:8,activePhase:'round_end'});
 expect(session.state.players.find(p=>p.id===actor)?.status).toBe('eliminated');
 expect(fact()).toMatchObject({round:8,playerId:actor});
 expect(jinakoConversionGrant(session.state,actor)).toBeUndefined();
 expect(validJinakoConversionsForRestore(session.state)).toBe(true);
 const historicalUse=actor+'-master.jinako.skill.s2:jinako.basic-conversion';
 const stored=st.abilityRuntime!.usedAbilities[historicalUse];expect(stored).toBe(8);
 delete st.abilityRuntime!.usedAbilities[historicalUse];
 try{expect(validJinakoConversionsForRestore(session.state)).toBe(false);}finally{st.abilityRuntime!.usedAbilities[historicalUse]=stored!;}
 session=restore(session);st=session.state;
 expect(st.players.find(p=>p.id===actor)?.status).toBe('eliminated');
 expect(fact()).toMatchObject({round:8,playerId:actor});
},20000);

it('restores native Jinako and Ryougi in the same official opening, retaining a real Jinako conversion and rejecting mismatched native identity',()=>{
 const ryougi='master.shiki-ryougi';
 let session=room('servant.artoriac',ryougi);
 const canonical=(owner:string,definitionId:string)=>{
   const cards=session.state.cards.filter(c=>c.ownerPlayerId===owner&&c.definitionId===definitionId);
   expect(cards).toHaveLength(1);
   expect(cards[0]).toMatchObject({ownerPlayerId:owner,controllerPlayerId:owner,zone:'skill'});
   return cards[0]!;
 };
 const ryougiCut=canonical('p2',ryougi+'.skill.s2');
 const ryougiGrasp=canonical('p2',ryougi+'.skill.s3');
 const jinakoSource=canonical(actor,ID+'.skill.s2');
 expect(jinakoSource.instanceId).toBe(actor+'-'+ID+'.skill.s2');
 session=restore(session);
 expect(canonical('p2',ryougi+'.skill.s2').instanceId).toBe(ryougiCut.instanceId);
 expect(canonical('p2',ryougi+'.skill.s3').instanceId).toBe(ryougiGrasp.instanceId);
 expect(canonical(actor,ID+'.skill.s2').instanceId).toBe(jinakoSource.instanceId);
 prepareAction(session);
 const attack=putJinakoTargetInHand(session,'basic.luck');
 const other=session.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==attack.instanceId)!;
 expect(session.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);activateJinakoConversion(session);
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attack.instanceId,basicAttackConversion:'basic.luck'}).ok).toBe(true);
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);
 expect(session.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 session=restore(session);
 expect(effectiveCardDefinition(session.state,attack.instanceId)?.id).toBe('basic.luck');
 const source=canonical(actor,ID+'.skill.s2');
 const owner=source.ownerPlayerId,instanceId=source.instanceId;
 source.ownerPlayerId='p2';
 try{expect(()=>restore(session)).toThrow();}finally{source.ownerPlayerId=owner;}
 source.instanceId=instanceId+'-non-native';
 try{expect(()=>restore(session)).toThrow();}finally{source.instanceId=instanceId;}
 expect(effectiveCardDefinition(restore(session).state,attack.instanceId)?.id).toBe('basic.luck');
},20000);

it('keeps native Jinako conversion and Ciel additional play independent in one room, through both signed batches',()=>{
 let session=createMatchSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.jinako','master.ciel','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
  startingServantIds:['servant.artoriac','servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
 finishOpening(session);session=restore(session);prepareAction(session);
 session.state.players.find(p=>p.id==='p2')!.mana=8;
 refreshDerivedCardPlayForbids(session.state);
 const attack=putJinakoTargetInHand(session,'basic.luck'),attackId=attack.instanceId,original=attack.definitionId;
 const other=session.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==attackId)!;
 expect(other).toBeDefined();
 expect(session.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);activateJinakoConversion(session);
 const beforeForged=session.getState();
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attackId,basicAttackConversion:'basic.luck',cremationMode:'additional'}).ok).toBe(false);
 expect(session.getState()).toEqual(beforeForged);
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attackId,basicAttackConversion:'basic.luck'}).ok).toBe(true);
 const beforeDuplicate=session.getState();
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attackId}).ok).toBe(false);
 expect(session.getState()).toEqual(beforeDuplicate);
 session=restore(session);expect(session.getPlayerView(actor).stagedAttacks?.find(e=>e.playerId===actor)?.cards).toHaveLength(1);
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);
 expect(session.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(session.passPriority(actor).ok).toBe(true);
 expect(session.state.round.prioritySeat).toBe(2);
 const provider=session.state.cards.find(c=>c.instanceId==='p2-servant.shakespeare.skill.sc-shakespeare-2')!;
 expect(provider).toMatchObject({ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'skill'});
 const grant=session.state.abilityRuntime!.pack.cards[provider.definitionId]!.abilities.find(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension'))!;
 expect(grant).toBeDefined();
 expect(session.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:provider.instanceId,abilityId:grant.id}).ok).toBe(true);
 expect(session.dispatchPlayerAction('p2',{type:'skip_normal_move'}).ok).toBe(true);
 const cremation=session.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='master.ciel.skill.s2')!;
 expect(cremation).toMatchObject({controllerPlayerId:'p2',zone:'skill',generatedBy:'p2-master.ciel.skill.s1a'});
 const cremationId=cremation.instanceId;
 const cremationOffer=session.getPlayerView('p2').legalActions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===cremationId&&a.cremationMode==='additional')!;
 expect(cremationOffer).toBeDefined();
 const beforeCielForgery=session.getState();
 expect(session.dispatchPlayerAction('p2',{type:'stage_attack_card',cardInstanceId:cremationId,cremationMode:'additional',basicAttackConversion:'basic.luck'}).ok).toBe(false);
 expect(session.getState()).toEqual(beforeCielForgery);
 expect(session.dispatchPlayerAction('p2',cremationOffer).ok).toBe(true);
 session=restore(session);
 expect(session.getPlayerView('p2').stagedAttacks?.find(e=>e.playerId==='p2')?.cards[0]).toMatchObject({cardInstanceId:cremationId,slotKind:'additional',cremationMode:'additional'});
 expect(session.getPlayerView('p2').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===cremationId)).toBe(false);
 const regular=session.getPlayerView('p2').legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&!a.cremationMode&&session.state.cards.some(c=>c.zone==='hand'&&c.instanceId===a.cardInstanceId))!;
 expect(regular).toBeDefined();
 const regularCost=session.getPlayerView('p2').cards.find(c=>c.instanceId===(regular as {cardInstanceId:string}).cardInstanceId)!.currentManaCost!;
 expect(session.dispatchPlayerAction('p2',regular).ok).toBe(true);
 const dark=session.getPlayerView('p2').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&!a.cremationMode)!;
 expect(dark).toBeDefined();
 expect(session.dispatchPlayerAction('p2',dark).ok).toBe(true);
 expect(session.dispatchPlayerAction('p2',{type:'confirm_staged_attack'}).ok).toBe(true);
 session=restore(session);
 const runtime=session.state.abilityRuntime!, facts=runtime.attackPlayFacts??[];
 expect(facts.filter(f=>f.instanceId===attackId)).toEqual([expect.objectContaining({definitionId:original,playerId:actor,faceDown:false,effectiveDefinitionId:'basic.luck'})]);
 expect(facts.filter(f=>f.instanceId===cremationId)).toEqual([expect.objectContaining({definitionId:'master.ciel.skill.s2',playerId:'p2',faceDown:false})]);
 expect(facts.find(f=>f.instanceId===cremationId)?.effectiveDefinitionId).toBeUndefined();
 expect(session.state.cards.filter(c=>c.instanceId===attackId)).toHaveLength(1);
 expect(session.state.cards.filter(c=>c.definitionId==='master.ciel.skill.s2')).toHaveLength(1);
 expect(effectiveCardDefinition(session.state,attackId)?.id).toBe('basic.luck');
 expect(runtime.cardState[cremationId]?.paidManaOnPlay).toBe(3);
 expect(runtime.playCounters?.attacksDeclaredByPlayer['p2']).toBe(2);
 expect(session.state.players.find(p=>p.id==='p2')!.mana).toBe(5-regularCost);
 expect(validJinakoConversionsForRestore(session.state)).toBe(true);
 const fact=facts.find(f=>f.instanceId===attackId)!;
 fact.effectiveDefinitionId='basic.preparation';
 try{expect(()=>restore(session)).toThrow();}finally{fact.effectiveDefinitionId='basic.luck';}
 expect(validJinakoConversionsForRestore(restore(session).state)).toBe(true);
},30000);

import { eventPoolLossObligations, validEventPoolLossForRestore, EVENT_POOL_LOSS_PLAY_RECEIPT } from '../../src/ability/event-pool-loss-obligation';

it('native Jinako and Mozart use distinct physical facts and independent signed receipts in a single paid batch',()=>{
 let session=room('servant.mozart');prepareAction(session);
 const r=session.state.abilityRuntime!;
 const attack=putJinakoTargetInHand(session,'basic.preparation'), original=attack.definitionId;
 const requiem=session.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.mozart.skill.sc-mozart-2')!;
 expect(requiem).toMatchObject({controllerPlayerId:actor,zone:'skill'});
 expect(session.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 activateJinakoConversion(session);
 const mana=current(session).mana,conversionCost=Number(r.pack.cards['basic.preparation']!.cardFace.cost),requiemCost=Number(r.pack.cards[requiem.definitionId]!.cardFace.cost);
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:requiem.instanceId}).ok).toBe(true);
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attack.instanceId,basicAttackConversion:'basic.preparation'}).ok).toBe(true);
 session=restore(session);
 expect(session.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(current(session).mana).toBe(mana-conversionCost-requiemCost);
 function check(s:Session){
  const state=s.state,rt=state.abilityRuntime!,facts=rt.attackPlayFacts!;
  expect(facts.filter(f=>f.instanceId===attack.instanceId)).toEqual([expect.objectContaining({definitionId:original,playerId:actor,effectiveDefinitionId:'basic.preparation',faceDown:false})]);
  expect(facts.filter(f=>f.instanceId===requiem.instanceId)).toEqual([expect.objectContaining({definitionId:requiem.definitionId,playerId:actor,faceDown:false})]);
  const idx=facts.findIndex(f=>f.instanceId===requiem.instanceId), convertedIdx=facts.findIndex(f=>f.instanceId===attack.instanceId);
  expect(idx).toBeGreaterThanOrEqual(0);expect(convertedIdx).toBeGreaterThanOrEqual(0);expect(idx).not.toBe(convertedIdx);
  expect(facts[idx]!.effectiveDefinitionId).toBeUndefined();
  expect(eventPoolLossObligations(state)).toEqual([expect.objectContaining({sourceId:requiem.instanceId,definitionId:requiem.definitionId,actor,playIndex:idx})]);
  expect(rt.events.filter(e=>e.type===EVENT_POOL_LOSS_PLAY_RECEIPT)).toHaveLength(1);
  expect(rt.cardState[requiem.instanceId]?.paidManaOnPlay).toBe(requiemCost);
  expect(rt.cardState[attack.instanceId]?.paidManaOnPlay).toBe(conversionCost);
  expect(validEventPoolLossForRestore(state)).toBe(true);
  expect(validJinakoConversionsForRestore(state)).toBe(true);
 }
 check(session);session=restore(session);check(session);
 const rt=session.state.abilityRuntime!;
 const proofIndex=rt.events.findIndex(e=>e.type===EVENT_POOL_LOSS_PLAY_RECEIPT);
 const [proof]=rt.events.splice(proofIndex,1);
 try{
  expect(validJinakoConversionsForRestore(session.state)).toBe(true);
  expect(validEventPoolLossForRestore(session.state)).toBe(false);
  expect(()=>restore(session)).toThrow();
 }finally{rt.events.splice(proofIndex,0,proof!);}
 const fact=rt.attackPlayFacts!.find(f=>f.instanceId===attack.instanceId)!;
 fact.effectiveDefinitionId='basic.luck';
 try{
  expect(validJinakoConversionsForRestore(session.state)).toBe(false);
  expect(validEventPoolLossForRestore(session.state)).toBe(true);
  expect(()=>restore(session)).toThrow();
 }finally{fact.effectiveDefinitionId='basic.preparation';}
 check(restore(session));
},30000);

import { disarmedByRomulus, validRomulusLedger } from '../../src/ability/romulus-state';

it('native Romulus disarm gates Jinako after real workshop departure and releases without erasing the mana loss',()=>{
 let session=createMatchSession({...auth,seed:17,manualAiSteps:true,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.jinako','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.waver'],
  startingServantIds:['servant.artoriac','servant.romulus','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
 finishOpening(session);prepareAction(session);
 session.state.players.forEach(p=>{p.mana=12;p.locationId=p.id===actor?'magic_workshop':p.id==='p2'?'shinto':'recon';});
 session.state.round.prioritySeat=2;
 const s1='p2-servant.romulus.skill.sc-romulus-1';
 const supplement=session.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='hand')!;
 expect(session.dispatchPlayerAction('p2',{type:'skip_normal_move'}).ok).toBe(true);
 expect(session.dispatchPlayerAction('p2',{type:'stage_attack_card',cardInstanceId:s1}).ok).toBe(true);
 expect(session.dispatchPlayerAction('p2',{type:'stage_attack_card',cardInstanceId:supplement.instanceId,faceDown:true}).ok).toBe(true);
 expect(session.dispatchPlayerAction('p2',{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(session.state.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId:s1,playerId:'p2',faceDown:false}));
 session.state.round.prioritySeat=1;
 const attack=putJinakoTargetInHand(session,'basic.luck'),attackId=attack.instanceId;
 const move=session.getPlayerView(actor).legalActions.find(a=>a.type==='normal_move'&&a.locationId==='shinto');
 expect(move).toMatchObject({manaCost:3});
 expect(session.dispatchPlayerAction(actor,{type:'normal_move',locationId:'shinto'}).ok).toBe(true);
 expect(current(session).mana).toBe(6);
 expect(losses(session)).toHaveLength(1);
 expect(committedResourceEffect(losses(session)[0]!)).toEqual({player:actor,resource:'mana',amount:-3});
 expect(disarmedByRomulus(session.state,actor)).toBe(true);
 const rejected:Parameters<Session['dispatchPlayerAction']>[1][]=[
  {type:'activate_ability',cardInstanceId:'p1-master.jinako.skill.s2',abilityId:'jinako.basic-conversion'},
  {type:'stage_attack_card',cardInstanceId:attackId},
  {type:'stage_attack_card',cardInstanceId:attackId,basicAttackConversion:'basic.luck'}];
 for(const action of rejected){const before=session.getState();expect(session.dispatchPlayerAction(actor,action).ok).toBe(false);expect(session.getState()).toEqual(before);}
 expect(jinakoConversionGrant(session.state,actor)).toBeUndefined();
 session=restore(session);
 expect(disarmedByRomulus(session.state,actor)).toBe(true);expect(validRomulusLedger(session.state)).toBe(true);
 session.state.round.prioritySeat=2;
 const seal=session.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId.endsWith('.command-spell'))!;
 expect(session.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:seal.instanceId,abilityId:'command-spell.free-move'}).ok).toBe(true);
 const decision=session.state.abilityRuntime!.pendingDecision!;
 expect(decision.candidates).toContain('miyama_town');
 expect(session.dispatchPlayerAction('p2',{type:'choose_target',decisionId:decision.id,selectedIds:['miyama_town']}).ok).toBe(true);
 expect(disarmedByRomulus(session.state,actor)).toBe(false);expect(validRomulusLedger(session.state)).toBe(true);
 session.state.round.prioritySeat=1;
 activateJinakoConversion(session);
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:attackId,basicAttackConversion:'basic.luck'}).ok).toBe(true);
 const other=session.state.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&c.instanceId!==attackId)!;
 expect(session.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);
 expect(session.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
 session=restore(session);
 expect(validRomulusLedger(session.state)).toBe(true);expect(disarmedByRomulus(session.state,actor)).toBe(false);
 expect(validJinakoConversionsForRestore(session.state)).toBe(true);
 expect(losses(session)).toHaveLength(1);expect(committedResourceEffect(losses(session)[0]!)).toEqual({player:actor,resource:'mana',amount:-3});
 expect(effectiveCardDefinition(session.state,attackId)?.id).toBe('basic.luck');
},30000);

it.each([false,true])('all-dark fallback considers native Jinako conversion before revealing hand (grant=%s)',grant=>{
 const s=room('servant.artoriac');prepareAction(s);
 const state=s.state,r=state.abilityRuntime!;
 // Genuine opening deck members only; select three convertible attacks of the
 // same original color by a bounded hand/deck permutation, never redefinition.
 const native=state.cards.filter(c=>c.ownerPlayerId===actor&&['hand','deck'].includes(c.zone));
 const first=native.find(c=>basicAttackConversionTarget(r.pack.cards[c.definitionId])==='basic.luck')!;
 const color=(r.pack.cards[first.definitionId]!.cardFace.attributes as string[])[0]!;
 const hand=native.filter(c=>basicAttackConversionTarget(r.pack.cards[c.definitionId])!==undefined&&
  (r.pack.cards[c.definitionId]!.cardFace.attributes as string[]).includes(color)).slice(0,3);
 expect(hand).toHaveLength(3);
 for(const c of native){c.zone=hand.includes(c)?'hand':'deck';if(c.zone==='hand')c.visibility={scope:'owner_only',ownerPlayerId:actor};}
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
 if(grant)activateJinakoConversion(s);
 s.state.eventPlacements=[{eventCardId:INTIMIDATION,ruleInstanceId:'event:jinako-fallback-original-ban',locationId:'miyama_town',visibility:{scope:'public'},colorTokenAttribute:color}];
 refreshDerivedCardPlayForbids(s.state);
 expect(s.getPlayerView(actor).legalActions.some(a=>a.type==='stage_attack_card'&&hand.some(c=>c.instanceId===a.cardInstanceId)&&!a.faceDown&&a.basicAttackConversion===undefined)).toBe(false);
 expect(s.getPlayerView(actor).legalActions.some(a=>a.type==='stage_attack_card'&&hand.some(c=>c.instanceId===a.cardInstanceId)&&!a.faceDown&&a.basicAttackConversion!==undefined)).toBe(grant);
 let rejected=false,staged=0;
 const commands:Parameters<Session['dispatchPlayerAction']>[1][]=[
  {type:'stage_attack_card',cardInstanceId:hand[0]!.instanceId,faceDown:true},
  {type:'stage_attack_card',cardInstanceId:hand[1]!.instanceId,faceDown:true},
  {type:'confirm_staged_attack'}];
 for(const action of commands){
  const before=s.getState();const result=s.dispatchPlayerAction(actor,action);
  if(!result.ok){rejected=true;expect(s.getState()).toEqual(before);break;}
  if(action.type==='stage_attack_card')staged++;
 }
 expect(rejected).toBe(grant);
 const hasReveal=()=>s.state.abilityRuntime!.events.some(e=>e.type==='hand_revealed_for_regular_play'&&e.playerId===actor);
 const hasBroadcast=()=>s.projectToClientState('p2').recentVisualEvents?.some(e=>e.kind==='hand_all_dark_fallback'&&e.actorPlayerId===actor)??false;
 expect(hasReveal()).toBe(!grant);expect(hasBroadcast()).toBe(!grant);
 if(grant){
  if(staged)expect(s.dispatchPlayerAction(actor,{type:'cancel_staged_attack'}).ok).toBe(true);
  for(const c of hand.slice(0,2)){
   const target=basicAttackConversionTarget(r.pack.cards[c.definitionId])!;
   expect(s.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:c.instanceId,basicAttackConversion:target}).ok).toBe(true);
  }
  expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(true);
  expect(hasReveal()).toBe(false);expect(hasBroadcast()).toBe(false);
  for(const c of hand.slice(0,2))expect(s.state.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId:c.instanceId,effectiveDefinitionId:basicAttackConversionTarget(r.pack.cards[c.definitionId]),faceDown:false}));
  const restored=restore(s);expect(validJinakoConversionsForRestore(restored.state)).toBe(true);
  expect(restored.projectToClientState('p2').recentVisualEvents?.some(e=>e.kind==='hand_all_dark_fallback')??false).toBe(false);
 }
},20000);
