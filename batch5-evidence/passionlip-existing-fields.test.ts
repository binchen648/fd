import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';

it.each([false,true])('Passionlip retains its trait and only transforms a distinct later placement; simultaneous=%s',simultaneous=>{
 const raw=JSON.parse(readFileSync(new URL('./servant.passionlip.partial.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 const basic=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards['card.cardb1'];
 pack.cards[basic.id]=basic;
 const s=createSeededGameState({activeSeats:[1,2]});
 s.cards=[];s.round.activePhase='action';s.round.prioritySeat=1;
 s.players[0]!.servantCardId='servant.passionlip';s.players[0]!.locationId=s.players[1]!.locationId='shinto';
 rules.initializeAbilityRuntime(s,pack);
 for(const [id,def] of [['trait','servant.passionlip.skill.sc-passionlip-1'],['target',basic.id]]){
   s.cards.push({instanceId:id,definitionId:def,zone:'attack_area',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'public'}});
   s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 const played=(instanceId:string,cardType:string)=>({instanceId,controllerId:'p1',faceDown:false,cardType});
 rules.processAbilityEvent(s,{id:'passionlip-place',type:'on_card_played',sourceCardId:'target',playerId:'p1',playedCards:[
   played('target','basic_attack'),...(simultaneous?[played('trait','servant_skill')]:[])
 ]});
 const response=rules.getLegalActions(s,'p1').find(a=>a.type==='resolve_response'&&a.cardInstanceId==='trait');
 expect(!!response).toBe(!simultaneous);
 if(!response)return;
 expect(rules.dispatchAbilityCommand(s,'p1',response).rejection).toBeUndefined();
 const choice=s.abilityRuntime!.pendingDecision!;
 expect(choice.candidates).toEqual(['力量','迅捷','魔术']);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:choice.id,selectedIds:['迅捷','魔术']}).rejection).toBeUndefined();
 expect(rules.getEffectiveCardAttributes(s,'target')).toEqual(['迅捷','魔术']);
 expect(s.cards.find(c=>c.instanceId==='trait')?.zone).toBe('skill');
});


it.each([false,true])('Masochistic Constitution only gives total power next round after reversed Combat activation: %s',reversed=>{
 const raw=JSON.parse(readFileSync(new URL('./servant.passionlip.partial.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2]});
 const c={instanceId:'constitution',definitionId:'servant.passionlip.skill.sc-passionlip-2',zone:'attack_area' as const,
  ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'public' as const}};
 const r=s.round.roundNumber;
 s.cards=[c];s.round.activePhase='action';s.round.prioritySeat=1;
 s.players[0]!.servantCardId='servant.passionlip';s.players[0]!.locationId=s.players[1]!.locationId='shinto';
 rules.initializeAbilityRuntime(s,pack);
 s.abilityRuntime!.cardState.constitution={active:true,faceDown:false,reversed,playedRound:r};
 const cmd={type:'activate_ability' as const,cardInstanceId:'constitution',abilityId:'sc-passionlip-2.masochistic-constitution'};
 expect(rules.getLegalActions(s,'p1')).not.toContainEqual(cmd);
 rules.advanceAbilityPhase(s,'battle',r);
 const base=rules.projectCurrentPlayerPowers(s,['p1']).p1;
 expect(base).toBeDefined();
 expect(rules.getLegalActions(s,'p1').some(a=>a.type===cmd.type&&a.cardInstanceId===cmd.cardInstanceId&&a.abilityId===cmd.abilityId)).toBe(true);
 expect(rules.dispatchAbilityCommand(s,'p1',cmd).ok).toBe(true);
 expect(rules.projectCurrentPlayerPowers(s,['p1']).p1).toBe(base);
 expect(rules.dispatchAbilityCommand(s,'p1',cmd).ok).toBe(false);
 s.cards[0]!.zone='skill';s.abilityRuntime!.cardState.constitution!.active=false;
 rules.advanceAbilityPhase(s,'battle',r+1);
 expect(rules.projectCurrentPlayerPowers(s,['p1']).p1).toBe(reversed?3:0);
 rules.advanceAbilityPhase(s,'battle',r+2);
 expect(rules.projectCurrentPlayerPowers(s,['p1']).p1).toBe(0);
});
it('counts qualifying opposing attacks, not players, ties, facedown cards or remote attacks',()=>{
 const raw=JSON.parse(readFileSync(new URL('./servant.passionlip.partial.json',import.meta.url),'utf8')),pack=rules.loadAuthoringJson(raw);
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards;
 for(const k of ['card.cardb3','card.cardb4','card.cardb5'])pack.cards[k]=lib[k];
 const s=createSeededGameState({activeSeats:[1,2,3]});s.cards=[];s.round.activePhase='battle';s.round.prioritySeat=1;
 s.players[0].servantCardId='servant.passionlip';s.players[0].locationId=s.players[1].locationId='shinto';s.players[2].locationId='miyama_town';rules.initializeAbilityRuntime(s,pack);
 for(const [id,def,owner] of [['constitution',raw.cards[1].id,'p1'],['equal','card.cardb3','p2'],['high','card.cardb4','p2'],['higher','card.cardb5','p2'],['hidden','card.cardb5','p2'],['remote','card.cardb5','p3']]){
  s.cards.push({instanceId:id,definitionId:def,ownerPlayerId:owner,controllerPlayerId:owner,zone:'attack_area',visibility:{scope:'public'}});
  s.abilityRuntime!.cardState[id]={active:true,faceDown:id==='hidden',playedRound:s.round.roundNumber};
 }
 const before=s.players[0].vp;
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'constitution',abilityId:'sc-passionlip-2.masochistic-constitution'}).rejection).toBeUndefined();
 expect(s.players[0].vp-before).toBe(2);
});
