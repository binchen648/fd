
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,dispatchAbilityCommand,getLegalActions,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
const def='servant.izou.skill.sc-izou-3', aid='sc-izou-3.presence-concealment';
const source='b5-izou';
function setup(){
 const raw=JSON.parse(readFileSync(new URL('./servant.izou.partial.json',import.meta.url),'utf8'));
 const pack=loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.cards=[];s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='battle';s.round.prioritySeat=1;
 for(const p of s.players.slice(0,3)) p.locationId='shinto';
 initializeAbilityRuntime(s,pack);
 s.cards.push({instanceId:source,definitionId:def,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState[source]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 return s;
}
const fight=(s:ReturnType<typeof setup>,powers:number[])=>resolveBattlefield(s,{battlefieldId:'shinto',
 participants:powers.map((totalPower,i)=>({playerId:'p'+(i+1),totalPower}))}).nextState;
it.each([true,false])('the actual Izou class card handles tied leaders before scoring; activate=%s',(activate)=>{
 const first=fight(setup(),[5,10,10]);
 expect(first.battleResults).toHaveLength(0);
 const action=getLegalActions(first,'p1').find(a=>activate?a.type==='resolve_response'&&a.abilityId===aid&&a.cardInstanceId===source:a.type==='decline_this_window');
 expect(action).toBeDefined();
 expect(dispatchAbilityCommand(first,'p1',action!).ok).toBe(true);
 const after=fight(first,[5,10,10]);
 expect(after.battleResults[0]?.winnerPlayerIds).toEqual(activate?['p1']:['p2','p3']);
});
it.each([[6,11], [5,8,11], [10,5,10]])('does not offer assassination without three players or strict-second standing: %j', (...powers)=>{
 const out=fight(setup(),powers);
 expect(getLegalActions(out,'p1').some(a=>a.type==='resolve_response'&&a.abilityId===aid)).toBe(false);
});

it('keeps the printed Noble Phantasm and reveals only on a committed play',()=>{
 const s=setup();
 s.cards=[];s.round.activePhase='action';s.players[0]!.mana=12;
 const pack=s.abilityRuntime!.pack;
 const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 pack.cards['card.cardb1']=library.rules.cards['card.cardb1'];
 const raw=JSON.parse(readFileSync(new URL('./servant.izou.partial.json',import.meta.url),'utf8'));
 const npId=raw.cards.find((c:{id:string})=>c.id.endsWith('sc-izou-1')).id;
 expect(pack.cards[npId]!.cardFace).toMatchObject({cost:1,basePower:2});
 s.cards.push({instanceId:'np',definitionId:npId,zone:'skill',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
  {instanceId:'hand',definitionId:'card.cardb1',zone:'hand',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 initializeActionTurns(s);
 const command=(a:Parameters<typeof dispatchAbilityCommand>[2])=>expect(dispatchAbilityCommand(s,'p1',a).rejection).toBeUndefined();
 command({type:'skip_normal_move'});
 command({type:'stage_attack_card',cardInstanceId:'np'});
 command({type:'stage_attack_card',cardInstanceId:'hand'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 command({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
});
import {advanceAbilityPhase,calculateCardPower} from '../packages/rules/src/ability/interpreter';
it('End Sword records settlement-time power of that instance, rejects consecutive basic names, and spends only on real replay',()=>{
 let s=setup();s.cards=[];s.players[0].servantCardId='servant.izou';s.players[0].mana=12;s.players[2].locationId='miyama_town';
 const defs=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards;for(const k of ['card.cardq1','card.cardq2','card.cardb1'])s.abilityRuntime!.pack.cards[k]=defs[k];
 for(const [id,k,who] of [['sword','servant.izou.skill.sc-izou-1','p1'],['q','card.cardq1','p2'],['q2','card.cardq2','p1'],['remote','card.cardq1','p3']]){
  s.cards.push({instanceId:id,definitionId:k,ownerPlayerId:who,controllerPlayerId:who,zone:'attack_area',visibility:{scope:'public'}});
  s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 const cmd=(x:Parameters<typeof dispatchAbilityCommand>[2])=>expect(dispatchAbilityCommand(s,'p1',x).rejection).toBeUndefined(),arm={type:'activate_ability' as const,cardInstanceId:'sword',abilityId:'sc-izou-1.remember'};
 cmd(arm);let d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).not.toContain('remote');cmd({type:'choose_target',decisionId:d.id,selectedIds:['q']});
 (s.cards.find(c=>c.instanceId==='q') as unknown as {powerModifiers:unknown[]}).powerModifiers=[{kind:'add',value:4}];
 s=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState;
 const target=s.cards.find(c=>c.instanceId==='sword')!;target.zone='skill';advanceAbilityPhase(s,'action',s.round.roundNumber+1);s.round.prioritySeat=1;initializeActionTurns(s);
 s.cards.push({instanceId:'partner',definitionId:'card.cardb1',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 cmd({type:'skip_normal_move'});cmd({type:'stage_attack_card',cardInstanceId:'sword'});expect(calculateCardPower(s,'sword').value).toBe(2);
 cmd({type:'stage_attack_card',cardInstanceId:'partner'});cmd({type:'confirm_staged_attack'});expect(calculateCardPower(s,'sword').value).toBe(8);
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;for(const id of ['q','q2']){s.cards.find(c=>c.instanceId===id)!.zone='attack_area';s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};}
 cmd(arm);d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).not.toContain('q');expect(d.candidates).not.toContain('q2');expect(d.candidates).toContain('sword');
});
it.each(['play','decline','defeat','immune'])('Man Slayer responds to real opponent departure after locations separate: %s',route=>{
 const s=setup();s.round.activePhase='action';s.round.prioritySeat=2;s.players[0].servantCardId='servant.izou';s.players[1].mana=18;s.players[1].vp=8;s.players[0].mana=8;s.cards=[];
 s.cards.push({instanceId:'slayer',definitionId:'servant.izou.skill.sc-izou-2',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards;s.abilityRuntime!.pack.cards['card.cardq4']=lib['card.cardq4'];
 s.cards.push({instanceId:'offer',definitionId:'card.cardq4',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 initializeActionTurns(s);s.round.prioritySeat=2;
 if(route==='immune')s.abilityRuntime!.effectDefeatImmunityRoundByPlayer={p2:s.round.roundNumber};
 s.abilityRuntime!.pack.cards['card.x-divine-core']=lib['card.x-divine-core'];s.cards.push({instanceId:'dash',definitionId:'card.x-divine-core',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'attack_area',visibility:{scope:'public'}});s.abilityRuntime!.cardState.dash={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const move={type:'activate_ability' as const,cardInstanceId:'dash',abilityId:'divine-core.dash'};expect(dispatchAbilityCommand(s,'p2',move).rejection).toBeUndefined();
 const md=s.abilityRuntime!.pendingDecision!;expect(dispatchAbilityCommand(s,'p2',{type:'choose_target',decisionId:md.id,selectedIds:[md.candidates[0]!]}).rejection).toBeUndefined();expect(s.players[1].locationId).not.toBe(s.players[0].locationId);
 const choose=(ids:string[])=>dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:ids});
 expect(s.abilityRuntime!.pendingDecision?.candidates).toContain('offer');expect(getLegalActions(s,'p2')).toEqual([]);
 if(route==='play'){expect(choose(['offer']).rejection).toBeUndefined();expect(s.players[0].mana).toBe(7);expect(s.cards.find(c=>c.instanceId==='offer')?.zone).toBe('attack_area');expect(s.players[1].vp).toBe(8);}
 else{expect(choose([]).rejection).toBeUndefined();expect(choose([route==='decline'?'decline':'defeat']).rejection).toBeUndefined();expect(s.players[1].vp).toBe(route==='decline'?8:5);}
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();expect((s.abilityRuntime!.effectDefeats??[]).flatMap(f=>f.targetPlayerIds)).toEqual(route==='defeat'?['p2']:[]);
});
it('executioner charges both tied assassination targets including an immune target, only once',()=>{
 let s=setup();s.players[0].servantCardId='servant.izou';s.players[1].vp=s.players[2].vp=10;s.cards.push({instanceId:'slayer',definitionId:'servant.izou.skill.sc-izou-2',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 s.abilityRuntime!.effectDefeatImmunityRoundByPlayer={p3:s.round.roundNumber};s=fight(s,[5,10,10]);const action=getLegalActions(s,'p1').find(a=>a.type==='resolve_response'&&a.abilityId===aid)!;
 expect(dispatchAbilityCommand(s,'p1',action).ok).toBe(true);expect(s.players.slice(1,3).map(p=>p.vp)).toEqual([7,7]);expect(dispatchAbilityCommand(s,'p1',action).ok).toBe(false);expect(s.players.slice(1,3).map(p=>p.vp)).toEqual([7,7]);
});
