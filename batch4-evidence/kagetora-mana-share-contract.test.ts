import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {unspentRulerSealBindings} from '../packages/rules/src/ability/ruler-seal';
import {cardManaCost,dispatchAbilityCommand,initializeAbilityRuntime} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';

const raw=JSON.parse(readFileSync(new URL('./kagetora-biten.partial.json',import.meta.url),'utf8'));
const ability={
 id:'fixture.share-deduct',kind:'phase_action',printedClause:'Proof only: deduct the rounded one-third from a separate target',
 activation:{phase:'action',opens:'controller_action_window'},
 targets:[{id:'payer',type:'player',count:{min:1,max:1},constraints:[{type:'not_controller'}]}],
 effects:[{type:'adjust_mana',targetRef:'payer',amount:{op:'multiply',args:[-1,
  {op:'ceil',args:[{op:'divide',args:[5,3]}]}]}}],
 execution:{mode:'automatic',allowedOperations:[]},
};
const attack={id:'fixture.share-attack',name:'5-mana attack',cardType:'basic_attack',
 cardFace:{cost:5,basePower:4,attributes:['力量']},playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[]};
const fixture=(a:unknown=ability)=>loadAuthoringJson({...raw,cards:[...raw.cards,attack,{
 id:'fixture.share-deduct-card',name:'separate deduction probe',cardType:'servant_skill',
 cardFace:{cost:0,basePower:0,attributes:[]},playTiming:{mode:'ability_only'},abilities:[a],
}]});

it('a Ruler bound-player constraint remains reserved to the exact seal-use route',()=>{
 expect(fixture().report).toEqual([]);
 const trial=structuredClone(ability);
 trial.targets[0]!.constraints.push({type:'bound_by_controller_ruler_seal'});
 expect(fixture(trial).report).toContainEqual(expect.objectContaining({path:'rulerSeal.gateway'}));
});

it('native target deduction and ceil/divide work, but do not count toward the attack payment',()=>{
 const s=createSeededGameState({activeSeats:[1,2,3,4]});
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.modeState={};
 s.players[0]!.mana=3;s.players[1]!.mana=8;
 s.cards=[
  {instanceId:'deduct',definitionId:'fixture.share-deduct-card',zone:'skill',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
  {instanceId:'attack',definitionId:attack.id,zone:'hand',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
 ];
 initializeAbilityRuntime(s,fixture());
 const start=dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'deduct',abilityId:ability.id});
 expect(start.ok,JSON.stringify(start)).toBe(true);
 const d=s.abilityRuntime!.pendingDecision!;
 const choice=dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']});
 expect(choice.ok,JSON.stringify(choice)).toBe(true);
 expect(s.players[1]!.mana).toBe(6);
 expect(s.players[0]!.mana).toBe(3);
 expect(cardManaCost(s,'attack')).toBe(5);
 const play=dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:'attack'});
 expect(play.ok).toBe(false);
 expect(play.rejection?.code).toBe('insufficient_mana');
 expect(s.cards.find(card=>card.instanceId==='attack')?.zone).toBe('hand');
 expect(s.players[1]!.mana).toBe(6);
});

it('lookup can distinguish an unspent seal from this grantor, an unrelated seal, and a spent seal',()=>{
 const s=createSeededGameState({activeSeats:[1,2,3,4]});
 initializeAbilityRuntime(s,fixture());
 const grant='sc-kagetora-1.grant-ruler-seal';
 s.abilityRuntime!.rulerSealBindings=[
  {id:'ours',issuerPlayerId:'p2',boundPlayerId:'p1',sourceCardId:'our-skill',abilityId:grant,grantedRound:1,spent:false},
  {id:'theirs',issuerPlayerId:'p3',boundPlayerId:'p4',sourceCardId:'other-skill',abilityId:grant,grantedRound:1,spent:false},
  {id:'spent',issuerPlayerId:'p4',boundPlayerId:'p1',sourceCardId:'our-skill',abilityId:grant,grantedRound:1,spent:true,spentRound:1},
  {id:'legacy',issuerPlayerId:'p3',boundPlayerId:'p1',sourceCardId:'older-grant',abilityId:'legacy-grant',grantedRound:1,spent:false},
 ];
 expect(['p2','p3','p4'].map(id=>unspentRulerSealBindings(s,id,'p1',true).map(binding=>binding.id)))
  .toEqual([['ours'],[],[]]);
});
