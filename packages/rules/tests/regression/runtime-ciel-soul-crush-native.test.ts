import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { validCielSituationBenefitSuppressions } from '../../src/ability/ciel-soul-crush-runtime';
import { situationBenefitsSuppressed,type SituationBenefitSuppression,SITUATION_BENEFITS_SUPPRESSED } from '../../src/ability/situation-benefit-suppression';
import { CIEL_SOUL_CRUSH,CIEL_GRANTED_SOUL_CRUSH,CIEL_SCRIPTURE } from '../../src/ability/ciel-soul-crush';
import { CIEL_ASCENSION } from '../../src/ability/ciel-ascension-capability';
import { commitVictoryPoints } from '../../src/core/victory-point-transaction';
import { grantMana } from '../../src/core/rule-overrides';
import { cardBattleEnvironment } from '../../src/core/combat-resolver';
import { finishOpening,humans,player,dispatch,activate,choose,playPair,type Session } from '../acceptance/seven-roster-test-helpers';
import type { GameState } from '../../src/schema/game';

const auth={persistenceSecret:'ciel-soul-crush-native',persistenceScope:'ciel-soul-crush-native'};
const field='miyama_town';
const facts=(s:GameState)=>(s as GameState&{modeState?:{nextRoundSituationBenefitSuppressions?:SituationBenefitSuppression[]}}).modeState?.nextRoundSituationBenefitSuppressions??[];
const receiptCount=(s:GameState)=>s.abilityRuntime!.events.filter(e=>e.type===SITUATION_BENEFITS_SUPPRESSED).length;
const ledger=(s:GameState)=>(s as GameState&{modeState:{nextRoundSituationBenefitSuppressions?:SituationBenefitSuppression[]}}).modeState;
function rejectSuppressionTamper(room:Session,alter:()=>()=>void) {
  const restore=alter();
  try{expect(()=>roundTrip(room)).toThrow();}finally{restore();}
}
const roundTrip=(room:Session)=>restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);
function start(other:'servant.drake'|'servant.bradamante'|'servant.nursery'='servant.drake') {
  const room=other==='servant.bradamante' ? createMatchSession({...auth,seed:73,eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.ciel','master.kayneth','master.shinji','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.shakespeare','servant.bradamante','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']})
    : other==='servant.nursery' ? createMatchSession({...auth,seed:73,eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.ciel','master.kayneth','master.shinji','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.shakespeare','servant.nursery','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']})
    : createMatchSession({...auth,seed:73,eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.ciel','master.kayneth','master.shinji','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  finishOpening(room);const s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  advanceAbilityPhase(s,'advance',2);
  for(const p of s.players){p.locationId=['p1','p2','p3'].includes(p.id)?field:'magic_workshop';p.mana=12;}
  advanceAbilityPhase(s,'action');s.round.startingSeat=1;s.round.prioritySeat=1;
  return room;
}
function unlock(room:Session) {
  const grant=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  dispatch(room,'p1',{type:'skip_normal_move'});
  activate(room,'p1',grant.instanceId,'sc-shakespeare-2.role-reversal');
  const asc=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===CIEL_ASCENSION)!;
  expect(asc).toMatchObject({generatedBy:grant.instanceId,zone:'skill'});
  return asc;
}
function scripture(room:Session) {
  const s=room.state;
  expect(s.cards.some(c=>c.ownerPlayerId==='p1'&&c.definitionId===CIEL_SCRIPTURE)).toBe(false);
  const opponent=player(room,'p2');
  expect(commitVictoryPoints(s,{playerId:'p2',after:opponent.vp+7,semantic:'score'}).delta).toBe(7);
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===CIEL_SCRIPTURE)!;
  expect(source).toMatchObject({generatedBy:'p1-master.ciel.skill.s1b',zone:'skill'});
  if(room.getPlayerView('p1').legalActions.some(a=>a.type==='skip_normal_move'))dispatch(room,'p1',{type:'skip_normal_move'});
  player(room,'p1').mana=12;
  playPair(room,'p1',source.instanceId);
  return source.instanceId;
}
function nextRound(room:Session) {
  advanceAbilityPhase(room.state,'advance',3);
  for(const p of room.state.players)p.mana=2;
}

it('native Scripture: active controlled Luck is distinct from holding or actively using it; already committed obligation survives closure, movement and restore',()=>{
  let room=start();const s=room.state;
  unlock(room);const source=scripture(room);
  const held=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='basic.luck')!;held.zone='hand';
  const luck=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='basic.luck')!;expect(luck).toBeDefined();luck.zone='hand';s.round.prioritySeat=3;
  dispatch(room,'p3',{type:'skip_normal_move'});playPair(room,'p3',luck.instanceId);
  expect(s.abilityRuntime!.cardState[luck.instanceId]).toMatchObject({active:true,faceDown:false});
  expect(s.abilityRuntime!.usedAbilities[luck.instanceId+':basic.luck.immune-to-defeat']).toBeUndefined();
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
  const native={type:'activate_ability' as const,cardInstanceId:source,abilityId:CIEL_SOUL_CRUSH};
  expect(room.getPlayerView('p1').legalActions).toContainEqual(native);
  expect(room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===source&&a.abilityId===CIEL_GRANTED_SOUL_CRUSH)).toBe(false);
  dispatch(room,'p1',native);
  expect(facts(room.state)).toHaveLength(1);
  expect(facts(room.state)[0]).toMatchObject({controllerId:'p1',sourceCardId:source,targetPlayerIds:['p2'],battlefieldId:field,round:2});
  expect(room.dispatchPlayerAction('p1',native).ok).toBe(false);expect(receiptCount(room.state)).toBe(1);
  expect(situationBenefitsSuppressed(room.state,'p2')).toBe(false);
  rejectSuppressionTamper(room,()=>{const mode=ledger(room.state),saved=mode.nextRoundSituationBenefitSuppressions!;delete mode.nextRoundSituationBenefitSuppressions;return()=>{mode.nextRoundSituationBenefitSuppressions=saved;};});
  rejectSuppressionTamper(room,()=>{const events=room.state.abilityRuntime!.events,receipt=events.find(e=>e.type===SITUATION_BENEFITS_SUPPRESSED)!;events.push(structuredClone(receipt));return()=>{events.pop();};});
  rejectSuppressionTamper(room,()=>{const r=room.state.abilityRuntime!,saved=r.processedEvents;r.processedEvents=saved.filter(key=>!key.startsWith('situation-benefits-suppressed:'));expect(r.processedEvents.length).toBe(saved.length-1);return()=>{r.processedEvents=saved;};});
  rejectSuppressionTamper(room,()=>{const r=room.state.abilityRuntime!,savedEvents=r.events,mode=ledger(room.state),savedRows=mode.nextRoundSituationBenefitSuppressions!;
    r.events=savedEvents.filter(e=>e.type!==SITUATION_BENEFITS_SUPPRESSED);delete mode.nextRoundSituationBenefitSuppressions;
    return()=>{r.events=savedEvents;mode.nextRoundSituationBenefitSuppressions=savedRows;};});
  // Bounded closure/movement after legal activation: the durable authority is not a source aura.
  const physical=room.state.cards.find(c=>c.instanceId===source)!;physical.zone='skill';room.state.abilityRuntime!.cardState[source]!.active=false;
  player(room,'p2').locationId='magic_workshop';
  room=roundTrip(room);nextRound(room);room=roundTrip(room);
  expect(situationBenefitsSuppressed(room.state,'p2')).toBe(true);
  expect(situationBenefitsSuppressed(room.state,'p1')).toBe(false);expect(situationBenefitsSuppressed(room.state,'p3')).toBe(false);
  expect(grantMana(room.state,'p2',2,{source:'situation'}).actualAmount).toBe(0);
  expect(grantMana(room.state,'p3',2,{source:'situation'}).actualAmount).toBe(2);
  expect(grantMana(room.state,'p2',2,{source:'event'}).actualAmount).toBe(2);
  const forged=structuredClone(room.state);facts(forged)[0]!.targetPlayerIds.push('p4');expect(validCielSituationBenefitSuppressions(forged)).toBe(false);
  advanceAbilityPhase(room.state,'advance',4);expect(facts(room.state)).toHaveLength(0);expect(situationBenefitsSuppressed(room.state,'p2')).toBe(false);
  room=roundTrip(room);expect(receiptCount(room.state)).toBe(1);expect(facts(room.state)).toHaveLength(0);
});

it('native red-backed Scripture offers real Curse Guard; restore resumes only the unprotected recipient, without repeat settlement',()=>{
  let room=start('servant.bradamante');const source=scripture(room);
  advanceAbilityPhase(room.state,'battle');room.state.round.prioritySeat=1;
  const command={type:'activate_ability' as const,cardInstanceId:source,abilityId:CIEL_SOUL_CRUSH};dispatch(room,'p1',command);
  expect(facts(room.state)).toHaveLength(0);
  expect(room.getPlayerView('p2').pendingDecision?.candidates).toContain('ask');
  room=roundTrip(room);choose(room,'p2',['ask']);room=roundTrip(room);
  choose(room,'p1',['refuse']);
  expect(facts(room.state)[0]?.targetPlayerIds).toEqual(['p3']);expect(receiptCount(room.state)).toBe(1);
  expect(room.dispatchPlayerAction('p1',command).ok).toBe(false);
  room=roundTrip(room);nextRound(room);
  expect(situationBenefitsSuppressed(room.state,'p2')).toBe(false);expect(situationBenefitsSuppressed(room.state,'p3')).toBe(true);
});

it('each physical ordinary strength attack gains independent Soul Crush; no red-skill Guard window, same recipients never stack',()=>{
  let room=start('servant.bradamante'),s=room.state;const asc=unlock(room);
  const pair=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.cardb1');expect(pair).toHaveLength(2);
  for(const card of pair)card.zone='hand';
  for(const card of pair)dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:card.instanceId,faceDown:false});
  dispatch(room,'p1',{type:'confirm_staged_attack'});
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
  const available=()=>room.getPlayerView('p1').legalActions.filter(a=>a.type==='activate_ability'&&a.abilityId===CIEL_GRANTED_SOUL_CRUSH).map(a=>a.cardInstanceId);
  expect(available()).toEqual(expect.arrayContaining(pair.map(c=>c.instanceId)));
  activate(room,'p1',pair[0]!.instanceId,CIEL_GRANTED_SOUL_CRUSH);
  expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(facts(room.state)[0]).toMatchObject({providerId:asc.instanceId,targetPlayerIds:['p2','p3']});
  expect(available()).not.toContain(pair[0]!.instanceId);expect(available()).toContain(pair[1]!.instanceId);
  player(room,'p3').locationId='magic_workshop';player(room,'p4').locationId=field;
  activate(room,'p1',pair[1]!.instanceId,CIEL_GRANTED_SOUL_CRUSH);
  expect(facts(room.state)[1]?.targetPlayerIds).toEqual(['p2','p4']);expect(available()).toEqual([]);
  rejectSuppressionTamper(room,()=>{const mode=ledger(room.state),saved=mode.nextRoundSituationBenefitSuppressions!;mode.nextRoundSituationBenefitSuppressions=saved.slice(0,1);return()=>{mode.nextRoundSituationBenefitSuppressions=saved;};});
  rejectSuppressionTamper(room,()=>{const row=facts(room.state)[0]!,receipt=room.state.abilityRuntime!.events.find(e=>e.type===SITUATION_BENEFITS_SUPPRESSED&&e.sourceCardId===row.sourceCardId)!;
    const other=room.state.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId===row.sourceDefinitionId)!;expect(other).toBeDefined();
    const saved=row.sourceCardId;row.sourceCardId=other.instanceId;receipt.sourceCardId=other.instanceId;
    return()=>{row.sourceCardId=saved;receipt.sourceCardId=saved;};});
  const provider=room.state.cards.find(c=>c.instanceId===asc.instanceId)!;
  provider.zone='removed_from_game';
  const providerState=room.state.abilityRuntime!.cardState[asc.instanceId];
  if(providerState){providerState.active=false;providerState.faceDown=true;}
  expect(validCielSituationBenefitSuppressions(room.state)).toBe(true);
  room=roundTrip(room);nextRound(room);room=roundTrip(room);
  s=room.state;expect(['p2','p3','p4'].map(id=>situationBenefitsSuppressed(s,id))).toEqual([true,true,true]);
  expect(grantMana(s,'p2',2,{source:'situation'}).actualAmount).toBe(0);
  s.currentSituationModifiers=[{sourceId:'situation.furious',targetTag:'力量',value:2}];
  const basic=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='hand')!;
  expect(cardBattleEnvironment(s,field,'p2',basic.instanceId,['力量']).rows.filter(row=>row.source==='situation')).toEqual([]);
  const bad=structuredClone(s);facts(bad)[0]!.providerId='fake-provider';expect(validCielSituationBenefitSuppressions(bad)).toBe(false);
});

it('an actual Nursery loss restart closes the native Scripture but never erases the already committed next-round obligation',()=>{
  let room=start('servant.nursery'),s=room.state;
  const source=scripture(room);
  const nursery=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.nursery.skill.sc-nursery-1')!;
  s.round.prioritySeat=2;dispatch(room,'p2',{type:'skip_normal_move'});playPair(room,'p2',nursery.instanceId);
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;activate(room,'p1',source,CIEL_SOUL_CRUSH);
  expect(facts(room.state)[0]?.targetPlayerIds).toContain('p2');
  // Give the final real battle resolver only the native physical plays; the
  // bounded extra location has no other participant or event-based power.
  s.round.startingSeat=1;s.round.prioritySeat=7;
  const result=room.passPriority('p7');expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(room.state.abilityRuntime!.events.some(e=>e.type==='round_restarted_from_preparation'&&e.sourceCardId===nursery.instanceId)).toBe(true);
  expect(room.state.round).toMatchObject({roundNumber:2,activePhase:'preparation'});
  expect(room.state.cards.find(c=>c.instanceId===source)?.zone).not.toBe('attack_area');
  expect(facts(room.state)[0]?.targetPlayerIds).toContain('p2');room=roundTrip(room);
  expect(facts(room.state)).toHaveLength(1);nextRound(room);
  expect(situationBenefitsSuppressed(room.state,'p2')).toBe(true);
});
