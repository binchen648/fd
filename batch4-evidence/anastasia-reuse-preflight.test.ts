import { expect, it } from 'vitest';
import { createMatchSession } from '../packages/rules/src/match-session';
import { calculateCardPower } from '../packages/rules/src/ability/interpreter';
import { getEffectiveCardAttributes } from '../packages/rules/src/ability/card-instance-state';
import { getTotalPowerBreakdowns } from '../packages/rules/src/core/combat-resolver';
import type { RuleNode } from '../packages/rules/src/ability/types';

function board() {
  const {state:s}=createMatchSession({seed:20261207,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
  s.round={roundNumber:3,activePhase:'battle',prioritySeat:1};
  s.players.forEach((p,i)=>{p.locationId=i<2?'shinto':'miyama_town';});
  const rt=s.abilityRuntime!;
  rt.ongoingEffects=[];
  const add=(instanceId:string,definitionId:string,ownerPlayerId:string)=>{
    s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone:'attack_area',visibility:{scope:'public'}});
    rt.cardState[instanceId]={playedRound:3,active:true,faceDown:false};
  };
  add('magic','card.carda1','p1'); add('agility','card.cardq1','p1');
  add('npc-owner','basic.luck','p2');
  const ongoing=(owner:string,source:string,id:string,definitions:RuleNode[])=>{
    rt.ongoingEffects.push({id,sourceCardId:source,abilityId:id,controllerId:owner,starts:'immediate',duration:'this_round',
      startRound:3,expiresAtRound:4,cleanup:'',sourceMustRemainActive:false,publicZones:[],
      ruleModifiers:definitions.map(definition=>({sourceCardId:source,controllerId:owner,definition}))});
  };
  const power=(id:string)=>calculateCardPower(s,id).value;
  const totals=(value:number)=>getTotalPowerBreakdowns(s,{playerId:'p1',totalPower:value} as Parameters<typeof getTotalPowerBreakdowns>[1]).map(line=>line.value);
  return {s,rt,ongoing,power,totals};
}

it('proves broad opponent immunity fails to preserve opponent bonuses and unrelated attack reductions',()=>{
  const {ongoing,power,totals}=board();
  const front=[power('magic'),power('agility')];
  const modifier=(rule:string,value:number,operation='add')=>({rule,operation,value,scope:{
    subject:'opponents_at_same_battlefield',...(rule==='attack.currentPower'?{object:'attack_card'}:{})
  }});
  ongoing('p2','npc-owner','hostile-bonus',[modifier('attack.currentPower',3),modifier('battle.totalPower',3)]);
  ongoing('p2','npc-owner','hostile-reduction',[modifier('attack.currentPower',-2),modifier('battle.totalPower',-2)]);
  expect([power('magic'),power('agility')]).toEqual(front.map(x=>x!+1));
  expect(totals(10)).toEqual([3,-2]);
  ongoing('p1','magic','overbroad-immunity',[{rule:'opponent_ability_effects',operation:'ignore',scope:{subject:'controller'}}]);
  expect([power('magic'),power('agility')]).toEqual(front);
  expect(totals(10)).toEqual([]);
  // The printed protection must instead yield Magic +3, Agility +1, aggregate +3.
});

it('proves legacy attribute transforms cannot express retaining only the existing Special or NP attributes',()=>{
  const {s,rt,ongoing}=board();
  rt.cardState['npc-owner']!.attributeOverrides=['特殊','宝具','魔术'];
  const filter={rule:'card.attributes',operation:'remove',attributes:['魔术'],scope:{object:'source_card'}};
  ongoing('p2','npc-owner','unsupported-removal-control',[filter]);
  expect(getEffectiveCardAttributes(s,'npc-owner')).toEqual(['特殊','宝具','魔术']);
  // A fixed replacement makes a plain Magic attack gain Special and NP instead of losing Magic only.
  rt.cardState.magic!.attributeOverrides=['特殊','宝具'];
  expect(getEffectiveCardAttributes(s,'magic')).toEqual(['特殊','宝具']);
  expect(rt.pack.cards['card.carda1']!.cardFace.attributes).toEqual(['魔术']);
});
