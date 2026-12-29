import { readFileSync } from 'node:fs';
import { expect,it } from 'vitest';

import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { isActiveAbilitySource } from '../../src/core/card-source-state';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { loadAuthoringJson } from '../../src/ability/loader';
import { advanceAbilityPhase, normalMovementDenial } from '../../src/ability/interpreter';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { movePlayer } from '../../src/core/movement';
import { deriveGroupedBattleParticipantsFromState } from '../../src/core/combat-resolver';
import { alicePhantom } from '../../src/ability/alice-play-and-loss';
import { finishOpening,humans,referenceSevenServants,type Session } from '../acceptance/seven-roster-test-helpers';

const CIEL='master.ciel';
const SOURCE=CIEL+'.skill.s1';
const auth={persistenceSecret:'ciel-secret-agent-contract',persistenceScope:'ciel-secret-agent-contract'};
const origin='miyama_town',destination='shinto';
const player=(room:Session,id:string)=>room.state.players.find(p=>p.id===id)!;

function commands(room:Session,id:string){
  return room.getPlayerView(id).legalActions;
}
function moveAction(room:Session,id:string,to=destination){
  return commands(room,id).find(a=>a.type==='normal_move'&&a.locationId===to);
}
function start(actor='p1',third=false,withAlice=false){
  const room=withAlice ? createMatchSession({...auth,seed:73,eventPoolId:'event-set.witch_on_the_holy_night',
    humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.ciel','master.kayneth','master.alice','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:referenceSevenServants})
    : createMatchSession({...auth,seed:73,eventPoolId:'event-set.witch_on_the_holy_night',
    humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.ciel','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:referenceSevenServants});
  finishOpening(room);
  const s=room.state;
  expect(player(room,'p1').masterCardId).toBe(CIEL);
  expect(s.players).toHaveLength(7);
  // The formal archive provisions its native Fire Burial exactly once.
  expect(s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId===CIEL+'.skill.s2'&&c.zone==='skill')).toHaveLength(1);
  const placements=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_battlefield']);
  if(placements.length)moveEventRuleCandidates(s,s.abilityRuntime!.pack,placements.map(c=>c.token),'event_discard');
  s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  advanceAbilityPhase(s,'advance',2);
  for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'||third&&p.id==='p3'?origin:'magic_workshop';p.mana=10;}
  if(withAlice){
    player(room,'p3').locationId=destination;s.round.prioritySeat=3;
    const a=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='master.alice.skill.s1')!;
    const res=room.dispatchPlayerAction('p3',{type:'activate_ability',cardInstanceId:a.instanceId,abilityId:'alice.s1.deploy'});
    expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
    const d=room.getPlayerView('p3').pendingDecision!;
    expect(d.candidates).toContain(origin);
    expect(room.dispatchPlayerAction('p3',{type:'choose_target',decisionId:d.id,selectedIds:[origin]}).ok).toBe(true);
    expect(alicePhantom(s,'p3')?.location).toBe(origin);
  }
  advanceAbilityPhase(s,'action');
  s.round.startingSeat=player(room,actor).seat;s.round.prioritySeat=player(room,actor).seat;
  return room;
}
function assertBlocked(room:Session,id:string,to=destination){
  expect(moveAction(room,id,to)).toBeUndefined();
  const before=structuredClone(room.state);
  expect(room.dispatchPlayerAction(id,{type:'normal_move',locationId:to}).ok).toBe(false);
  expect(room.state).toEqual(before);
}
function assertMoved(room:Session,id:string){
  const a=moveAction(room,id);
  expect(a).toMatchObject({type:'normal_move',locationId:destination,manaCost:2});
  const before=player(room,id).mana;
  const res=room.dispatchPlayerAction(id,a!);
  expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
  expect(player(room,id).locationId).toBe(destination);
  expect(player(room,id).mana).toBe(before-2);
}

it('Secret Agent: Ciel can perform a normal move while physically engaged with two real opponents',()=>{
  const room=start('p1',true);
  // Do not change the actual battlefield relation/competition participant set.
  expect(deriveGroupedBattleParticipantsFromState(room.state,origin).map(p=>p.playerId).sort()).toEqual(['p1','p2','p3']);
  room.state.ruleOverrides={...room.state.ruleOverrides,engagedPlayerIds:['p1']};
  assertMoved(room,'p1');
  expect(room.state.ruleOverrides?.ignoreEngagementForMovementPlayerIds??[]).toEqual([]);
});
it('Secret Agent: only Ciel is ignored by another mover, including real signed save and restore',()=>{
  const room=start('p2');
  expect(deriveGroupedBattleParticipantsFromState(room.state,origin).map(p=>p.playerId).sort()).toEqual(['p1','p2']);
  const restored=restoreMatchSession(room.serializeSession(),auth);
  assertMoved(restored,'p2');
  expect(restored.state.ruleOverrides?.ignoreEngagementForMovementPlayerIds??[]).toEqual([]);
});
it('Secret Agent: a third physical player or independent explicit aggregate engagement still blocks the other mover',()=>{
  const third=start('p2',true);
  expect(normalMovementDenial(third.state,'p2',destination)).toBe('engaged');assertBlocked(third,'p2');
  const aggregate=start('p2');
  aggregate.state.ruleOverrides={...aggregate.state.ruleOverrides,engagedPlayerIds:['p2']};
  expect(normalMovementDenial(aggregate.state,'p2',destination)).toBe('engaged');assertBlocked(aggregate,'p2');
});
it('Secret Agent: an actual third Alice phantom still prevents another player leaving normally',()=>{
  const room=start('p2',false,true);
  expect(alicePhantom(room.state,'p3')?.location).toBe(origin);
  expect(deriveGroupedBattleParticipantsFromState(room.state,origin).map(p=>p.playerId).sort()).toEqual(['p1','p2','p3']);
  expect(normalMovementDenial(room.state,'p2',destination)).toBe('engaged');assertBlocked(room,'p2');
});
it('Secret Agent: an effect move uses its existing rule, not the normal pair filter',()=>{
  const room=start('p2',true);
  const moved=movePlayer(room.state,{playerId:'p2',to:destination,movementKind:'effect'});
  expect(moved.moved).toBe(true);expect(moved.manaSpent).toBe(0);
});

it.each(['removed','face-down','non-native-id','generated','foreign-controller','unregistered','wrong-compiled-role','prevent-effects'] as const)(
  'Secret Agent: %s is not an active native pair exception',kind=>{
  const room=start('p2'),s=room.state,r=s.abilityRuntime!;
  const source=s.cards.find(c=>c.definitionId===SOURCE&&c.ownerPlayerId==='p1')!;
  expect(source.instanceId).toBe('p1-'+SOURCE);
  switch(kind){
    case 'removed':source.zone='removed_from_game';break;
    case 'face-down':r.cardState[source.instanceId]={active:false,faceDown:true,playedRound:0};break;
    case 'non-native-id':{
      const original=source.instanceId;source.instanceId='invalid-ciel-physical-id';
      if(r.cardState[original]!==undefined){r.cardState[source.instanceId]=r.cardState[original]!;delete r.cardState[original];}
      expect(isActiveAbilitySource(s,source.instanceId)).toBe(true);break;
    }
    case 'generated':source.generatedBy='not-an-original-slot';break;
    case 'foreign-controller':source.controllerPlayerId='p2';break;
    case 'unregistered':{
      const character=r.pack.characters![CIEL]!;character.cardIds=character.cardIds.filter(id=>id!==SOURCE);break;
    }
    case 'wrong-compiled-role':{
      const d=r.pack.cards[SOURCE] as typeof r.pack.cards[string]&{playKind:string};d.playKind='attack';break;
    }
    case 'prevent-effects':r.preventEffects=true;break;
  }
  expect(normalMovementDenial(s,'p2',destination)).toBe('engaged');
  assertBlocked(room,'p2');
});

it.each(['mana','movement lock','capacity','path','actual event exit lock'] as const)(
  'Secret Agent: valid native self still respects %s',kind=>{
  const room=start('p1',true),s=room.state;
  let reason:string;
  if(kind==='mana'){player(room,'p1').mana=0;reason='insufficient_mana';}
  else if(kind==='movement lock'){
    s.ruleOverrides={...s.ruleOverrides,movementLockedOwnActionCombatPlayerIds:['p1']};reason='movement_locked';
    expect(movePlayer(s,{playerId:'p1',to:destination,movementKind:'normal'}).reason).toBe('movement_locked');
  }
  else if(kind==='capacity'){
    s.ruleOverrides={...s.ruleOverrides,occupancyLimitByLocation:{shinto:1}};
    player(room,'p4').locationId=destination;reason='destination_blocked';
  }else if(kind==='path'){
    s.map=structuredClone(s.map);s.map.locations.find(l=>l.id===origin)!.movementLinks=[];reason='invalid_path';
  }else{
    const event='event.witch_on_the_holy_night.kitsy_land';
    s.eventDeck=[event,...(s.eventDeck??[]).filter(id=>id!==event)];
    room['placeEvent'](s,origin,'public');reason='restricted';
    // This event's existing native restriction is in MatchSession's shared
    // movement-edge gate, not the legacy bare core movementLockAt reader.
    expect(s.eventPlacements.find(p=>p.eventCardId===event)?.ruleInstanceId).toBeTruthy();
  }
  expect(normalMovementDenial(s,'p1',destination)).toBe(reason);
  assertBlocked(room,'p1');
});

it('Secret Agent exact compiler contract retains original rules-only definitions and rejects wrong type, mode, owner and marker',()=>{
  const input=JSON.parse(readFileSync('data/authoring/masters/master.ciel.playtest.json','utf8'));
  const original=JSON.parse(readFileSync('data/authoring/masters/master.ciel.json','utf8'));
  const expected=original.cards.map((c:{id:string})=>c.id===CIEL+'.skill.s1a'?{...c,playTiming:{mode:'ability_only'}}:c);
  expect(input.cards.filter((c:{id:string})=>[CIEL+'.skill.s1a',CIEL+'.skill.s2'].includes(c.id)).map(({source,...c}:Record<string,unknown>)=>c)).toEqual(expected);
  expect(loadAuthoringJson(input).report).toEqual([]);
  expect(library.rules.cards[SOURCE]).toMatchObject({id:SOURCE,ownerId:CIEL,cardType:'master_skill',playKind:'ability_only',initialZone:'skill'});
  expect(library.rules.characters[CIEL].cardIds).toContain(SOURCE);
  const source=(a:typeof input)=>a.cards.find((c:{id:string})=>c.id===SOURCE);
  for(const mutate of [
    (a:typeof input)=>{source(a).cardType='basic_attack';},
    (a:typeof input)=>{source(a).cardType='servant_skill';},
    (a:typeof input)=>{source(a).playTiming={mode:'attack',phase:'action'};},
    (a:typeof input)=>{source(a).owner.id='master.kayneth';},
    (a:typeof input)=>{source(a).abilities[0].ruleModifiers[0].scope.mode='everyone';},
    (a:typeof input)=>{source(a).abilities[0].effects=[{type:'adjust_mana',amount:1}];},
  ]){
    const changed=structuredClone(input);mutate(changed);
    expect(loadAuthoringJson(changed).report.some(i=>i.reason.includes('Ciel Secret Agent requires the exact native normal engagement marker'))).toBe(true);
    const compilerInput={...library,rules:{schemaVersion:'fd-card-rule-content-v1',archives:[changed]}} as unknown as Parameters<typeof compileExecutableCardPack>[0];
    expect(()=>compileExecutableCardPack(compilerInput)).toThrow(/Ciel Secret Agent|Master rule-shaped archive|owner/);
  }
});

it('Secret Agent: actual Ciel still receives one Cremation at opening, pays its printed one below eight, and gains two at recon combat',()=>{
  const room=start('p1'),s=room.state;
  player(room,'p1').locationId='recon';
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===CIEL+'.skill.s2')!;
  expect(source.zone).toBe('skill');
  const send=(command:Parameters<Session['dispatchPlayerAction']>[1])=>{const result=room.dispatchPlayerAction('p1',command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);};
  send({type:'skip_normal_move'});
  player(room,'p1').mana=0;
  const faceUp=()=>commands(room,'p1').find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===source.instanceId&&a.faceDown!==true);
  expect(faceUp()).toBeUndefined();
  player(room,'p1').mana=1;
  const a=faceUp();expect(a).toBeDefined();send(a!);
  const supplement=commands(room,'p1').find(c=>c.type==='stage_attack_card'&&c.faceDown===true&&c.cardInstanceId!==source.instanceId);
  expect(supplement).toBeDefined();send(supplement!);send({type:'confirm_staged_attack'});
  expect(player(room,'p1').mana).toBe(0);
  expect(s.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe('attack_area');
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
  const act=commands(room,'p1').find(c=>c.type==='activate_ability'&&c.abilityId==='clerical-convenience'&&c.cardInstanceId===source.instanceId);
  expect(act).toBeDefined();send(act!);
  expect(player(room,'p1').mana).toBe(2);
});
