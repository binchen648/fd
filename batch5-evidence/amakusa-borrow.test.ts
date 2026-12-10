import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {getEffectiveCardAttributes} from '../packages/rules/src/ability/card-instance-state';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';

const raw=()=>JSON.parse(readFileSync(new URL('./servant.amakusa.candidate.json',import.meta.url),'utf8'));
const def='servant.amakusa.skill.sc-amakusa-1', ability='sc-amakusa-1.borrow-deck-top';
function setup(){
  const archive=raw();
  const fixture={id:'basic.borrow-fixture',name:'Borrowable fixture',cardType:'basic_attack',
    cardFace:{cost:10,basePower:4,attributes:['魔术','迅捷']},
    playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],mode:'automatic',
    abilities:[{id:'fixture-action',kind:'phase_action',printedClause:'action',activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},
      conditions:[],targets:[],effects:[{type:'adjust_mana',amount:1}],cost:[],creates:[],ruleModifiers:[],lifecycle:{},responseWindow:{},limit:{},visibility:{},execution:{mode:'automatic',allowedOperations:[]}},
      {id:'fixture-on-play',kind:'forced_trigger',printedClause:'on play',activation:{trigger:'on_card_played'},conditions:[],targets:[],effects:[{type:'adjust_victory_points',amount:5}],
        cost:[],creates:[],ruleModifiers:[],lifecycle:{},responseWindow:{},limit:{},visibility:{},execution:{mode:'automatic',allowedOperations:[]}}],
  } as unknown as ReturnType<typeof rules.loadAuthoringJson>['cards'][string];
  const pack=rules.loadAuthoringJson(archive);
  expect(pack.report).toEqual([]);
  pack.cards[fixture.id]=fixture;
  const s=createSeededGameState({activeSeats:[1,2,3]});
  s.round.activePhase='battle'; s.round.prioritySeat=1;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players.slice(0,3))p.locationId='shinto';
  s.players[0]!.mana=10;s.players[0]!.servantCardId='servant.amakusa';
  s.cards=[{instanceId:'source',definitionId:def,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}},
    ...['top','second','third'].map(instanceId=>({instanceId,definitionId:fixture.id,ownerPlayerId:'p2',controllerPlayerId:'p2',
      zone:'deck' as const,visibility:{scope:'owner_only' as const,ownerPlayerId:'p2'}})),
    {instanceId:'own',definitionId:fixture.id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'deck',visibility:{scope:'owner_only',ownerPlayerId:'p1'}}];
  rules.initializeAbilityRuntime(s,pack);
  s.abilityRuntime!.cardState.source={active:true,faceDown:false,playedRound:s.round.roundNumber};
  return s;
}
const activate=(s:ReturnType<typeof setup>)=>rules.dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'source',abilityId:ability});
function borrow(s:ReturnType<typeof setup>){
  expect(activate(s).ok).toBe(true);
  const d=rules.projectAbilityState(s,'p1').pendingDecision!;
  expect(d.candidates).toEqual(['p2']);
  expect(rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p3']}).ok).toBe(false);
  expect(rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']}).ok).toBe(true);
}
it('borrows the actual opponent deck top, keeps original ownership, pays 3 and does not play it',()=>{
  const s=setup(), vp=s.players[0]!.vp;
  borrow(s);
  expect(s.cards.find(c=>c.instanceId==='top')).toMatchObject({ownerPlayerId:'p2',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
  expect(s.cards.find(c=>c.instanceId==='second')?.zone).toBe('deck');
  expect(s.players[0]!.mana).toBe(7);
  expect(s.players[0]!.vp).toBe(vp);
  expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId==='top')).not.toBe(true);
  expect(getEffectiveCardAttributes(s,'source')).toEqual(['宝具','魔术','迅捷']);
  const action={type:'activate_ability' as const,cardInstanceId:'top',abilityId:'fixture-action'};
  expect(rules.getLegalActions(s,'p1')).toContainEqual(expect.objectContaining(action));
  expect(rules.dispatchAbilityCommand(s,'p2',action).ok).toBe(false);
  expect(rules.dispatchAbilityCommand(s,'p1',action).ok).toBe(true);
  expect(s.players[0]!.mana).toBe(8);
  expect(rules.dispatchAbilityCommand(s,'p1',action).ok).toBe(false);
  borrow(s);
  expect(s.players[0]!.mana).toBe(5);
  expect(activate(s).ok).toBe(false);
  expect(s.cards.find(c=>c.instanceId==='third')?.zone).toBe('deck');
});
it('does not offer the effect below three mana or with no opponent deck',()=>{
  const s=setup();
  s.players[0]!.mana=2;
  expect(activate(s).ok).toBe(false);
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  s.players[0]!.mana=10;
  s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p2');
  expect(activate(s).ok).toBe(false);
  expect(s.players[0]!.mana).toBe(10);
});
it('keeps the lease across signed restore and returns the original cards at battle end',()=>{
  const s=setup();
  borrow(s);borrow(s);
  const config={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'amakusa-loan-test',
    persistenceScope:'batch5-amakusa-borrow',humanPlayerIds:['p1','p2','p3']};
  const match=new MatchSession(config,false);
  match.state=s;
  let restored=restoreMatchSession(match.serializeSession(),config).state;
  expect(restored.abilityRuntime!.amakusaDeckLoans).toHaveLength(2);
  for(let i=0;i<6 && restored.round.activePhase==='battle';i++)restored=rules.stepGameLoop(restored).nextState;
  expect(restored.round.activePhase).toBe('cleanup');
  expect(restored.abilityRuntime!.events.filter(e=>e.type==='borrowed_attack_returned')).toHaveLength(2);
  for(const id of ['top','second'])expect(restored.cards.find(c=>c.instanceId===id)).toMatchObject({ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'discard'});
  expect(restored.abilityRuntime!.amakusaDeckLoans).toBeUndefined();
  expect(getEffectiveCardAttributes(restored,'source')).toEqual(['宝具']);
});
