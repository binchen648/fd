import {readFileSync} from 'node:fs';
import {expect} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {lastRulerUseAgainst} from '../packages/rules/src/ability/actual-seal-use';

export function arrowScene(arrowActive:boolean){
 const source=JSON.parse(readFileSync(new URL('./servant.amor.candidate.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson(source);
 expect(pack.report).toEqual([]);
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 const seal='servant.oberon.skill.sc-oberon-4';
 pack.cards[seal]=structuredClone(lib.rules.cards[seal]);
 const s=createSeededGameState({activeSeats:[1,2,3,4]});
 s.cards=[];s.players[0]!.servantCardId='servant.amor';s.round.activePhase='action';s.round.prioritySeat=1;
 s.players[0]!.locationId='shinto';s.players[1]!.locationId='recon';
 rules.initializeAbilityRuntime(s,pack);
 for(const [id,definitionId] of [['bind','servant.amor.skill.sc-amor-1'],['seal',seal],['arrow','servant.amor.skill.sc-amor-2']] as const){
   const live=id!=='arrow'||arrowActive;
   s.cards.push({instanceId:id,definitionId,zone:live?'attack_area':'skill',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'public'}});
   if(live)s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 const send=(command:Parameters<typeof rules.dispatchAbilityCommand>[2])=>rules.dispatchAbilityCommand(s,'p1',command);
 const choose=(...selectedIds:string[])=>send({type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds});
 const activate=(cardInstanceId:string,abilityId:string)=>send({type:'activate_ability',cardInstanceId,abilityId});
 expect(activate('bind','sc-amor-1.ruler-binding').ok).toBe(true);
 expect(choose('p2','p3').ok).toBe(true);
 expect(lastRulerUseAgainst(s,'p1','p2')).toBeUndefined();
 expect(activate('seal','sc-oberon-4.ruler-seal-use').ok).toBe(true);
 return {s,choose,history:(target:string)=>lastRulerUseAgainst(s,'p1',target)};
}
