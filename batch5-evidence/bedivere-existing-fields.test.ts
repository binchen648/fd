import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {calculateCardPower,cardManaCost,dispatchAbilityCommand,drawOpeningCardsWithRecycleChoice,getLegalActions,initializeAbilityRuntime,processAbilityEvent,resolveEffect,resolveTargetCandidates} from '../packages/rules/src/ability/interpreter';
import {getTotalPowerBreakdowns} from '../packages/rules/src/core/combat-resolver';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {protectedOpponentCard,protectedOpposingBattlefieldEvent} from '../packages/rules/src/ability/opponent-card-zone-protection';
import {MatchSession} from '../packages/rules/src/match-session';
import type {CardInstance} from '../packages/rules/src/schema/card';

const raw=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.bedivere.playtest.json',import.meta.url),'utf8'));
const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
const run=(id:string,abilityId:string)=>({type:'activate_ability' as const,cardInstanceId:id,abilityId});
const guard=run('oath','sc-bedivere-2.guardian-oath');
const grip=run('silver','sc-bedivere-3.grip-the-sword');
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
 s.players[0]!.servantCardId='servant.bedivere';
 initializeAbilityRuntime(s,pack);
 return s;
}
type State=ReturnType<typeof setup>;
const bonus=(s:State,id='p1')=>getTotalPowerBreakdowns(s,{playerId:id,totalPower:0}).reduce((sum,line)=>sum+line.value,0);

it('uses the existing Saber resistance only on same-field magecraft attacks',()=>{
 const s=setup();
 s.round.activePhase='battle';
 const source=physical('class',raw.cards[0].id,'attack_area');
 s.cards=[source,physical('mage','card.carda2','attack_area','p2'),physical('strength','card.cardb3','attack_area','p2'),
   physical('own','card.carda2','attack_area'),physical('remote','card.carda2','attack_area','p3')];
 s.players[2]!.locationId='miyama_town';
 for(const c of s.cards) s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const cmd=run('class','sc-bedivere-1.magic-resistance'), mana=s.players[0]!.mana;
 expect(calculateCardPower(s,'mage').value).toBe(3);
 expect(dispatchAbilityCommand(s,'p1',cmd).ok).toBe(true);
 expect(s.players[0]!.mana).toBe(mana);
 for(const [id,power] of [['mage',0],['strength',4],['own',3],['remote',3]] as const) expect(calculateCardPower(s,id).value).toBe(power);
});
it('Oath only grants the verified +2 after discarding one own hand card, and only for this round',()=>{
 const s=setup();
 s.cards=[physical('oath',raw.cards[1].id,'skill'),physical('deck','card.cardb3','deck'),
   physical('their-hand','card.cardb3','hand','p2')];
 expect(getLegalActions(s,'p1')).not.toContainEqual(guard);
 s.cards.push(physical('my-hand','card.cardb3','hand'));
 expect(getLegalActions(s,'p1')).toContainEqual(guard);
 expect(dispatchAbilityCommand(s,'p1',guard).ok).toBe(true);
 expect(bonus(s)).toBe(0);
 const decision=s.abilityRuntime!.pendingDecision!;
 expect(decision.candidates).toEqual(['my-hand']);
 const choose=(selectedIds:string[])=>dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:decision.id,selectedIds});
 expect(choose(['their-hand']).ok).toBe(false);
 expect(choose(['deck']).ok).toBe(false);
 expect(choose([]).ok).toBe(false);
 expect(choose(['my-hand']).rejection).toBeUndefined();
 expect(s.cards.find(c=>c.instanceId==='my-hand')?.zone).toBe('discard');
 expect(bonus(s)).toBe(2);
 expect(bonus(s,'p2')).toBe(0);
 expect(getLegalActions(s,'p1')).not.toContainEqual(guard);
 s.round.roundNumber++;
 expect(bonus(s)).toBe(0);
});
it.each([0,1,2,4])('Grip test with %s own cards in deck: minimum 2, removes all, joins only the source, no mana spend',n=>{
 const s=setup(); s.round.activePhase='action';
 s.cards=[physical('silver',raw.cards[2].id,'skill'),physical('p2-deck','card.cardb3','deck','p2'),
   physical('discard','card.cardb3','discard'),physical('own-hand','card.carda2','hand'),
   ...Array.from({length:n},(_,i)=>physical('deck-'+i,'card.cardb3','deck'))];
 const mana=s.players[0]!.mana;
 if(n<2){
   expect(getLegalActions(s,'p1')).not.toContainEqual(grip);
   expect(dispatchAbilityCommand(s,'p1',grip).ok).toBe(false);
   expect(s.cards[0]!.zone).toBe('skill');
   return;
 }
 expect(getLegalActions(s,'p1')).toContainEqual(grip);
 expect(dispatchAbilityCommand(s,'p1',grip).rejection).toBeUndefined();
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(s.cards.filter(c=>c.zone==='removed_from_game')).toHaveLength(n);
 expect(s.cards.find(c=>c.instanceId==='p2-deck')?.zone).toBe('deck');
 expect(s.cards.find(c=>c.instanceId==='discard')?.zone).toBe('discard');
 expect(s.cards[0]!.zone).toBe('attack_area');
 expect(s.abilityRuntime!.cardState.silver?.active).toBe(true);
 expect(calculateCardPower(s,'silver').value).toBe(12);
 expect(s.players[0]!.mana).toBe(mana);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
});


it('full discard recycle is once per actual shuffle, remains after changing round, and is not a fabricated event',()=>{
 const s=setup();
 s.cards=[physical('silver',raw.cards[2].id,'skill'),physical('d1','card.cardb3','discard'),
   physical('d2','card.carda2','discard'),physical('o1','card.carda2','discard','p2')];
 processAbilityEvent(s,{type:'after_controller_discard_recycled',id:'full-discard-recycle-123',playerId:'p1'});
 expect(bonus(s)).toBe(0);
 expect(drawOpeningCardsWithRecycleChoice(s,'p2',1)).toBeUndefined();
 expect(drawOpeningCardsWithRecycleChoice(s,'p1',1)).toBe(false);
 expect(bonus(s)).toBe(-1);
 expect(drawOpeningCardsWithRecycleChoice(s,'p1',1)).toBe(false);
 expect(bonus(s)).toBe(-1);
 expect(drawOpeningCardsWithRecycleChoice(s,'p1',1)).toBe(false);
 expect(bonus(s)).toBe(-1);
 s.round.roundNumber++;
 const restored=JSON.parse(JSON.stringify(s)) as State;
 expect(bonus(restored)).toBe(-1);
 restored.cards.find(c=>c.instanceId==='d1')!.zone='discard';
 expect(drawOpeningCardsWithRecycleChoice(restored,'p1',1)).toBe(false);
 expect(bonus(restored)).toBe(-2);
 expect(bonus(restored,'p2')).toBe(0);
});

function register(s:State,needle:string,effectType:string,instanceId:string,owner:string){
 const row=Object.values(library.rules.cards).find((c:any)=>c.id.startsWith(needle) &&
   c.abilities.some((a:any)=>JSON.stringify(a).includes(effectType))) as any;
 expect(row).toBeDefined();
 s.abilityRuntime!.pack.cards[row.id]=row;
 s.cards.push(physical(instanceId,row.id,'attack_area',owner));
 s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const ability=row.abilities.find((a:any)=>JSON.stringify(a).includes(effectType));
 return {ability,ctx:{abilityId:ability.id,sourceCardId:instanceId,controllerId:owner,variables:{},selections:{}}};
}
it('does not charge a shuffle penalty when only matching cards are returned; charges once if all were actually returned',()=>{
 const s=setup();s.round.activePhase='battle';
 s.cards=[physical('silver',raw.cards[2].id,'skill'),physical('r','card.cardb3','discard'),physical('b','card.carda2','discard')];
 const actor=register(s,'servant.emiya-alt.','shuffle_matching_discard_into_deck','emiya','p2');
 const apply=(attribute:string)=>resolveEffect(s,{...actor.ctx,selections:{attribute:[attribute],participant:['p1']}},
   actor.ability.effects.find((e:any)=>e.type==='shuffle_matching_discard_into_deck'));
 const strength=library.rules.cards['card.cardb3'].cardFace.attributes[0];
 const mage=library.rules.cards['card.carda2'].cardFace.attributes[0];
 apply(strength);
 expect(s.cards.find(c=>c.instanceId==='r')!.zone).toBe('deck');
 expect(s.cards.find(c=>c.instanceId==='b')!.zone).toBe('discard');
 expect(bonus(s)).toBe(0);
 apply(mage);
 expect(s.cards.find(c=>c.instanceId==='b')!.zone).toBe('deck');
 expect(bonus(s)).toBe(-1);
});
it('installs scoped protection only after payment; prevents direct card mutations, cost auras, and battlefield event loss, not mana loss',()=>{
 const s=setup();
 s.cards=[physical('oath',raw.cards[1].id,'skill'),physical('payment','card.cardb3','hand'),
   physical('hand','card.carda2','hand'),physical('deck','card.carda2','deck'),
   physical('discard','card.carda2','discard'),physical('attack','card.carda2','attack_area'),
   physical('other-hand','card.carda2','hand','p3')];
 s.abilityRuntime!.cardState.attack={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const classId=raw.cards[0].id;
 s.cards.push(physical('their-class',classId,'attack_area','p2'));
 s.abilityRuntime!.cardState['their-class']={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const aura=register(s,'servant.shuten.','sc-shuten','banquet','p2');
 const attacker='their-class';
 const mystic={type:'activate_ability' as const,cardInstanceId:attacker,abilityId:'sc-bedivere-1.magic-resistance'};
 const magicCtx={sourceCardId:attacker,abilityId:mystic.abilityId,controllerId:'p2',variables:{},selections:{}};
 const normalQuote=cardManaCost(s,'hand');
 expect(protectedOpponentCard(s,s.cards[0]!,'p2')).toBe(false);
 expect(dispatchAbilityCommand(s,'p1',guard).ok).toBe(true);
 expect(protectedOpposingBattlefieldEvent(s,'shinto','p2')).toBe(false);
 expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['payment']}).ok).toBe(true);
 for(const name of ['oath','hand','deck','attack']) expect(protectedOpponentCard(s,s.cards.find(c=>c.instanceId===name)!,'p2')).toBe(true);
 for(const name of ['discard','other-hand']) expect(protectedOpponentCard(s,s.cards.find(c=>c.instanceId===name)!,'p2')).toBe(false);
 for(const zone of ['hand','skill','deck','attack_area']){
   const scope={zone,owner:'any',controller:'any'};
   const targets=resolveTargetCandidates(s,'p2',attacker,{id:'test',type:'card_instance',scope,count:{min:0,max:20}});
   expect(targets.every(id=>s.cards.find(c=>c.instanceId===id)?.ownerPlayerId!=='p1')).toBe(true);
 }
 expect(protectedOpposingBattlefieldEvent(s,'shinto','p2')).toBe(true);
 expect(protectedOpposingBattlefieldEvent(s,'miyama_town','p2')).toBe(false);
 expect(protectedOpposingBattlefieldEvent(s,'shinto','p1')).toBe(false);
 s.eventPlacements=[{locationId:'shinto',eventCardId:'test-event',victoryPoints:3,visibility:{scope:'public'}}] as State['eventPlacements'];
 resolveEffect(s,magicCtx,{type:'claim_and_discard_location_events'});
 expect(s.eventPlacements).toHaveLength(1);
 expect(cardManaCost(s,'hand')).toBe(normalQuote-2);
 expect(aura.ability).toBeDefined();
 s.round.activePhase='battle';s.round.prioritySeat=2;
 expect(dispatchAbilityCommand(s,'p2',mystic).ok).toBe(true);
 expect(calculateCardPower(s,'attack').value).toBe(3);
 const mana=s.players[0]!.mana;
 resolveEffect(s,{...magicCtx,selections:{opponent:['p1']}},{type:'adjust_mana',targetRef:'opponent',amount:-1});
 expect(s.players[0]!.mana).toBe(mana-1);
 s.round.roundNumber++;
 expect(protectedOpposingBattlefieldEvent(s,'shinto','p2')).toBe(false);
 expect(cardManaCost(s,'hand')).toBe(normalQuote);
 resolveEffect(s,magicCtx,{type:'claim_and_discard_location_events'});
 expect(s.eventPlacements).toHaveLength(0);
});

it.each([[7,true,2],[3,true,1],[2,false,0],[10,false,0]])(
 'with 7-mana rival, Bloom compares only paid, actually played NPs; scenario %s/%s yields %s',
 (scenario,eligible,reward)=>{
  const s=setup();s.round.activePhase='battle';s.round.prioritySeat=3;
  const ownPaid=Number(scenario), rivalPaid=scenario===3?2:7;
  const skill=raw.cards[0].id,np=raw.cards[2].id;
  s.cards=[physical('class',skill,'skill'),physical('mine',np,'attack_area'),
    physical('rival',np,'attack_area','p2'),physical('remote',np,'attack_area','p3')];
  s.players[2]!.locationId='miyama_town';
  for (const [id,paid] of [['mine',ownPaid],['rival',rivalPaid],['remote',20]] as const){
    s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber,paidManaOnPlay:paid};
    const c=s.cards.find(c=>c.instanceId===id)!;
    if (!(scenario===10 && id==='mine')) (s.abilityRuntime!.attackPlayFacts??=[]).push({
      instanceId:id,definitionId:c.definitionId,playerId:c.controllerPlayerId,round:s.round.roundNumber,faceDown:false});
  }
  const session=new MatchSession({restorePackKind:'trusted_authoring_fixture',persistenceSecret:'bedivere-bloom',
    humanPlayerIds:['p1','p2','p3']},false);
  session.state=s;
  session.advanceToNextDecision();
  const filtered=session.getPlayerView('p1').legalActions.filter(action=>action.type==='resolve_response'&&action.abilityId==='sc-bedivere-1.noble-bloom');
  expect(filtered).toHaveLength(eligible?1:0);
  if (!eligible) return;
  const vp=session.state.players[0]!.vp;
  expect(session.dispatchPlayerAction('p1',filtered[0]!).ok).toBe(true);
  expect(session.state.players[0]!.vp-vp).toBe(reward);
 });

it.each([false,true])('actual Great Temple against Bedivere; Oath paid=%s',paid=>{
 const s=setup();
 const temple='servant.ozymandias.skill.sc-ozymandias-1';
 const spec=raw.cards[0].id,np=raw.cards[2].id;
 s.abilityRuntime!.pack.cards[temple]=library.rules.cards[temple];
 s.players[1]!.servantCardId='servant.ozymandias';
 for(const p of s.players.slice(0,3)) p.locationId='miyama_town';
 s.cards=[physical('oath',raw.cards[1].id,'skill'),physical('pay','card.cardb3','hand'),
   physical('bedivere-special',spec,'hand'),physical('bedivere-np',np,'skill'),physical('bedivere-strength','card.cardb3','hand'),
   physical('control-special',spec,'hand','p3'),physical('control-np',np,'skill','p3'),physical('temple',temple,'skill','p2')];
 if(paid){
   expect(dispatchAbilityCommand(s,'p1',guard).ok).toBe(true);
   expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['pay']}).ok).toBe(true);
 }
 s.round.activePhase='action';s.round.prioritySeat=1;
 (s as any).modeState={actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{}}};
 const origin=s.map.locations.find(l=>l.movementLinks.includes('miyama_town'))!.id;
 const canEnterTemple=()=>getLegalActions(s,'p1').some(a=>a.type==='normal_move'&&a.locationId==='miyama_town');
 s.players[0]!.locationId=origin;
 expect(canEnterTemple()).toBe(true);
 s.players[0]!.locationId='miyama_town';
 expect(cardManaCost(s,'bedivere-special')).toBe(3);
 expect(cardManaCost(s,'bedivere-np')).toBe(7);
 s.round.prioritySeat=2;
 const placed=dispatchAbilityCommand(s,'p2',run('temple',temple+'.place-temple'));
 expect(placed.rejection).toBeUndefined();
 expect(s.abilityRuntime!.cardState.temple).toMatchObject({active:true,boardLocationId:'miyama_town'});
 expect(s.players[1]!.mana).toBe(6);
 expect(cardManaCost(s,'bedivere-special')).toBe(paid?3:6);
 expect(cardManaCost(s,'bedivere-np')).toBe(paid?7:10);
 expect(cardManaCost(s,'bedivere-strength')).toBe(0);
 expect(cardManaCost(s,'control-special')).toBe(6);
 expect(cardManaCost(s,'control-np')).toBe(10);
 s.round.prioritySeat=1;
 s.players[0]!.locationId=origin;
 expect(canEnterTemple()).toBe(false);
 s.players[1]!.locationId=s.map.locations.find(l=>l.id!==origin&&l.id!=='miyama_town')!.id;
 expect(canEnterTemple()).toBe(true);
 s.players[0]!.locationId='miyama_town';
 expect(cardManaCost(s,'bedivere-special')).toBe(paid?3:6);
 s.round.roundNumber++;
 expect(cardManaCost(s,'bedivere-special')).toBe(6);
 expect(cardManaCost(s,'bedivere-np')).toBe(10);
});
