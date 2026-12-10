
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
const power='servant.amor.skill.sc-amor-2', ruler='servant.amor.skill.sc-amor-1';
function setup(){
 const pack=rules.loadAuthoringJson(JSON.parse(readFileSync(new URL('./servant.amor.candidate.json',import.meta.url),'utf8')));
 expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2,3,4,5]});s.cards=[];s.round.activePhase='action';s.round.prioritySeat=1;
 s.players[0]!.servantCardId='servant.amor';s.players[0]!.mana=14;
 rules.initializeAbilityRuntime(s,pack);
 for(const p of s.players.slice(0,5))p.locationId='shinto';
 return s;
}
type State=ReturnType<typeof setup>;
function place(s:State,instanceId:string,definitionId:string,zone:'skill'|'attack_area'|'hand'){
 s.cards.push({instanceId,definitionId,zone,ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 if(zone==='attack_area')s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
}
function send(s:State,command:Parameters<typeof rules.dispatchAbilityCommand>[2]){
 const res=rules.dispatchAbilityCommand(s,'p1',command);
 expect(res.rejection,JSON.stringify(res.rejection)).toBeUndefined();
}
it('uses the native Ruler binding three times, selecting only the currently least-bound other players',()=>{
 const s=setup();place(s,'ruler',ruler,'attack_area');
 const grant={type:'activate_ability' as const,cardInstanceId:'ruler',abilityId:'sc-amor-1.ruler-binding'};
 const choose=(...selectedIds:string[])=>rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds});
 send(s,grant);expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(['p2','p3','p4','p5']);
 expect(choose('p1','p2').ok).toBe(false); expect(choose('p2','p3').ok).toBe(true);
 rules.advanceAbilityPhase(s,'action',2);send(s,grant);
 expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(['p4','p5']);
 expect(choose('p2','p4').ok).toBe(false);expect(choose('p4','p5').ok).toBe(true);
 rules.advanceAbilityPhase(s,'action',3);send(s,grant);expect(choose('p2','p4').ok).toBe(true);
 rules.advanceAbilityPhase(s,'action',4);expect(rules.dispatchAbilityCommand(s,'p1',grant).ok).toBe(false);
 expect(s.abilityRuntime!.rulerSealBindings).toHaveLength(6);
});
it('commits the Golden Arrow at printed 5 mana and reveals only when actually played',()=>{
 const s=setup(),library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 s.abilityRuntime!.pack.cards['card.cardb1']=library.rules.cards['card.cardb1'];
 place(s,'np',power,'skill');place(s,'basic','card.cardb1','hand');
 rules.initializeActionTurns(s);
 send(s,{type:'skip_normal_move'});
 send(s,{type:'stage_attack_card',cardInstanceId:'np'});send(s,{type:'stage_attack_card',cardInstanceId:'basic'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 send(s,{type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.pack.cards[power]?.cardFace).toMatchObject({cost:5,basePower:10,attributes:['迅捷','宝具']});
 expect(s.abilityRuntime!.cardState.np?.paidManaOnPlay).toBe(5);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
});
it('keeps granted, spent, and previously used on a specific target distinct across rounds for Golden Arrow',async()=>{
 const {lastRulerUseAgainst,recordActualSealUse}=await import('../packages/rules/src/ability/actual-seal-use');
 const {unspentRulerSealBindings}=await import('../packages/rules/src/ability/ruler-seal');
 const s=setup();place(s,'ruler',ruler,'attack_area');
 send(s,{type:'activate_ability',cardInstanceId:'ruler',abilityId:'sc-amor-1.ruler-binding'});
 send(s,{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['p2','p3']});
 expect(unspentRulerSealBindings(s,'p1','p2')).toHaveLength(1);
 expect(lastRulerUseAgainst(s,'p1','p2')).toBeUndefined();
 recordActualSealUse(s,'p1');recordActualSealUse(s,'p4','p2');
 expect(lastRulerUseAgainst(s,'p1','p2')).toBeUndefined();
 recordActualSealUse(s,'p1','p2');
 const binding=unspentRulerSealBindings(s,'p1','p2')[0]!;
 binding.spent=true;binding.spentRound=s.round.roundNumber;
 rules.advanceAbilityPhase(s,'action',2);
 const loaded=structuredClone(s);
 expect(unspentRulerSealBindings(loaded,'p1','p2')).toHaveLength(0);
 expect(lastRulerUseAgainst(loaded,'p1','p2')).toBe(1);
 expect(lastRulerUseAgainst(loaded,'p1','p3')).toBeUndefined();
 expect(unspentRulerSealBindings(loaded,'p1','p3')).toHaveLength(1);
});
