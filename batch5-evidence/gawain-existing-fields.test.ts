import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,announceEventPlacementReveal,calculateCardPower,dispatchAbilityCommand,getLegalActions,initializeAbilityRuntime,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {eventRevealAttributes} from '../packages/rules/src/ability/event-challenge';
import {getTotalPowerBreakdowns,resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import type {CardInstance} from '../packages/rules/src/schema/card';

const raw=JSON.parse(readFileSync(new URL('./servant.gawain.partial.json',import.meta.url),'utf8'));
const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
const run=(id:string,abilityId:string)=>({type:'activate_ability' as const,cardInstanceId:id,abilityId});
function physical(instanceId:string,definitionId:string,zone:CardInstance['zone'],id='p1'):CardInstance{
 return {instanceId,definitionId,zone,ownerPlayerId:id,controllerPlayerId:id,
   visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:id}};
}
function setup(){
 const pack=loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 for (const id of ['card.carda2','card.cardb3']) pack.cards[id]=library.rules.cards[id];
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.cards=[];s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='advance';s.round.prioritySeat=1;
 for(const p of s.players.slice(0,3)){p.locationId='shinto';p.mana=10;}
 s.players[0]!.servantCardId='servant.gawain';
 initializeAbilityRuntime(s,pack);
 return s;
}

it('uses the existing Saber resistance only on same-field magecraft attacks',()=>{
 const s=setup();
 s.round.activePhase='battle';
 const source=physical('class',raw.cards[0].id,'attack_area');
 s.cards=[source,physical('mage','card.carda2','attack_area','p2'),physical('strength','card.cardb3','attack_area','p2'),
   physical('own','card.carda2','attack_area'),physical('remote','card.carda2','attack_area','p3')];
 s.players[2]!.locationId='miyama_town';
 for(const c of s.cards) s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const cmd=run('class','sc-gawain-3.magic-resistance'), mana=s.players[0]!.mana;
 expect(calculateCardPower(s,'mage').value).toBe(3);
 expect(dispatchAbilityCommand(s,'p1',cmd).ok).toBe(true);
 expect(s.players[0]!.mana).toBe(mana);
 for(const [id,power] of [['mage',0],['strength',4],['own',3],['remote',3]] as const) expect(calculateCardPower(s,id).value).toBe(power);
});
const sword = run('sword','sc-gawain-2.advance-promise');
function swordFixture(){
 const s=setup();
 s.cards=[physical('sword',raw.cards[1].id,'skill'),physical('companion','card.cardb3','hand')];
 s.players[0]!.mana=7;
 return s;
}
it('only offers the advance declaration at a battlefield, not the Workshop, and reveals on use',()=>{
 const s=swordFixture();s.players[0]!.locationId='magic_workshop';
 expect(getLegalActions(s,'p1')).not.toContainEqual(sword);
 expect(dispatchAbilityCommand(s,'p1',sword).ok).toBe(false);
 s.players[0]!.locationId='shinto';
 expect(getLegalActions(s,'p1')).toContainEqual(sword);
 expect(dispatchAbilityCommand(s,'p1',sword).rejection).toBeUndefined();
 expect(s.players[0]!.mana).toBe(10);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(getTotalPowerBreakdowns(s,{playerId:'p1',totalPower:0}).reduce((sum,line)=>sum+line.value,0)).toBe(3);
 expect(getLegalActions(s,'p1')).not.toContainEqual(sword);
});
it('clears all remaining mana only when the advance declaration was used but no sword was actually played',()=>{
 const noUse=swordFixture();
 advanceAbilityPhase(noUse,'round_end');
 expect(noUse.players[0]!.mana).toBe(7);
 const s=swordFixture();
 expect(dispatchAbilityCommand(s,'p1',sword).ok).toBe(true);
 s.abilityRuntime!.cardState.sword={active:true,faceDown:false,playedRound:s.round.roundNumber};
 advanceAbilityPhase(s,'round_end');
 expect(s.players[0]!.mana).toBe(0);
 s.players[0]!.mana=2;
 advanceAbilityPhase(s,'round_end');
 expect(s.players[0]!.mana).toBe(2);
});
it('an actual sword play pays the normal cost and avoids the round-end penalty',()=>{
 const s=swordFixture();
 expect(dispatchAbilityCommand(s,'p1',sword).ok).toBe(true);
 s.round.activePhase='action';
 initializeActionTurns(s);
 const send=(a:Parameters<typeof dispatchAbilityCommand>[2])=>{
   const rs=dispatchAbilityCommand(s,'p1',a);expect(rs.rejection,JSON.stringify(rs.rejection)).toBeUndefined();
 };
 send({type:'skip_normal_move'});
 send({type:'stage_attack_card',cardInstanceId:'sword'});
 send({type:'stage_attack_card',cardInstanceId:'companion'});
 send({type:'confirm_staged_attack'});
 expect(s.players[0]!.mana).toBe(1);
 expect(s.cards.find(c=>c.instanceId==='sword')?.zone).toBe('attack_area');
 advanceAbilityPhase(s,'round_end');
 expect(s.players[0]!.mana).toBe(1);
});

it('remembers the advance declaration after signed restore and ignores an opponent playing a different card',()=>{
 const config={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'gawain-batch5-promise',humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3']} as const;
 const m=new MatchSession({...config,humanPlayerIds:[...config.humanPlayerIds]},false);
 m.state=swordFixture();
 expect(m.dispatchPlayerAction('p1',sword).rejection).toBeUndefined();
 const restored=restoreMatchSession(m.serializeSession(),config);
 const s=restored.state;
 s.cards.push(physical('opponent-card','card.cardb3','hand','p2'));
 s.round.activePhase='action'; s.round.prioritySeat=2; initializeActionTurns(s);
 expect(dispatchAbilityCommand(s,'p2',{type:'skip_normal_move'}).ok).toBe(true);
 expect(dispatchAbilityCommand(s,'p2',{type:'stage_attack_card',cardInstanceId:'opponent-card'}).ok).toBe(true);
 expect(dispatchAbilityCommand(s,'p2',{type:'confirm_staged_attack'}).ok).toBe(true);
 expect(s.players[0]!.mana).toBe(10);
 advanceAbilityPhase(s,'round_end');
 expect(s.players[0]!.mana).toBe(0);
});

const numberCard=()=>physical('number',raw.cards.find((c:{id:string})=>c.id.endsWith('sc-gawain-1')).id,'skill');
const eventCardId='event.shinto-test';
const charm=run('number','sc-gawain-1.charm');
function challengeFixture(){
 const s=setup();
 s.abilityRuntime!.pack.eventCatalog={[eventCardId]:{id:eventCardId,tags:[],eventSetIds:[],printedReward:2,
   mentionedAttackAttributes:eventRevealAttributes('\u529b\u91cf\u4e0e\u654f\u6377\u653b\u51fb\u5a01\u529b+2')}};
 s.cards=[numberCard(),physical('strength-pay','card.cardb3','hand'),physical('mage-own','card.carda2','hand'),
   physical('strength-other','card.cardb3','hand','p2')];
 s.eventPlacements=[{eventCardId,locationId:'shinto',visibility:{scope:'public'},victoryPoints:2},
   {eventCardId,locationId:'miyama_town',visibility:{scope:'hidden_until_trigger'},victoryPoints:2}];
 return s;
}
it('only challenges the published instance once, choosing and paying a matching own-hand card privately without changing its printed VP',()=>{
 const s=challengeFixture();
 announceEventPlacementReveal(s,1);expect(s.abilityRuntime!.responseWindows).toEqual([]);
 announceEventPlacementReveal(s,0);announceEventPlacementReveal(s,0);
 const [w]=s.abilityRuntime!.responseWindows;expect(s.abilityRuntime!.responseWindows).toHaveLength(1);
 expect(getLegalActions(s,'p2')).toEqual([]);
 const response={type:'resolve_response' as const,windowId:w!.id,cardInstanceId:'number',abilityId:'sc-gawain-1.challenge'};
 const offered=dispatchAbilityCommand(s,'p1',response);expect(offered.rejection,JSON.stringify(offered.rejection)).toBeUndefined();
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toEqual(['strength-pay']);
 const choose=(ids:string[])=>dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:ids});
 expect(choose(['mage-own']).ok).toBe(false);expect(choose(['strength-other']).ok).toBe(false);
 expect(choose(['strength-pay']).rejection).toBeUndefined();expect(choose(['strength-pay']).ok).toBe(false);
 expect(s.cards.find(c=>c.instanceId==='strength-pay')?.zone).toBe('discard');
 expect(s.eventPlacements.map(p=>[p.victoryPoints,p.challengedByPlayerIds])).toEqual([[2,['p1']],[2,undefined]]);
 s.round.activePhase='battle';
 const result=resolveBattlefield(s,{battlefieldId:'shinto',participants:[{playerId:'p1',totalPower:10},{playerId:'p2',totalPower:2}]}).nextState.battleResults.at(-1)!;
 expect(result.eventVpPool).toBe(5);
});
it('declining the public reveal adds no challenge, no discard, and no extra VP',()=>{
 const s=challengeFixture();announceEventPlacementReveal(s,0);
 const w=s.abilityRuntime!.responseWindows[0]!;
 expect(dispatchAbilityCommand(s,'p1',{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
 announceEventPlacementReveal(s,0);expect(s.abilityRuntime!.responseWindows).toHaveLength(0);
 expect(s.cards.find(c=>c.instanceId==='strength-pay')?.zone).toBe('hand');
 expect(s.eventPlacements[0]!.challengedByPlayerIds).toBeUndefined();
});
it.each([['shinto',0],['miyama_town',3]] as const)('charges only without a matching field, then triples only owned base-three attacks (%s)',(location,cost)=>{
 const s=challengeFixture();s.round.activePhase='battle';s.players[0]!.mana=3;s.players[0]!.locationId=location;
 s.eventPlacements[0]!.challengedByPlayerIds=['p1'];
 s.cards[0]!.zone='attack_area';
 s.cards.push(physical('own-3','card.carda2','attack_area'),physical('own-4','card.cardb3','attack_area'),physical('other-3','card.carda2','attack_area','p2'));
 for(const c of s.cards.filter(c=>c.zone==='attack_area')) s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 expect(calculateCardPower(s,'own-3').value).toBe(3);
 const a=dispatchAbilityCommand(s,'p1',charm);expect(a.rejection,JSON.stringify(a.rejection)).toBeUndefined();
 expect(s.players[0]!.mana).toBe(3-cost);
 for (const [id,expected] of [['number',9],['own-3',9],['own-4',4],['other-3',3]] as const) expect(calculateCardPower(s,id).value).toBe(expected);
 s.round.roundNumber++;expect(calculateCardPower(s,'own-3').value).toBe(3);
});

it('production Session opens the challenge when a Shinto event actually flips and resumes after choosing',()=>{
 const config={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'gawain-public-flip',humanPlayerIds:['p1','p2','p3']} as const;
 const m=new MatchSession({...config,humanPlayerIds:[...config.humanPlayerIds]},false);
 m.state=challengeFixture();
 initializeActionTurns(m.state);
 m.state.eventPlacements=[{...m.state.eventPlacements[0]!,visibility:{scope:'hidden_until_trigger'}}];
 m.state.round.activePhase='advance';m.state.round.startingSeat=1;m.state.round.prioritySeat=3;
 m.advanceToNextDecision();
 const w=m.state.abilityRuntime!.responseWindows[0]!;
 expect(w?.event.revealedId).toBe(eventCardId);
 expect(m.getPlayerView('p2').legalActions).not.toContainEqual(expect.objectContaining({type:'resolve_response'}));
 expect(m.dispatchPlayerAction('p1',{type:'resolve_response',windowId:w.id,cardInstanceId:'number',abilityId:'sc-gawain-1.challenge'}).rejection).toBeUndefined();
 const saved=restoreMatchSession(m.serializeSession(),config);
 const d=saved.getPlayerView('p1').pendingDecision!;
 expect(saved.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['strength-pay']}).rejection).toBeUndefined();
 expect(saved.state.eventPlacements[0]!.challengedByPlayerIds).toEqual(['p1']);
 expect(saved.state.round.activePhase).toBe('action');
 expect(saved.state.abilityRuntime!.responseWindows).toHaveLength(0);
});

it.each([[2,5,9,0],[4,4,9,2],[3,1,9,1]] as const)('compares actual NP costs only in the fight (%s/%s; remote %s)',(own,opposing,remote,earned)=>{
 const s=setup();
 s.round.activePhase='battle';s.players[2]!.locationId='miyama_town';
 const np=raw.cards.find((c:{id:string})=>c.id.endsWith('sc-gawain-2')).id;
 const classId=raw.cards.find((c:{id:string})=>c.id.endsWith('sc-gawain-3')).id;
 s.cards=[physical('class',classId,'skill'),physical('own',np,'attack_area'),physical('foe',np,'attack_area','p2'),physical('far',np,'attack_area','p3')];
 for(const [id,playerId,cost] of [['own','p1',own],['foe','p2',opposing],['far','p3',remote]] as const){
  s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber,paidManaOnPlay:cost};
  (s.abilityRuntime!.attackPlayFacts??=[]).push({instanceId:id,definitionId:np,playerId,round:s.round.roundNumber,faceDown:false} as any);
 }
 const battlePhaseResolutionId='battle-phase:'+s.round.roundNumber,battleId=battlePhaseResolutionId+':battle:shinto:1';
 const resultId=battleId+':result',fields={resultId,battleId,battlePhaseResolutionId,battlefieldId:'shinto',locationId:'shinto',battleParticipantIds:['p1','p2']};
 s.abilityRuntime!.pendingBattleTerminalEvent={id:battlePhaseResolutionId+':after_battle_ended',type:'after_battle_ended',battlePhaseResolutionId,resultIds:[resultId],
   battleOutcomes:[{battlefieldId:'shinto',participantPlayerIds:['p1','p2'],winnerPlayerIds:['p1']}]};
 const before=s.players[0]!.vp;
 processAbilityEvent(s,{id:resultId,type:'after_battle_result_determined',...fields,battleResult:{winners:['p1'],loserIds:['p2']}});
 const choice=s.abilityRuntime!.responseWindows[0];
 if(earned) {
   expect(choice?.choices).toContainEqual(expect.objectContaining({abilityId:'sc-gawain-3.noble-bloom'}));
   expect(dispatchAbilityCommand(s,'p1',{type:'resolve_response',windowId:choice!.id,cardInstanceId:'class',abilityId:'sc-gawain-3.noble-bloom'}).rejection).toBeUndefined();
 } else expect(choice).toBeUndefined();
 expect(s.players[0]!.vp).toBe(before+earned);
});
