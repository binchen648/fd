
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {createMatchSession} from '../packages/rules/src/match-session';
const id='servant.saber.skill.sc-saber-2',wind='sc-saber-2.invisible-air';
const archive=JSON.parse(readFileSync('batch3-evidence/saber-source-bound.json','utf8'));
it.each([false,true])('charges Wind King according to authoritative prior reveal=%s and zeros only enemy Strength',revealed=>{
 const original=archive.cards.find((c:{id:string})=>c.id===id);
 const loaded=rules.loadAuthoringJson({...archive,cards:[original]});
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 s.players[0]!.servantCardId='servant.saber';
 for(const p of s.players){p.mana=12;p.locationId=p.id==='p3'?'miyama_town':'shinto';}
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 for(const [instanceId,definitionId,zone,ownerPlayerId] of [
  ['wind',id,'skill','p1'],['pair','card.cardb1','hand','p1'],['force','card.cardb2','attack_area','p2'],
  ['magic','card.carda2','attack_area','p2'],['remote','card.cardb2','attack_area','p3'],
 ] as const)s.cards.push({instanceId,definitionId,zone,ownerPlayerId,controllerPlayerId:ownerPlayerId,
 visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
 delete s.abilityRuntime;rules.initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});rules.initializeActionTurns(s);
 if(revealed)s.abilityRuntime!.revealedServants.push('p1');
 for(const key of ['force','magic','remote'])s.abilityRuntime!.cardState[key]={active:true,faceDown:false,playedRound:1};
 const send=(a:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=m.dispatchPlayerAction('p1',a);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
 const expected=revealed?4:2,pair=rules.cardManaCost(s,'pair');
 expect(rules.cardManaCost(s,'wind')).toBe(expected);
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:'wind'});
 send({type:'stage_attack_card',cardInstanceId:'pair'});send({type:'confirm_staged_attack'});
 expect(m.state.players[0]!.mana).toBe(12-expected-pair);
 rules.advanceAbilityPhase(m.state,'battle');m.state.round.prioritySeat=1;
 const ids=['pair','force','magic','remote'];
 const base=ids.map(i=>rules.calculateCardPower(m.state,i).value);
 send({type:'activate_ability',cardInstanceId:'wind',abilityId:wind});
 expect(ids.map(i=>rules.calculateCardPower(m.state,i).value)).toEqual([base[0],0,base[2],base[3]]);
});

it('admits the lifecycle-free quote only for the exact printed Wind King cost',()=>{
 const original=archive.cards.find((c:{id:string})=>c.id===id);
 const other=structuredClone(original);
 // Preserve a plausible shape but misbind the source.
 other.id='servant.saber.skill.fixture-other';
 const changed=structuredClone(original);
 changed.abilities.find((a:{id:string})=>a.id==='sc-saber-2.hidden-cost').ruleModifiers[0].value=-3;
 for(const card of [other,changed]){
  expect(rules.loadAuthoringJson({...archive,cards:[card]}).report).toEqual(
   expect.arrayContaining([expect.objectContaining({reason:'Unsupported exact Saber hidden cost contract'})]));
 }
});
