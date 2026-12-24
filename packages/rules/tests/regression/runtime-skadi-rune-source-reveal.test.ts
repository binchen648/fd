import { expect, it } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { hasEffectDefeat } from '../../src/ability/effect-defeat';
import { hasSkadiRuneUse } from '../../src/ability/skadi-rune-use';
import { restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import type { AbilityCommand } from '../../src/ability/types';

const auth={persistenceSecret:'skadi-rune-disclosure',persistenceScope:'skadi-rune-disclosure'};
const SOURCE='p1-servant.skadi.skill.sc-skadi-1';
const CHOOSE='sc-skadi-1.staged-rune-choice';
const THORN='sc-skadi-1.staged-death-thorn-settle';
const launch={type:'activate_ability',cardInstanceId:SOURCE,abilityId:CHOOSE} as const;
const thorn={type:'activate_ability',cardInstanceId:SOURCE,abilityId:THORN} as const;

function fixture(sasaki=false){
  const room=createPostOpeningSession({...auth,seed:63,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.gatou','master.shinji','master.kiritsugu','master.maiya','master.kayneth','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.skadi',sasaki?'servant.sasaki':'servant.drake',...referenceSevenServants.slice(2)]});
  const s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  for(const p of s.players){p.locationId=p.seat<=2?'miyama_town':'shinto';p.mana=28;}
  advanceAbilityPhase(s,'action',2);s.round.prioritySeat=1;initializeActionTurns(s);
  const ids=['card.cardq1','basic.luck'].map(def=>{
    const c=s.cards.find(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&c.definitionId===def)!;
    expect(c).toBeDefined();
    // Bounded hand selection of existing, original production entities only.
    c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    return c.instanceId;
  });
  const send=(cmd:AbilityCommand,actor='p1')=>{
    const r=room.dispatchPlayerAction(actor,cmd);
    expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  };
  send({type:'skip_normal_move'});
  for(const cardInstanceId of ids)send({type:'stage_attack_card',cardInstanceId});
  send({type:'confirm_staged_attack'});
  return {room,ids,send};
}
type Room=ReturnType<typeof fixture>['room'];
const mana=(r:Room)=>r.state.players[0]!.mana;
const source=(r:Room)=>r.state.cards.find(c=>c.instanceId===SOURCE)!;
const publicReceipts=(r:Room)=>r.state.abilityRuntime!.events.filter(e=>e.type==='source_card_revealed'&&e.sourceCardId===SOURCE);
function noDisclosure(r:Room){
  expect(source(r).visibility.scope).toBe('owner_only');
  expect(publicReceipts(r)).toHaveLength(0);
  expect(r.state.abilityRuntime!.cardExposureLedger?.some(e=>e.instanceId===SOURCE&&e.scope==='public')??false).toBe(false);
}
function paid(r:Room){
  expect(source(r).visibility.scope).toBe('public');
  expect(publicReceipts(r)).toHaveLength(1);
  expect(r.state.abilityRuntime!.cardExposureLedger?.some(e=>e.instanceId===SOURCE&&e.scope==='public')).toBe(true);
  expect(hasSkadiRuneUse(r.state.abilityRuntime!.abilityUsage,2,'p1','death-thorn')).toBe(true);
}
function begin(r:Room){
  expect(r.dispatchPlayerAction('p1',launch).ok).toBe(true);
  const d=r.state.abilityRuntime!.pendingDecision!;
  expect(d.min).toBe(2);
  return d.id;
}
function choose(r:Room,id:string,ids:string[]){
  return r.dispatchPlayerAction('p1',{type:'choose_target',decisionId:id,selectedIds:ids});
}
function battle(r:Room){advanceAbilityPhase(r.state,'battle',2);r.state.round.prioritySeat=1;}

it('publishes the real Skadi rune only after selecting and paying, then settles Death Thorn once at combat priority through restore',()=>{
  const {room,ids}=fixture();const initial=mana(room);
  noDisclosure(room);const id=begin(room);
  noDisclosure(room);expect(mana(room)).toBe(initial);
  expect(choose(room,id,[]).ok).toBe(false); // Mandatory pair: an empty cancellation attempt is invalid.
  expect(choose(room,id,[ids[0]!,ids[0]!]).ok).toBe(false);
  noDisclosure(room);expect(mana(room)).toBe(initial);
  let resumed=restoreMatchSession(room.serializeSession(),auth);
  expect(choose(resumed,id,ids).ok).toBe(true);
  paid(resumed);expect(mana(resumed)).toBe(initial-3);
  expect(choose(resumed,id,ids).ok).toBe(false);
  expect(resumed.dispatchPlayerAction('p1',launch).ok).toBe(false);
  expect(mana(resumed)).toBe(initial-3);
  expect(resumed.dispatchPlayerAction('p1',thorn).ok).toBe(false);
  resumed=restoreMatchSession(resumed.serializeSession(),auth);
  paid(resumed);battle(resumed);
  resumed.state.players[2]!.locationId='miyama_town';
  expect(resumed.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(thorn));
  expect(resumed.dispatchPlayerAction('p1',thorn).ok).toBe(false);
  resumed.state.players[2]!.locationId='shinto';
  expect(resumed.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(thorn));
  expect(resumed.dispatchPlayerAction('p1',thorn).ok).toBe(true);
  expect(hasEffectDefeat(resumed.state,'p2')).toBe(true);
  expect(resumed.state.abilityRuntime!.effectDefeats!.filter(f=>f.sourceCardId===SOURCE).flatMap(f=>f.targetPlayerIds)).toEqual(['p2']);
  expect(mana(resumed)).toBe(initial-3);
  expect(resumed.dispatchPlayerAction('p1',thorn).ok).toBe(false);
  paid(resumed);expect(mana(resumed)).toBe(initial-3);
},30000);

it.each(['no mana before declaration','no mana after declaration','closed after declaration'] as const)('does not publish or charge the uncommitted source: %s',(scenario)=>{
  const {room,ids}=fixture();
  if(scenario==='no mana before declaration'){
    room.state.players[0]!.mana=2;
    expect(room.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(launch));
    expect(room.dispatchPlayerAction('p1',launch).ok).toBe(false);
  }else{
    const id=begin(room);
    if(scenario==='no mana after declaration')room.state.players[0]!.mana=2;
    else room.state.abilityRuntime!.cardState[SOURCE]={active:false,faceDown:true,playedRound:2};
    const before=mana(room);
    expect(choose(room,id,ids).ok).toBe(false);
    expect(mana(room)).toBe(before);
  }
  noDisclosure(room);expect(hasSkadiRuneUse(room.state.abilityRuntime!.abilityUsage,2,'p1','death-thorn')).toBe(false);
},30000);

it('retains the paid receipt but rejects a source closed before combat without charging again',()=>{
  const {room,ids}=fixture();const initial=mana(room);
  expect(choose(room,begin(room),ids).ok).toBe(true);paid(room);
  battle(room);
  room.state.abilityRuntime!.cardState[SOURCE]!.faceDown=true;
  expect(room.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(thorn));
  expect(room.dispatchPlayerAction('p1',thorn).ok).toBe(false);
  expect(mana(room)).toBe(initial-3);
  expect(publicReceipts(room)).toHaveLength(1);
  expect(hasEffectDefeat(room.state,'p2')).toBe(false);
},30000);


it.each(['before payment','after payment'] as const)('honors a formal Sasaki action/battle silence %s, without losing the paid receipt',(when)=>{
  const {room,ids,send}=fixture(true);const initial=mana(room);
  const s=room.state;
  const blade=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.sasaki.skill.sc-sasaki-2')!;
  if(when==='after payment'){expect(choose(room,begin(room),ids).ok).toBe(true);paid(room);}
  s.round.prioritySeat=2;
  send({type:'skip_normal_move'},'p2');
  send({type:'stage_attack_card',cardInstanceId:blade.instanceId},'p2');
  const partner=room.getPlayerView('p2').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown!==true&&
    s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
  expect(partner).toBeDefined();send(partner!,'p2');
  send({type:'confirm_staged_attack'},'p2');
  send({type:'activate_ability',cardInstanceId:blade.instanceId,abilityId:'sc-sasaki-2.same-battlefield-silence'},'p2');
  s.round.prioritySeat=1;
  if(when==='before payment'){
    expect(room.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(launch));
    expect(room.dispatchPlayerAction('p1',launch).ok).toBe(false);
    expect(mana(room)).toBe(initial);noDisclosure(room);
  }else{
    battle(room);
    expect(room.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(thorn));
    expect(room.dispatchPlayerAction('p1',thorn).ok).toBe(false);
    paid(room);expect(mana(room)).toBe(initial-3);
    // Source closure removes the live silence; the already paid rune can continue.
    s.abilityRuntime!.cardState[blade.instanceId]!.active=false;
    expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(thorn));
    expect(room.dispatchPlayerAction('p1',thorn).ok).toBe(true);
    expect(hasEffectDefeat(s,'p2')).toBe(true);expect(mana(room)).toBe(initial-3);
  }
},30000);
