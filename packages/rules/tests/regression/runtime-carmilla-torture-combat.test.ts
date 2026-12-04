import { describe,expect,it } from 'vitest';
import original from '../fixtures/carmilla-torture-combat-source.json';
import { MatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns,projectAbilityState,resolveEffect } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { CardInstance } from '../../src/schema/card';

const cid='servant.carmilla.skill.sc-carmilla-2', aid=cid+'.activate-opponent-dark-attack', source='native-carmilla-s2';
const basicDef='fixture.carmilla.dark-basic', skillDef='fixture.carmilla.dark-nonbasic';
const basicId='native-p2-'+basicDef, skillId='native-p2-'+skillDef;
const opts={humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3'] as string[],restorePackKind:'trusted_authoring_fixture',persistenceSecret:'carmilla-combat-test-key'} as const;
const playTiming={phase:'action',window:'controller_play_card_window'};
const attack=(def:string,cardType:string,abilities:unknown[]=[])=>({id:def,name:def,cardType,playTiming,cardFace:{typeLabel:'力量',attributes:['力量'],cost:0,basePower:2},abilities});
const put=(instanceId:string,definitionId:string,ownerPlayerId:string,zone:CardInstance['zone']):CardInstance=>({
  instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,
  visibility:zone==='attack_area' ? {scope:'public'}:{scope:'owner_only',ownerPlayerId},
});
function setup(darkId=basicId) {
  const pack=loadAuthoringJson({...original,cards:[...original.cards,attack(basicDef,'basic_attack'),attack(skillDef,'servant_attack',[
    {id:'fixture.carmilla.on-play-only',kind:'forced_trigger',activation:{trigger:'on_card_played',requiresSourceState:'active'},conditions:[],
      targets:[],effects:[{type:'adjust_victory_points',amount:7}],execution:{mode:'automatic'}},
    {id:'fixture.carmilla.action-only',kind:'phase_action',activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},
      conditions:[],targets:[],effects:[{type:'adjust_victory_points',amount:3}],execution:{mode:'automatic'}},
  ])]});
  expect(pack.report).toEqual([]);
  const s=createSeededGameState({activeSeats:[1,2,3]});
  const r=new MatchSession(opts,false); r.state=s;
  s.round.activePhase='action';s.round.prioritySeat=2;
  s.players[0]!.servantCardId='servant.carmilla';
  s.players[0]!.locationId=s.players[1]!.locationId='miyama_town';
  s.players[2]!.locationId='shinto';
  s.cards=[put(source,cid,'p1','attack_area'),put(basicId,basicDef,'p2','hand'),put(skillId,skillDef,'p2','hand'),
    put('off-location',basicDef,'p3','attack_area'),put('own-dark',basicDef,'p1','attack_area'),put('closed-dark',basicDef,'p2','discard')];
  initializeAbilityRuntime(s,pack);
  initializeActionTurns(s);
  s.abilityRuntime!.cardState[source]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  for(const id of ['off-location','own-dark','closed-dark']) {
    s.abilityRuntime!.cardState[id]={active:false,faceDown:true,playedRound:s.round.roundNumber};
    const c=s.cards.find(c=>c.instanceId===id)!;c.visibility={scope:'owner_only',ownerPlayerId:c.ownerPlayerId};
  }
  expect(r.dispatchPlayerAction('p2',{type:'skip_normal_move'}).ok).toBe(true);
  for(const cardInstanceId of [basicId,skillId]) {
    const a=r.dispatchPlayerAction('p2',{type:'stage_attack_card',cardInstanceId,faceDown:cardInstanceId===darkId});
    expect(a.ok,JSON.stringify(a.rejection)).toBe(true);
  }
  expect(r.dispatchPlayerAction('p2',{type:'confirm_staged_attack'}).ok).toBe(true);
  advanceAbilityPhase(s,'battle',s.round.roundNumber);
  s.round.prioritySeat=1;
  return r;
}
const restore=(r:MatchSession)=>restoreMatchSession(r.serializeSession(),opts);
const begin=(r:MatchSession,actor='p1')=>r.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:source,abilityId:aid});
const slot=(r:MatchSession,id:string)=>'hidden-field-'+r.state.cards.findIndex(c=>c.instanceId===id);
const witnesses=(r:MatchSession)=>r.state.abilityRuntime!.events.filter(e=>e.type==='carmilla_torture_combat_resolved');
const getCard=(r:MatchSession,id:string)=>r.state.cards.find(c=>c.instanceId===id)!;
function choose(r:MatchSession,ids:string[],actor='p1'){
  return r.dispatchPlayerAction(actor,{type:'choose_target',decisionId:r.state.abilityRuntime!.pendingDecision!.id,selectedIds:ids});
}
describe('Carmilla S2 committed opposite dark slot activation',()=>{
  it('withholds both physical attack identities, activates the exact basic and restores original ownership at round end',()=>{
    let r=setup();
    expect(begin(r,'p2').ok).toBe(false);
    expect(begin(r).ok).toBe(true);
    const choices=r.state.abilityRuntime!.pendingDecision!.candidates;
    expect(choices).toEqual([slot(r,basicId)]);
    for(const actor of ['p1','p3','spectator']){
      const view=JSON.stringify(projectAbilityState(r.state,actor));
      expect(view).not.toContain(basicId);
      const opaque=projectAbilityState(r.state,actor).cards.find(c=>c.instanceId===slot(r,basicId));
      expect(opaque).toBeDefined(); expect(opaque?.definitionId).toBeUndefined();
    }
    expect(witnesses(r)).toEqual([]);
    r=restore(r);
    const before=r.getState();
    expect(choose(r,[slot(r,basicId)],'p2').ok).toBe(false);
    expect(choose(r,[basicId]).ok).toBe(false);
    expect(choose(r,[slot(r,'off-location')]).ok).toBe(false);
    expect(choose(r,[slot(r,'own-dark')]).ok).toBe(false);
    expect(choose(r,[slot(r,'closed-dark')]).ok).toBe(false);
    expect(r.getState()).toEqual(before);
    expect(choose(r,[slot(r,basicId)]).ok).toBe(true);
    expect(getCard(r,basicId)).toMatchObject({controllerPlayerId:'p1',ownerPlayerId:'p2',zone:'attack_area',visibility:{scope:'public'}});
    expect(r.state.abilityRuntime!.cardState[basicId]).toMatchObject({active:true,faceDown:false});
    expect(r.state.abilityRuntime!.cardState[basicId]?.facedownActivatedInCombatRound).toBeUndefined();
    expect(witnesses(r)).toEqual([{type:'carmilla_torture_combat_resolved',playerId:'p1',sourceCardId:source,abilityId:aid,cardInstanceId:basicId,
      details:{round:String(r.state.round.roundNumber),affectedControllerId:'p2'}}]);
    expect(JSON.stringify(projectAbilityState(r.state,'p3'))).toContain(basicDef);
    r=restore(r);
    expect(getCard(r,basicId).controllerPlayerId).toBe('p1');
    expect(begin(r).ok).toBe(false);
    advanceAbilityPhase(r.state,'round_end');
    r=restore(r);
    expect(getCard(r,basicId)).toMatchObject({controllerPlayerId:'p2',ownerPlayerId:'p2'});
    expect(witnesses(r)).toHaveLength(1);
  });
  it('activates a nonbasic without transferring or replaying on-play and grants no action-phase-in-combat permission',()=>{
    let r=setup(skillId);
    expect(JSON.stringify(projectAbilityState(r.state,'p1'))).not.toContain(skillId);
    const vp=r.state.players[1]!.vp;
    expect(begin(r).ok).toBe(true);
    expect(choose(r,[slot(r,skillId)]).ok).toBe(true);
    expect(getCard(r,skillId)).toMatchObject({controllerPlayerId:'p2',ownerPlayerId:'p2',zone:'attack_area',visibility:{scope:'public'}});
    expect(r.state.players[1]!.vp).toBe(vp);
    expect(r.state.abilityRuntime!.cardState[skillId]?.facedownActionUsesInCombat).toBeUndefined();
    expect(witnesses(r)[0]?.details?.affectedControllerId).toBe('p2');
    expect(witnesses(r)[0]?.cardInstanceId).toBe(skillId);
    r=restore(r);
    r.state.round.prioritySeat=2;
    expect(r.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:skillId,abilityId:'fixture.carmilla.action-only'}).ok).toBe(false);
  });
  it('does not mistake a natively closed face-up attack still in its slot for a genuine dark play',()=>{
    const r=setup();
    expect(r.state.abilityRuntime!.cardState[skillId]?.active).toBe(true);
    resolveEffect(r.state,{controllerId:'p2',sourceCardId:skillId,abilityId:'fixture.carmilla.action-only',variables:{},selections:{}},
      {type:'close_cards',selection:'all',cardIds:[skillDef]});
    expect(getCard(r,skillId).zone).toBe('attack_area');
    expect(r.state.abilityRuntime!.cardState[skillId]).toMatchObject({active:false,faceDown:true});
    expect(begin(r).ok).toBe(true);
    expect(r.state.abilityRuntime!.pendingDecision!.candidates).toEqual([slot(r,basicId)]);
    expect(choose(r,[slot(r,skillId)]).ok).toBe(false);
    expect(witnesses(r)).toEqual([]);
  });
  it('can decline without revealing, and is unavailable for wrong phase / no engaged opponent / inactive source',()=>{
    let r=setup();
    expect(begin(r).ok).toBe(true);
    expect(choose(r,[]).ok).toBe(true);
    expect(witnesses(r)).toEqual([]);
    expect(getCard(r,basicId).visibility.scope).toBe('owner_only');
    expect(r.state.abilityRuntime!.cardState[basicId]?.faceDown).toBe(true);
    r=restore(r);
    r.state.players[1]!.locationId='shinto';
    expect(begin(r).ok).toBe(false);
    r.state.players[1]!.locationId='miyama_town';
    r.state.abilityRuntime!.cardState[source]!.active=false;
    expect(begin(r).ok).toBe(false);
    r.state.abilityRuntime!.cardState[source]!.active=true;
    r.state.round.activePhase='action';
    expect(begin(r).ok).toBe(false);
    expect(witnesses(r)).toEqual([]);
  });
});
