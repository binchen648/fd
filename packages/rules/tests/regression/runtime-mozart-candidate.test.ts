import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {loadAuthoringJson} from '../../src/ability/loader';
import {initializeAbilityRuntime, dispatchAbilityCommand, getLegalActions, cardManaCost, calculateCardPower, processAbilityEvent} from '../../src/ability/interpreter';
import {createMatchSession} from '../../src/match-session';
import {eventPoolLossObligations} from '../../src/ability/event-pool-loss-obligation';
import {hasFaceUpAttackPlayEventFact} from '../../src/ability/attack-entry-facts';
import type {AbilityEvent} from '../../src/ability/types';
import {listEventRuleCandidates,moveEventRuleCandidates} from '../../src/ability/event-rule';
import {referenceSevenMasters,referenceSevenServants,humans} from '../acceptance/seven-roster-test-helpers';

const owner='servant.mozart';
const archive=JSON.parse(readFileSync('data/authoring/servants/servant.mozart.playtest.json','utf8'));
const id=(n:number)=>owner+'.skill.sc-mozart-'+n;
const native=(n:number)=>'p1-'+id(n);
function fixtureSession() {
  const pack=loadAuthoringJson(archive);
  const session=createMatchSession({seed:20261228,eventPoolId:'event-set.witch_on_the_holy_night',startingMasterIds:referenceSevenMasters,startingServantIds:referenceSevenServants,preserveRosterOrder:true,humanPlayerIds:humans,restorePackKind:'trusted_authoring_fixture'});
  const s=session.state;
  const base=s.abilityRuntime!.pack;
  s.players.forEach(p=>{p.locationId='recon';p.mana=10;});
  s.cards=[];
  s.players[0]!.servantCardId=owner;
  s.players[0]!.locationId='magic_workshop';
  s.players[1]!.locationId='magic_workshop';
  s.players[2]!.locationId='shinto';
  s.round.activePhase='action';
  s.round.prioritySeat=1;
  delete s.abilityRuntime;
  initializeAbilityRuntime(s,{...base,cards:{...base.cards,...pack.cards}},{seed:20261228});
  s.modeState={actionTurns:{version:1,round:1,byPlayer:{}}};
  for(const n of [1,2,3]){
    s.cards.push({instanceId:native(n),definitionId:id(n),ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
    s.abilityRuntime!.cardState[native(n)]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  }
  return session;
}
function fixture() { return fixtureSession().state; }
function activate(s:ReturnType<typeof fixture>, abilityId:string){
  const action=getLegalActions(s,'p1').find(a=>a.type==='activate_ability' && a.cardInstanceId===native(1) && a.abilityId===abilityId);
  expect(action).toBeDefined();
  expect(dispatchAbilityCommand(s,'p1',action!).ok).toBe(true);
}
describe('Mozart original-image candidate (unregistered until Dies Irae contract is complete)',()=>{
  it('loads all three exact authoring shapes, without roster admission',()=>{
    const p=loadAuthoringJson(archive);
    expect(p.report).toEqual([]);
    expect(archive.deck).toHaveLength(12);
  });
  it('uses round-dependent cost, never round-dependent base power',()=>{
    const s=fixture();
    for (const [round,cost] of [[1,14],[4,8],[7,2],[8,0],[11,0]]) {
      s.round.roundNumber=round!;
      expect(cardManaCost(s,native(3))).toBe(cost);
      expect(calculateCardPower(s,native(3)).value).toBe(2);
    }
  });
  it('lullaby forbids opponent exits, not self; expires next round',()=>{
    const s=fixture();
    const canMove=(actor:string,location:string)=>{
      s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
      return getLegalActions(s,actor).some(a=>a.type==='normal_move'&&a.locationId===location);
    };
    expect(canMove('p2','miyama_town')).toBe(true);
    s.round.prioritySeat=1;
    activate(s,'sc-mozart-1.lullaby');
    expect(canMove('p2','miyama_town')).toBe(false);
    expect(dispatchAbilityCommand(s,'p2',{type:'normal_move',locationId:'miyama_town'}).ok).toBe(false);
    expect(s.players[1]!.locationId).toBe('magic_workshop');
    expect(canMove('p1','miyama_town')).toBe(true);
    s.cards.find(c=>c.instanceId===native(1))!.zone='skill';
    s.abilityRuntime!.cardState[native(1)]!.active=false;
    expect(canMove('p2','miyama_town')).toBe(false);

    // Moving into Workshop already has independent requirements; this test does not relax them.
    expect(s.abilityRuntime!.ongoingEffects.find(o=>o.abilityId==='sc-mozart-1.lullaby')!.ruleModifiers[0]!.definition).toMatchObject({fromLocationIds:['magic_workshop'],bidirectional:false});
    s.round.roundNumber++;
    s.modeState={actionTurns:{version:1,round:2,byPlayer:{}}};
    expect(canMove('p2','miyama_town')).toBe(true);
  });
  it('requiem bonus starts next round, targets only Requiem, survives source closure, and expires',()=>{
    const s=fixture();
    activate(s,'sc-mozart-1.requiem-bonus');
    expect(calculateCardPower(s,native(2)).value).toBe(7);
    s.cards.find(c=>c.instanceId===native(1))!.zone='skill';
    s.abilityRuntime!.cardState[native(1)]!.active=false;
    s.round.roundNumber++;
    expect(calculateCardPower(s,native(2)).value).toBe(10);
    expect(calculateCardPower(s,native(3)).value).toBe(2);
    s.round.roundNumber++;
    expect(calculateCardPower(s,native(2)).value).toBe(7);
  });
  it('rejects malformed paid/targeted event-pool obligations in the loader',()=>{
    const forged=structuredClone(archive);
    forged.cards[1].abilities.find((a:{id:string})=>a.id==='sc-mozart-2.dies-irae').effects[0].amount=99;
    expect(loadAuthoringJson(forged).report.some(row=>row.path==='eventPoolLoss.gateway')).toBe(true);
  });
  it('requires the exact historical face-up event member, not another play or present card face',()=>{
    const row={instanceId:native(2),controllerId:'p1',cardType:'servant_skill',faceDown:false};
    const event:AbilityEvent={id:'play-1',type:'on_card_played',sourceCardId:native(2),playerId:'p1',playedCards:[row]};
    expect(hasFaceUpAttackPlayEventFact(event,native(2),'p1','servant_skill')).toBe(true);
    expect(hasFaceUpAttackPlayEventFact({...event,playedCards:[{...row,faceDown:true}]},native(2),'p1','servant_skill')).toBe(false);
    expect(hasFaceUpAttackPlayEventFact({...event,playedCards:[{...row,controllerId:'p2'}]},native(2),'p1','servant_skill')).toBe(false);
    expect(hasFaceUpAttackPlayEventFact({...event,playedCards:[{...row,cardType:'basic_attack'}]},native(2),'p1','servant_skill')).toBe(false);
    expect(hasFaceUpAttackPlayEventFact({...event,sourceCardId:native(1)},native(2),'p1','servant_skill')).toBe(false);
    expect(hasFaceUpAttackPlayEventFact({...event,playedCards:[]},native(2),'p1','servant_skill')).toBe(false);
  });
  it('arms on actual face-up play and debits each battle loser using its own physical event pool after source closes',()=>{
    const session=fixtureSession(),s=session.state;
    const r=s.abilityRuntime!, source=s.cards.find(c=>c.instanceId===native(2))!;
    source.zone='skill';source.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    r.cardState[source.instanceId]={active:false,faceDown:false};
    s.players[0]!.locationId='miyama_town';
    s.players[1]!.locationId='miyama_town';
    s.players[2]!.locationId='shinto';
    s.players[3]!.locationId='shinto';
    s.players.slice(4).forEach(p=>p.locationId='magic_workshop');
    s.players.forEach(p=>p.vp=50);
    s.cards.push({instanceId:'p1-mozart-basic',definitionId:'basic.strength.2',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
    expect(eventPoolLossObligations(s)).toEqual([]);
    const skip=session.dispatchPlayerAction('p1',{type:'skip_normal_move'});
    expect(skip.ok,JSON.stringify(skip.rejection)).toBe(true);
    const stage=session.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:source.instanceId,faceDown:false});
    expect(stage.ok,JSON.stringify(stage.rejection)).toBe(true);
    expect(session.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:'p1-mozart-basic',faceDown:false}).ok).toBe(true);
    const confirm=session.dispatchPlayerAction('p1',{type:'confirm_staged_attack'});
    expect(confirm.ok,JSON.stringify(confirm.rejection)).toBe(true);
    expect(eventPoolLossObligations(s)).toHaveLength(1);
    const current=s.cards.find(c=>c.instanceId===source.instanceId)!;
    current.zone='skill';current.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    s.abilityRuntime!.cardState[current.instanceId]!.active=false;
    // Bounded later-phase fixture: actual combat resolver determines winners and event pools.
    s.eventPlacements=[];
    s.currentSituationModifiers=[];
    const candidates=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']);
    expect(candidates.filter(c=>c.eventCardId==='event.witch_on_the_holy_night.winter_morning').length).toBeGreaterThanOrEqual(2);
    const copies=candidates.filter(c=>c.eventCardId==='event.witch_on_the_holy_night.winter_morning').slice(0,2);
    expect(moveEventRuleCandidates(s,s.abilityRuntime!.pack,[copies[0]!.token],'event_battlefield',{locationId:'miyama_town',visibility:'public'})).toHaveLength(1);
    const second=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).find(c=>c.eventCardId==='event.witch_on_the_holy_night.winter_morning')!;
    expect(moveEventRuleCandidates(s,s.abilityRuntime!.pack,[second.token],'event_battlefield',{locationId:'shinto',visibility:'public'})).toHaveLength(1);
    // Bounded effective-value fixture: the printed 2 remains unchanged.
    s.eventPlacements.find(e=>e.locationId==='shinto')!.victoryPoints=4;
    for(const actor of ['p2','p4']){
      const atk={instanceId:actor+'-mozart-fixture-attack',definitionId:'basic.strength.5',ownerPlayerId:actor,controllerPlayerId:actor,zone:'attack_area' as const,visibility:{scope:'public' as const}};
      s.cards.push(atk);
      s.abilityRuntime!.cardState[atk.instanceId]={active:true,faceDown:false,playedRound:1,permanentPowerBonus:30};
    }
    s.round.activePhase='battle';s.round.prioritySeat=1;s.round.startingSeat=1;
    for(let n=0;n<23&&s.round.activePhase==='battle';n++){
      const pass=session.passPriority(session.projectToClientState().priorityPlayerId!);
      expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
    }
    expect(s.round.activePhase).toBe('round_end');
    expect(eventPoolLossObligations(s)).toEqual([]);
    expect(session.battleHistory.filter(b=>['miyama_town','shinto'].includes(b.battlefieldId)).map(b=>b.battleEventEffectiveVp)).toEqual([2,4]);
    const penalties=s.abilityRuntime!.events.filter(e=>e.abilityId==='sc-mozart-2.dies-irae'&&e.resource==='victory_points');
    expect(penalties.map(e=>[e.playerId,e.delta])).toEqual([['p1',-2],['p3',-4]]);
    for(const viewer of ['p1','p2','spectator:mozart']) expect(JSON.stringify(session.projectToClientState(viewer))).not.toContain('battleEventEffectiveVp');
  });
  it('workshop construction rewards actual controller only while active',()=>{
    const s=fixture();
    s.round.activePhase='advance';
    const p=s.players[0]!;
    const before={mana:p.mana,vp:p.vp};
    processAbilityEvent(s,{id:'mozart-other-deploy',type:'after_player_deployed_to_location',playerId:'p2',locationId:'magic_workshop'});
    expect([s.players[0]!.mana,s.players[0]!.vp]).toEqual([before.mana,before.vp]);
    processAbilityEvent(s,{id:'mozart-own-deploy',type:'after_player_deployed_to_location',playerId:'p1',locationId:'magic_workshop'});
    expect([s.players[0]!.mana,s.players[0]!.vp]).toEqual([before.mana+1,before.vp+2]);
    processAbilityEvent(s,{id:'mozart-own-deploy',type:'after_player_deployed_to_location',playerId:'p1',locationId:'magic_workshop'});
    expect([s.players[0]!.mana,s.players[0]!.vp]).toEqual([before.mana+1,before.vp+2]);
    s.abilityRuntime!.cardState[native(3)]!.active=false;
    processAbilityEvent(s,{id:'mozart-inactive-deploy',type:'after_player_deployed_to_location',playerId:'p1',locationId:'magic_workshop'});
    expect([s.players[0]!.mana,s.players[0]!.vp]).toEqual([before.mana+1,before.vp+2]);
  });
});
