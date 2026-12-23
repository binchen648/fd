import { expect, it } from 'vitest';
import { createPostOpeningSession, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { calculateCardPower, processAbilityEvent, resolveEffect } from '../../src/ability/interpreter';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { projectCurrentPlayerPowerBreakdowns } from '../../src/core/combat-resolver';
import { commitVictoryPoints } from '../../src/core/victory-point-transaction';

function room() {
  const masters: string[] = [...referenceSevenMasters];
  const servants: string[] = [...referenceSevenServants];
  masters[0] = 'master.darnic';
  servants.splice(0, 3, 'servant.leonidas', 'servant.nobunaga', 'servant.artoria-alt');
  // Keep the other four seats distinct from these three.
  servants[3] = 'servant.drake';
  return createPostOpeningSession({startingMasterIds:masters,startingServantIds:servants,preserveRosterOrder:true,seed:73});
}

it('floors only the final single attack: Blackening Curse under Nightfall counts as zero for combat, copies, comparisons and public views', () => {
  const session=room(),s=session.state,r=s.abilityRuntime!;
  s.round.activePhase='battle'; s.eventPlacements=[]; s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{closedLocations:[],terrainAssignments:{}});
  for(const p of s.players) p.locationId=['p1','p2','p3'].includes(p.id)?'shinto':'magic_workshop';
  const curse=s.cards.find(c=>c.definitionId==='servant.artoria-alt.skill.sc-artoria-alt-2')!;
  const leo=s.cards.find(c=>c.definitionId==='servant.leonidas.skill.sc-leonidas-2')!;
  const nobu=s.cards.find(c=>c.definitionId==='servant.nobunaga.skill.sc-nobunaga-2')!;
  const positive=s.cards.find(c=>c.ownerPlayerId===curse.ownerPlayerId && r.pack.cards[c.definitionId]?.cardType==='basic_attack' &&
    Number(r.pack.cards[c.definitionId]?.cardFace.basePower)>2)!;
  const expose=(card:typeof curse)=>{
    card.zone='attack_area';card.visibility={scope:'public'};
    r.cardState[card.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  };
  [positive,leo,nobu].forEach(expose);
  const holder=curse.controllerPlayerId;
  if(!r.revealedServants.includes(holder)) r.revealedServants.push(holder);
  const night='event.witch_on_the_holy_night.nightfall';
  s.eventDeck.unshift(night);
  const candidate=listEventRuleCandidates(s,r.pack,['event_deck']).find(c=>c.eventCardId===night)!;
  moveEventRuleCandidates(s,r.pack,[candidate.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  const score=()=>projectCurrentPlayerPowerBreakdowns(s,[holder])[holder]!.effectivePower;
  const withoutCurse=score();
  const baseWithoutCurse=projectCurrentPlayerPowerBreakdowns(s,[holder])[holder]!.basePower;
  expect(calculateCardPower(s,positive.instanceId).value).toBeGreaterThan(0);
  expose(curse);
  expect(calculateCardPower(s,curse.instanceId,0).value).toBe(1);
  expect(calculateCardPower(s,curse.instanceId).value).toBe(0);
  expect(score()).toBe(withoutCurse);
  for(const viewer of [holder,leo.controllerPlayerId,'spectator']) {
    const view=session.getPlayerView(viewer);
    const total=view.battlePowerBreakdownsByPlayer![holder]!;
    expect(total.basePower).toBe(baseWithoutCurse+1);
    expect(total.modifiers.filter(m=>m.source==='rule')).toEqual([{source:'rule',label:'单卡威力下限',value:1}]);
    expect(total.totalModifier+total.basePower).toBe(withoutCurse);
    const attack=view.cards.find(c=>c.instanceId===curse.instanceId)!;
    expect(attack.currentPower).toBe(0);
    expect(attack.powerBreakdown?.at(-2)).toMatchObject({stage:'event',before:1,after:-1});
    expect(attack.powerBreakdown?.at(-1)).toEqual({stage:'battle',labelZh:'最终威力下限',before:-1,after:attack.currentPower});
  }
  const copy=r.pack.cards[leo.definitionId]!.abilities.find(a=>a.effects.some(e=>e.type==='gain_next_round_total_power_from_selected_attack'))!;
  resolveEffect(s,{controllerId:leo.controllerPlayerId,sourceCardId:leo.instanceId,abilityId:copy.id,variables:{},selections:{opp_attack:[curse.instanceId]}},copy.effects[0]!);
  expect(r.ongoingEffects.find(e=>e.sourceCardId===leo.instanceId && e.abilityId===copy.id)?.ruleModifiers[0]?.definition.value).toBe(0);
  // Isolate the zero-attack comparison from Leonidas's own 2-power attack in the copy scenario.
  s.players.find(p=>p.id===leo.controllerPlayerId)!.locationId='miyama_town';
  s.round.prioritySeat=s.players.find(p=>p.id===nobu.controllerPlayerId)!.seat;
  const declaration=session.dispatchPlayerAction(nobu.controllerPlayerId,{type:'activate_ability',cardInstanceId:nobu.instanceId,abilityId:'sc-nobunaga-2.non-magecraft-debuff'});
  expect(declaration.ok,JSON.stringify(declaration.rejection)).toBe(true);
  const players=[holder,nobu.controllerPlayerId];
  const current=session.state;
  const powers=projectCurrentPlayerPowerBreakdowns(current,players);
  processAbilityEvent(current,{id:'floor:shinto',type:'after_battle_power_calculated',
    battlefieldId:'shinto',battleId:`battle:${s.round.roundNumber}:shinto`,battlePhaseResolutionId:`battle-phase:${s.round.roundNumber}`,battleParticipantIds:players,
    battleParticipantPowers:Object.fromEntries(players.map(p=>[p,powers[p]!.effectivePower]))});
  expect(current.abilityRuntime!.effectDefeats?.some(e=>e.sourceCardId===nobu.instanceId && e.targetPlayerIds.includes(holder))).toBe(true);
});

it('bounds VP losses at the shared writer; Darnic loses only the actual point and cannot lose it again', () => {
  const session=room(),s=session.state,r=s.abilityRuntime!;
  const abilityId='darnic.s1a.soul-eater-round-end';
  const source=s.cards.find(c=>r.pack.cards[c.definitionId]?.abilities.some(a=>a.id===abilityId))!;
  const effect=r.pack.cards[source.definitionId]!.abilities.find(a=>a.id===abilityId)!.effects[0]!;
  expect(effect).toMatchObject({type:'adjust_victory_points',amount:-2});
  const player=s.players.find(p=>p.id===source.controllerPlayerId)!;
  const ctx={sourceCardId:source.instanceId,controllerId:player.id,abilityId,selections:{},variables:{}};
  player.vp=1;const eventStart=r.events.length;
  resolveEffect(s,ctx,effect);resolveEffect(s,ctx,effect);
  const changes=()=>r.events.slice(eventStart).filter(e=>e.resource==='victory_points' && e.sourceCardId===source.instanceId && e.abilityId===abilityId);
  expect(changes()).toMatchObject([{before:1,after:0,delta:-1}]);expect(player.vp).toBe(0);
  // A caller which passes the requested (rather than prebounded) balance gets the same proof.
  player.vp=1;
  const lose=()=>commitVictoryPoints(s,{playerId:player.id,after:player.vp+Number(effect.amount),semantic:'ability',sourceCardId:source.instanceId,abilityId});
  expect(lose()).toMatchObject({before:1,after:0,delta:-1});expect(lose()).toEqual({before:0,after:0,delta:0});
  expect(changes()).toHaveLength(2);
});