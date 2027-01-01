import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, cardManaCost, initializeActionTurns } from '../../src/ability/interpreter';
import { ARJUNA_BLESSED_HERO_ABILITY, ARJUNA_BLESSED_HERO_PLAY_TARGET, ARJUNA_BLESSED_HERO_TARGET, ARJUNA_S1 } from '../../src/ability/arjuna-abilities';
import { quoteAmakusaMana, AMAKUSA_MANA_CANCEL, AMAKUSA_MANA_SELF, AMAKUSA_MANA_TARGET } from '../../src/ability/amakusa-mana-payment';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';

const auth={persistenceSecret:'arjuna-shared-extra-cost',persistenceScope:'arjuna-shared-extra-cost'};
type Room=ReturnType<typeof createMatchSession>;

function setup(initialMana:number,lender=4,akiha=false,definitionId='card.cardb4'){
  const room=akiha?createMatchSession({persistenceSecret:'arjuna-shared-extra-cost',persistenceScope:'arjuna-shared-extra-cost',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.akiha','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.arjuna','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']}):
    createMatchSession({persistenceSecret:'arjuna-shared-extra-cost',persistenceScope:'arjuna-shared-extra-cost',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.sieg','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
    startingServantIds:['servant.arjuna','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
  finishOpeningSession(room);
  const s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=10;}
  s.players[6]!.locationId='shinto';s.players[6]!.mana=lender;
  s.players[0]!.mana=initialMana;
  if(lender)expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===ARJUNA_S1)!;
  const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===definitionId)!;
  basic.zone='deck';basic.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  advanceAbilityPhase(s,'action',1);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
  const result=room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:ARJUNA_BLESSED_HERO_ABILITY});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  if(akiha){
    expect(s.abilityRuntime?.pendingDecision?.target.id).toBe('akiha-mana-payment');
    expect(choose(room,['akiha-pay-own-mana']).ok).toBe(true);
  }
  if(lender){
    expect(s.abilityRuntime!.pendingDecision!.target.id).toBe(AMAKUSA_MANA_TARGET);
    expect(choose(room,[AMAKUSA_MANA_SELF]).ok).toBe(true);
  }
  expect(s.abilityRuntime!.pendingDecision!.target.id).toBe(ARJUNA_BLESSED_HERO_TARGET);
  expect(s.players[0]!.mana).toBe(initialMana-1);
  expect(choose(room,[basic.instanceId]).ok).toBe(true);
  expect(s.cards.find(c=>c.instanceId===basic.instanceId)?.zone).toBe('hand');
  expect(cardManaCost(s,basic.instanceId)).toBe(definitionId==='card.cardb4'?1:0);
  return {room,basic:basic.instanceId};
}
function choose(room:Room,selectedIds:string[]){
  return room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:room.getPlayerView('p1').pendingDecision!.id,selectedIds});
}
const play=(id:string)=>`play:${id}`;
const snapshot=(room:Room,id:string)=>({
  own:room.state.players[0]!.mana,other:room.state.players[1]!.mana,lender:room.state.players[6]!.mana,
  zone:room.state.cards.find(c=>c.instanceId===id)?.zone,
});
function open(room:Room,basic:string){
  expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe(ARJUNA_BLESSED_HERO_PLAY_TARGET);
  expect(room.getPlayerView('p1').pendingDecision!.candidates).toEqual([play(basic),'keep']);
}
it('offers the optional 2-fee plus 1-cost attack at 2 own + 1 Amakusa credit, cancels atomically and resumes signed payment once',()=>{
  const {room:initial,basic}=setup(3);
  let room=initial;open(room,basic);
  const before=snapshot(room,basic), original=room.getPlayerView('p1').pendingDecision!.id;
  expect(before).toMatchObject({own:2,lender:4,zone:'hand'});
  for(const viewer of ['p2','spectator:arjuna-share'])expect(room.getPlayerView(viewer).pendingDecision).toBeUndefined();
  expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining({type:'choose_target',candidates:[play(basic),'keep']}));
  room=restoreMatchSession(room.serializeSession(),auth);
  open(room,basic);
  expect(choose(room,[play(basic)]).ok).toBe(true);
  expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe(AMAKUSA_MANA_TARGET);
  expect(snapshot(room,basic)).toEqual(before);
  // Pay the fixed 2 fee yourself, but no card state or fee is committed
  // while the subsequent real attack's payment is still suspended.
  expect(choose(room,[AMAKUSA_MANA_SELF]).ok).toBe(true);
  expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe(AMAKUSA_MANA_TARGET);
  expect(snapshot(room,basic)).toEqual(before);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(choose(room,[AMAKUSA_MANA_SELF]).ok).toBe(false);
  expect(snapshot(room,basic)).toEqual(before);
  expect(choose(room,[AMAKUSA_MANA_CANCEL]).ok).toBe(true);
  expect(snapshot(room,basic)).toEqual(before);
  expect(room.getPlayerView('p1').pendingDecision!.id).toBe(original);
  expect(choose(room,[play(basic)]).ok).toBe(true);
  const payment=room.getPlayerView('p1').pendingDecision!.id;
  expect(choose(room,['p7']).ok).toBe(true);
  // Here the single credit covered part of the fee; the attack paid its own 1.
  expect(snapshot(room,basic)).toEqual({own:0,other:10,lender:3,zone:'attack_area'});
  expect(room.state.abilityRuntime!.cardState[basic]?.paidManaOnPlay).toBe(1);
  expect(room.state.abilityRuntime!.attackPlayFacts!.filter(f=>f.instanceId===basic)).toHaveLength(1);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
  const settled=snapshot(room,basic);
  expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:payment,selectedIds:['p7']}).ok).toBe(false);
  expect(snapshot(room,basic)).toEqual(settled);
  expect(snapshot(restoreMatchSession(room.serializeSession(),auth),basic)).toEqual(settled);
},20000);

it('keeps the fetched card when combined funds are insufficient, even when one shared credit exists',()=>{
  for(const [mana,lender] of [[2,4],[3,0]]){
    const {room,basic}=setup(mana!,lender!);
    const before=snapshot(room,basic);
    expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:'arjuna-blessed-hero-play-1',selectedIds:[play(basic)]}).ok).toBe(false);
    expect(snapshot(room,basic)).toEqual(before);
  }
},20000);

it('does not create an unpayable optional window when the fixed fee cannot combine Akiha and Amakusa in one payment',()=>{
  const {room,basic}=setup(1,4,true,'card.cardb1');
  expect(snapshot(room,basic)).toEqual({own:0,other:10,lender:4,zone:'hand'});
  expect(quoteAmakusaMana(room.state,'p1')?.leaderId).toBe('p7');
  // Both credits exist, but the actual prior fee payment can use only one
  // kind of provider; a subsequent zero-cost attack cannot fund that fee.
  expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
},20000);

it('uses different live providers in their actual order without spending the same credit twice',()=>{
  const {room:initial,basic}=setup(2,4,true);
  let room=initial;open(room,basic);
  const before=snapshot(room,basic);
  expect(choose(room,[play(basic)]).ok).toBe(true);
  expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe('akiha-mana-payment');
  expect(choose(room,['p2']).ok).toBe(true);
  expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe(AMAKUSA_MANA_TARGET);
  expect(snapshot(room,basic)).toEqual(before);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(choose(room,['p7']).ok).toBe(true);
  expect(snapshot(room,basic)).toEqual({own:0,other:9,lender:3,zone:'attack_area'});
  expect(room.state.abilityRuntime!.cardState[basic]?.paidManaOnPlay).toBe(0);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='akiha_mana_contributed')).toHaveLength(1);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
},20000);

it('revalidates the signed menu after lost credit and does not enlarge a previous keep-only menu',()=>{
  const {room,basic}=setup(3);
  open(room,basic);
  room.state.players[6]!.mana=0;
  const before=snapshot(room,basic);
  expect(room.getPlayerView('p1').pendingDecision!.candidates).toEqual(['keep']);
  expect(choose(room,[play(basic)]).ok).toBe(false);
  expect(snapshot(room,basic)).toEqual(before);
  const restored=restoreMatchSession(room.serializeSession(),auth);
  expect(restored.getPlayerView('p1').pendingDecision!.candidates).toEqual(['keep']);
  expect(choose(restored,['keep']).ok).toBe(true);
  expect(snapshot(restored,basic)).toEqual(before);
  room.state.players[6]!.mana=4;
  room.state.abilityRuntime!.pendingDecision!.candidates=['keep'];
  const legacy=restoreMatchSession(room.serializeSession(),auth);
  expect(legacy.getPlayerView('p1').pendingDecision!.candidates).toEqual(['keep']);
  expect(choose(legacy,[play(basic)]).ok).toBe(false);
  expect(choose(legacy,['keep']).ok).toBe(true);
},20000);
