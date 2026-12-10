
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,calculateCardPower,initializeAbilityRuntime,dispatchAbilityCommand,getLegalActions,initializeActionTurns,processAbilityEvent,projectAbilityState} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {deriveBattleParticipantsFromState,resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
const def='servant.danzou.skill.sc-danzou-3', aid='sc-danzou-3.presence-concealment';
const source='b5-danzou';
function setup(raw=JSON.parse(readFileSync(new URL('./servant.danzou.candidate.json',import.meta.url),'utf8'))){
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
it.each([true,false])('the actual Danzou class card handles tied leaders before scoring; activate=%s',(activate)=>{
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
 const raw=JSON.parse(readFileSync(new URL('./servant.danzou.candidate.json',import.meta.url),'utf8'));
 const npId=raw.cards.find((c:{id:string})=>c.id.endsWith('sc-danzou-1')).id;
 expect(pack.cards[npId]!.cardFace).toMatchObject({cost:4,basePower:0});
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

it.each([true,false])('reconstruction is only offered after an actual win; win=%s',(win)=>{
 const s=setup();
 s.cards[0]!.definitionId='servant.danzou.skill.sc-danzou-2';
 const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 s.abilityRuntime!.pack.cards['card.cardb1']=library.rules.cards['card.cardb1'];
 s.abilityRuntime!.revealedServants.push('p1');
 for(let i=1;i<=5;i++)s.cards.push({instanceId:'deck'+i,definitionId:'card.cardb1',zone:'deck',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 const sPid='battle-phase:'+s.round.roundNumber,battleId=sPid+':battle:shinto:1',resultId=battleId+':result';
 processAbilityEvent(s,{id:resultId,type:'after_battle_result_determined',battlePhaseResolutionId:sPid,battleId,resultId,battlefieldId:'shinto',locationId:'shinto',battleParticipantIds:['p1','p2'],battleResult:{winners:[win?'p1':'p2'],loserIds:[win?'p2':'p1']}});
 const action=getLegalActions(s,'p1').find(a=>a.type==='resolve_response'&&a.abilityId==='sc-danzou-2.tactical-reconstruction');
 expect(!!action).toBe(win);
 if(action)expect(dispatchAbilityCommand(s,'p1',action).rejection).toBeUndefined();
 expect(s.abilityRuntime!.revealedServants.includes('p1')).toBe(!win);
 expect(s.cards.filter(c=>c.zone==='hand')).toHaveLength(win?4:0);
});

it.each([[0,false],[5,false],[5,true]] as const)('Vacuum Blade publicly discards %s selected own cards only after confirmation; restore=%s',(count,restore)=>{
 let s=setup();
 s.round.activePhase='action';s.players[0]!.mana=12;
 const p=s.abilityRuntime!.pack;
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 for(const id of ['card.cardb1','card.cardb3','card.cardq1'])p.cards[id]=lib.rules.cards[id];
 s.cards=[];
 const add=(id:string,definitionId:string,zone:'skill'|'hand',owner='p1')=>s.cards.push({
  instanceId:id,definitionId,zone,ownerPlayerId:owner,controllerPlayerId:owner,visibility:{scope:'owner_only',ownerPlayerId:owner}
 });
 add('blade','servant.danzou.skill.sc-danzou-1','skill');
 add('played','card.cardb1','hand');
 for(let i=0;i<6;i++)add('hand'+i,i%2?'card.cardq1':'card.cardb3','hand');
 add('opponent','card.cardb1','hand','p2');
 initializeActionTurns(s);
 const command=(a:Parameters<typeof dispatchAbilityCommand>[2])=>expect(dispatchAbilityCommand(s,'p1',a).rejection).toBeUndefined();
 command({type:'skip_normal_move'});
 command({type:'stage_attack_card',cardInstanceId:'blade'});
 command({type:'stage_attack_card',cardInstanceId:'played'});
 command({type:'confirm_staged_attack'});
 const act={type:'activate_ability' as const,cardInstanceId:'blade',abilityId:'sc-danzou-1.vacuum-blade-discard'};
 command(act);
 const ids=['hand0','hand1','hand2','hand3','hand4','hand5'];
 const decision=s.abilityRuntime!.pendingDecision!;
 expect(decision.candidates).toEqual(ids);
 expect(decision.max).toBe(5);
 const absent=(id:string)=>projectAbilityState(s,'p2').cards.find(c=>c.instanceId===id)?.definitionId===undefined;
 expect(ids.every(absent)).toBe(true);
 expect(getLegalActions(s,'p2').some(a=>a.type==='choose_target')).toBe(false);
 expect(projectAbilityState(s,'p2').pendingDecision).toBeUndefined();
 const choice=(selectedIds:string[])=>({type:'choose_target' as const,decisionId:decision.id,selectedIds});
 expect(dispatchAbilityCommand(s,'p1',choice(['opponent'])).ok).toBe(false);
 expect(dispatchAbilityCommand(s,'p1',choice(ids)).ok).toBe(false);
 expect(ids.every(id=>s.cards.some(c=>c.instanceId===id&&c.zone==='hand'))).toBe(true);
 if(restore){
  const config={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'danzou-vacuum-blade-fixture',
   persistenceScope:'batch5-danzou',humanPlayerIds:['p1','p2','p3']};
  const room=new MatchSession(config,false);
  room.state=s;
  s=restoreMatchSession(room.serializeSession(),config).state;
  expect(projectAbilityState(s,'p2').pendingDecision).toBeUndefined();
  expect(projectAbilityState(s,'p1').pendingDecision?.candidates).toEqual(ids);
 }
 const chosen=ids.slice(0,count);
 command(choice(chosen));
 const expected=chosen.reduce((n,id)=>n+Number(lib.rules.cards[s.cards.find(c=>c.instanceId===id)!.definitionId].cardFace.basePower),0);
 expect(s.abilityRuntime!.cardState.blade!.values?.['vacuum.discard-base-power']).toBe(expected);
 for(const id of chosen)expect(projectAbilityState(s,'p2').cards.find(c=>c.instanceId===id)).toMatchObject({
  zone:'discard',publiclyVisible:true,definitionId:expect.any(String)
 });
 expect(ids.slice(count).every(absent)).toBe(true);
 expect(s.cards.find(c=>c.instanceId==='opponent')?.zone).toBe('hand');
 expect(dispatchAbilityCommand(s,'p1',act).ok).toBe(false);
});

it.each([false,true])('Vacuum Blade uses its round-local discard sum against individual live attack power; restore=%s',restore=>{
 let s=setup();
 const round=s.round.roundNumber;
 s.round.activePhase='action';
 s.players[0]!.servantCardId='servant.danzou';
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 for(const id of ['card.cardb1','card.cardb3','card.cardq1','card.carda2'])s.abilityRuntime!.pack.cards[id]=lib.rules.cards[id];
 s.players[3]!.status='active';s.players[3]!.locationId='miyama_town';
 s.cards=[];
 const add=(id:string,definitionId:string,playerId:string,zone:'attack_area'|'hand'|'discard')=>{
  s.cards.push({instanceId:id,definitionId,zone,ownerPlayerId:playerId,controllerPlayerId:playerId,
   visibility:zone==='hand'?{scope:'owner_only',ownerPlayerId:playerId}:{scope:'public'}});
  if(zone==='attack_area')s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:round};
 };
 add('blade','servant.danzou.skill.sc-danzou-1','p1','attack_area');
 add('actual','card.cardb3','p1','hand');
 add('old','card.cardb3','p1','discard');
 add('equal','card.cardb3','p2','attack_area');
 add('extra','card.cardq1','p2','attack_area');
 add('boosted','card.carda2','p3','attack_area');
 add('far','card.cardb1','p4','attack_area');
 const discard={type:'activate_ability' as const,cardInstanceId:'blade',abilityId:'sc-danzou-1.vacuum-blade-discard'};
 const defeat={type:'activate_ability' as const,cardInstanceId:'blade',abilityId:'sc-danzou-1.vacuum-blade-defeat'};
 const send=(a:Parameters<typeof dispatchAbilityCommand>[2])=>expect(dispatchAbilityCommand(s,'p1',a).rejection).toBeUndefined();
 initializeActionTurns(s);
 send({type:'skip_normal_move'});
 expect(dispatchAbilityCommand(s,'p1',defeat).ok).toBe(false);
 send(discard);
 send({type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['actual']});
 expect(s.abilityRuntime!.cardState.blade!.values?.['vacuum.discard-base-power']).toBe(4);
 if(restore){
  const config={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'blade-threshold-test',
   persistenceScope:'batch5-danzou-combat',humanPlayerIds:['p1','p2','p3','p4']};
  const match=new MatchSession(config,false);
  match.state=s;s=restoreMatchSession(match.serializeSession(),config).state;
 }
 s.currentSituationModifiers=[{sourceId:'fixture-magic-buff',targetTag:'魔术',value:2}];
 advanceAbilityPhase(s,'battle',round);
 expect(calculateCardPower(s,'equal').value).toBe(4);
 expect(calculateCardPower(s,'boosted').value).toBe(3);
 expect(deriveBattleParticipantsFromState(s,'shinto',['p3'])[0]?.attackCards?.[0]?.power).toBe(5);
 const next=structuredClone(s);
 advanceAbilityPhase(next,'battle',round+1);
 expect(dispatchAbilityCommand(next,'p1',defeat).ok).toBe(false);
 send(defeat);
 const decision=s.abilityRuntime!.pendingDecision!;
 expect(decision.candidates).toEqual(['p2']);
 const choose=(id:string)=>({type:'choose_target' as const,decisionId:decision.id,selectedIds:[id]});
 expect(dispatchAbilityCommand(s,'p1',choose('p3')).ok).toBe(false);
 expect(dispatchAbilityCommand(s,'p1',choose('p4')).ok).toBe(false);
 send(choose('p2'));
 expect(s.abilityRuntime!.effectDefeats).toContainEqual(expect.objectContaining({round,abilityId:defeat.abilityId,targetPlayerIds:['p2']}));
 const settled=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState;
 expect(settled.battleResults[0]?.winnerPlayerIds).toEqual(['p3']);
 expect(dispatchAbilityCommand(s,'p1',defeat).ok).toBe(false);
});

it('rejects unsupported uses of the discard metric and cross-card or unscoped power checks',()=>{
 const raw=JSON.parse(readFileSync(new URL('./servant.danzou.candidate.json',import.meta.url),'utf8'));
 const loadInvalid=(mutate:(a:any,b:any)=>void)=>{
  const input=structuredClone(raw),card=input.cards.find((c:{id:string})=>c.id.endsWith('sc-danzou-1'));
  const discard=card.abilities.find((a:{id:string})=>a.id.endsWith('vacuum-blade-discard'));
  const combat=card.abilities.find((a:{id:string})=>a.id.endsWith('vacuum-blade-defeat'));
  mutate(discard,combat);
  return loadAuthoringJson(input).report.map(e=>e.reason);
 };
 expect(loadInvalid(a=>{a.effects[0].to.zone='removed_from_game';})).toContain(
  'Base-power sum requires a public move of selected own hand cards to discard');
 expect(loadInvalid((_,b)=>{b.targets[0].constraints[0].id='undeclared';})).toContain(
  'Attack-power threshold requires one stored same-card value on a combat opponent target');
 expect(loadInvalid((_,b)=>{b.targets[0].selector='all_opponents';})).toContain(
  'Attack-power threshold requires one stored same-card value on a combat opponent target');
});


const OC='sc-danzou-2.overclock';
const OC_SOURCE='servant.danzou.skill.sc-danzou-2';
const OC_NP='servant.danzou.skill.sc-danzou-1';
function overclockSetup(mana:number,revealed=false) {
 const s=setup();
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 s.abilityRuntime!.pack.cards['card.cardb1']=lib.rules.cards['card.cardb1'];
 s.cards=[];s.players[0]!.servantCardId='servant.danzou';s.players[0]!.mana=mana;
 s.round.activePhase='action';s.round.prioritySeat=1;
 const add=(id:string,definitionId:string,zone:'hand'|'skill',owner='p1')=>s.cards.push({
  instanceId:id,definitionId,zone,ownerPlayerId:owner,controllerPlayerId:owner,visibility:{scope:'owner_only',ownerPlayerId:owner}
 });
 add('overclock',OC_SOURCE,'skill');add('normal','card.cardb1','hand');
 add('np',OC_NP,'skill');add('class',def,'hand');add('other-player',OC_NP,'skill','p2');add('basic','card.cardb1','hand');
 if(revealed)s.abilityRuntime!.revealedServants.push('p1');
 initializeActionTurns(s);
 const send=(a:Parameters<typeof dispatchAbilityCommand>[2])=>expect(dispatchAbilityCommand(s,'p1',a).rejection).toBeUndefined();
 send({type:'skip_normal_move'});
 send({type:'stage_attack_card',cardInstanceId:'overclock'});
 send({type:'stage_attack_card',cardInstanceId:'normal'});
 send({type:'confirm_staged_attack'});
 expect(s.players[0]!.mana).toBe(mana-2);
 return s;
}
const ocActivate={type:'activate_ability' as const,cardInstanceId:'overclock',abilityId:OC};
it.each([false,true])('Overclock pays the actual two-card batch from hand and skill at seven mana; restore=%s',restore=>{
 let s=overclockSetup(9);
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 expect(dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:'np'}).ok).toBe(false);
 const count=s.abilityRuntime!.playCounters!.attacksDeclaredByPlayer.p1;
 expect(dispatchAbilityCommand(s,'p1',ocActivate).rejection).toBeUndefined();
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 if(restore) {
  const config={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'overclock-test',persistenceScope:'danzou-overclock',
   humanPlayerIds:['p1','p2','p3']};
  const match=new MatchSession(config,false);match.state=s;
  s=restoreMatchSession(match.serializeSession(),config).state;
 }
 const p=projectAbilityState(s,'p1').pendingDecision!;
 expect(p.candidates).toEqual(['np','class']);
 expect(p.playBudget).toEqual({mana:7,costs:{np:4,class:3}});
 expect(projectAbilityState(s,'p2').pendingDecision).toBeUndefined();
 const choose=(selectedIds:string[])=>dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:p.id,selectedIds});
 expect(choose(['other-player']).ok).toBe(false);
 expect(choose(['basic']).ok).toBe(false);
 expect(s.players[0]!.mana).toBe(7);
 expect(choose(['np','class']).ok).toBe(true);
 expect(s.players[0]!.mana).toBe(0);
 expect(s.abilityRuntime!.cardState.np?.paidManaOnPlay).toBe(4);
 expect(s.abilityRuntime!.cardState.class?.paidManaOnPlay).toBe(3);
 expect(s.abilityRuntime!.playCounters!.attacksDeclaredByPlayer.p1).toBe(count);
 expect(s.cards.filter(c=>c.zone==='attack_area').map(c=>c.instanceId)).toEqual(['overclock','normal','np','class']);
 expect(dispatchAbilityCommand(s,'p1',ocActivate).ok).toBe(false);
});
it('Overclock does not open a second window for an already revealed name',()=>{
 const s=overclockSetup(9,true);
 expect(dispatchAbilityCommand(s,'p1',ocActivate).ok).toBe(false);
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(s.players[0]!.mana).toBe(7);
});
it('Overclock may be declined; six mana cannot pay a seven-mana batch',()=>{
 const s=overclockSetup(8);
 expect(dispatchAbilityCommand(s,'p1',ocActivate).rejection).toBeUndefined();
 const p=projectAbilityState(s,'p1').pendingDecision!;
 const select=(selectedIds:string[])=>dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:p.id,selectedIds});
 expect(select(['np','class']).ok).toBe(false);
 expect(s.players[0]!.mana).toBe(6);
 expect(select([]).ok).toBe(true);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(s.cards.find(c=>c.instanceId==='np')?.zone).toBe('skill');
 expect(dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:'np'}).ok).toBe(false);
});
it('Overclock reveals the original name even if no additional skill can be paid',()=>{
 const s=overclockSetup(8);
 s.players[0]!.mana=2;
 expect(dispatchAbilityCommand(s,'p1',ocActivate).rejection).toBeUndefined();
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(s.players[0]!.mana).toBe(2);
});
it('Overclock authoring does not accept foreign targets or an always-on exception',()=>{
 const raw=JSON.parse(readFileSync(new URL('./servant.danzou.candidate.json',import.meta.url),'utf8'));
 for(const mutate of [
  (a:any)=>{a.conditions.pop();},(a:any)=>{a.targets[0].constraints[0].conditions[0].cardId='servant.fake.skill.bad';},
  (a:any)=>{a.effects[1].waiveManaCost=true;}
 ]){
  const input=structuredClone(raw);
  mutate(input.cards.find((c:{id:string})=>c.id===OC_SOURCE).abilities.find((a:{id:string})=>a.id===OC));
  expect(loadAuthoringJson(input).report.some(issue=>issue.reason==='Invalid Overclock extra-play contract')).toBe(true);
 }
});
