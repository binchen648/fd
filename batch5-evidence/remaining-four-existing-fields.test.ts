
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
const path=(n:string)=>new URL('./servant.'+n+(['amakusa','spartacus'].includes(n)?'.candidate.json':'.partial.json'),import.meta.url);
const data=(n:string)=>JSON.parse(readFileSync(path(n),'utf8'));
const skill=(n:string,i:number)=>'servant.'+n+'.skill.sc-'+n+'-'+i;
function setup(n:string) {
  const archive=data(n);
  const pack=rules.loadAuthoringJson(archive);
  expect(pack.report).toEqual([]);
  for (const id of ['card.cardb1','card.cardb3','card.cardq1','card.cardq2','card.carda2']) pack.cards[id]=library.rules.cards[id];
  const s=createSeededGameState({activeSeats:[1,2,3,4,5]});
  s.cards=[]; s.round.activePhase='action'; s.round.prioritySeat=1;
  s.players[0]!.mana=18; s.players[0]!.servantCardId='servant.'+n;
  for(const p of s.players.slice(0,5))p.locationId='shinto';
  rules.initializeAbilityRuntime(s,pack);
  return s;
}
type State=ReturnType<typeof setup>;
function add(s:State,id:string,definitionId:string,zone:'skill'|'attack_area'|'hand'|'deck') {
  s.cards.push({instanceId:id,definitionId,zone,ownerPlayerId:'p1',controllerPlayerId:'p1',
    visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:'p1'}});
  if(zone==='attack_area')s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
}
function send(s:State,command:Parameters<typeof rules.dispatchAbilityCommand>[2]) {
  const result=rules.dispatchAbilityCommand(s,'p1',command);
  expect(result.rejection).toBeUndefined();
  return result;
}
it.each([
  ['lishuwen',3,3,5],['ushiwakamaru',1,2,6],['ushiwakamaru',2,3,3],['spartacus',3,4,6],
] as const)('%s skill %i uses the printed cost and reveals the true name only on a committed play',(n,i,cost,power)=>{
  const s=setup(n); const id=skill(n,i);
  add(s,'source',id,'skill');
  add(s,'basic','card.cardb1','hand');
  rules.initializeActionTurns(s);
  send(s,{type:'skip_normal_move'});
  send(s,{type:'stage_attack_card',cardInstanceId:'source'});
  send(s,{type:'stage_attack_card',cardInstanceId:'basic'});
  expect(s.abilityRuntime!.revealedServants).toEqual([]);
  send(s,{type:'confirm_staged_attack'});
  expect(s.abilityRuntime!.cardState.source?.paidManaOnPlay).toBe(cost);
  expect(s.abilityRuntime!.pack.cards[id]!.cardFace.basePower).toBe(power);
  expect(s.abilityRuntime!.revealedServants).toContain('p1');
});
it('Riding draws only from a paired basic play and offers up to three legal low-power hand cards',()=>{
  const s=setup('ushiwakamaru');
  add(s,'riding',skill('ushiwakamaru',3),'skill');
  add(s,'basic','card.cardb1','hand');
  add(s,'drawn','card.cardq1','deck');
  rules.initializeActionTurns(s);
  send(s,{type:'skip_normal_move'});
  send(s,{type:'stage_attack_card',cardInstanceId:'riding'});
  send(s,{type:'stage_attack_card',cardInstanceId:'basic'});
  send(s,{type:'confirm_staged_attack'});
  expect(s.cards.find(c=>c.instanceId==='drawn')?.zone).toBe('hand');
  expect(s.abilityRuntime!.cardState.riding?.paidManaOnPlay).toBe(3);
  add(s,'too-strong','card.cardb3','hand'); add(s,'eligible','card.cardq2','hand'); add(s,'also','card.carda2','hand');
  send(s,{type:'activate_ability',cardInstanceId:'riding',abilityId:'sc-ushiwakamaru-3.mount-summon'});
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toEqual(expect.arrayContaining(['drawn','eligible','also']));
  expect(d.candidates).not.toContain('too-strong');
  expect(d.max).toBe(3);
  expect(rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['too-strong']}).ok).toBe(false);
  send(s,{type:'choose_target',decisionId:d.id,selectedIds:['drawn','eligible','also']});
  for(const id of ['drawn','eligible','also']) expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('attack_area');
});
it('Amakusa reuses the native Ruler target minimum and three uses cap',()=>{
  const n='amakusa',s=setup(n), def=s.abilityRuntime!.pack.cards[skill(n,3)]!;
  add(s,'ruler',skill(n,3),'attack_area');
  const grant=def.abilities[0]!.id;
  const command={type:'activate_ability' as const,cardInstanceId:'ruler',abilityId:grant};
  const select=(selectedIds:string[])=>rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds});
  send(s,command);expect(select(['p2','p3']).ok).toBe(true);
  rules.advanceAbilityPhase(s,'action',2);send(s,command);
  expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(['p4','p5']);
  expect(select(['p3','p4']).ok).toBe(false);expect(select(['p4','p5']).ok).toBe(true);
  rules.advanceAbilityPhase(s,'action',3);send(s,command);expect(select(['p2','p3']).ok).toBe(true);
  rules.advanceAbilityPhase(s,'action',4);
  expect(rules.dispatchAbilityCommand(s,'p1',command).ok).toBe(false);
  expect(s.abilityRuntime!.rulerSealBindings).toHaveLength(6);
});
it('Spartacus retains the previously approved runtime shape and all four original decks are exact length',()=>{
  const s=setup('spartacus');
  const def=s.abilityRuntime!.pack.cards[skill('spartacus',2)]!;
  expect(def.cardFace).toMatchObject({cost:3,basePower:4});
  expect(def.abilities[0]?.effects).toEqual([{type:'combat_opponent_power_vp_reward'}]);
  for(const n of ['lishuwen','ushiwakamaru','spartacus','amakusa']) expect(data(n).deck).toHaveLength(12);
  const li=data('lishuwen');
  expect(li.class).toBe('Lancer');
  expect(li.cards.map((c:{name:string})=>c.name)).toEqual(['神枪·无二打','登峰造极','圈境']);
});
