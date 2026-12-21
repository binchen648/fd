import { expect,it } from 'vitest';
import { active, fixture, createPostOpeningSession, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { restoreMatchSession } from '../../src/match-session';
import { initializeActionTurns, advanceAbilityPhase, dispatchAbilityCommand } from '../../src/ability/interpreter';
import { validLostbeltEventPile, createLostbeltEventPile, drawLostbeltEvent, LOSTBELT_EVENT_IDS } from '../../src/core/alien-lostbelt-event-pile';
import { initializeEventRulePlacements, listEventRuleCandidates, moveEventRuleCandidate } from '../../src/ability/event-rule';

it('real Amakusa removal pays printed power for mixed ordinary and dedicated public events and restores without adding to the ordinary pool',()=>{
  const session=createPostOpeningSession({preserveRosterOrder:true, seed:77, humanPlayerIds:humans,
    startingServantIds:['servant.amakusa',...referenceSevenServants.slice(1)]});
  const s=session.state, player=s.players[0]!, rt=s.abilityRuntime!;
  const card=s.cards.find(c=>c.ownerPlayerId===player.id && c.definitionId==='servant.amakusa.skill.sc-amakusa-2')!;
  expect(card).toBeDefined();
  s.round.activePhase='action'; s.round.prioritySeat=player.seat;
  player.locationId='miyama_town';player.mana=12;
  s.lostbeltEventPile=createLostbeltEventPile();
  const chosen=LOSTBELT_EVENT_IDS[0];
  s.lostbeltEventPile.remaining=[chosen,...s.lostbeltEventPile.remaining.filter(id=>id!==chosen)];
  expect(drawLostbeltEvent(s)).toBe(chosen);
  const regular='event.moon_holy_grail.last_laugh';
  s.eventPlacements=[{eventCardId:chosen,locationId:'miyama_town',visibility:{scope:'public'}},
    {eventCardId:regular,locationId:'shinto',visibility:{scope:'public'}}];
  initializeEventRulePlacements(s,rt.pack);
  const entity=s.eventPlacements[0]!.ruleInstanceId;
  expect(entity).toBeTruthy();
  Object.assign((s as typeof s & {modeState: Record<string,unknown>}).modeState, {closedLocations:[],cardPlayForbids:[]});initializeActionTurns(s);
  const send=(a:Parameters<typeof session.dispatchPlayerAction>[1])=>{const out=session.dispatchPlayerAction(player.id,a);expect(out.ok,JSON.stringify([a,out.rejection])).toBe(true);};
  send({type:'skip_normal_move'});
  send({type:'stage_attack_card',cardInstanceId:card.instanceId,faceDown:false});
  const buddy=session.getPlayerView(player.id).legalActions.find(a=>a.type==='stage_attack_card' && a.faceDown);
  expect(buddy).toBeDefined();send(buddy as Parameters<typeof session.dispatchPlayerAction>[1]);
  send({type:'confirm_staged_attack'});
  expect(s.eventPlacements).toHaveLength(0);
  expect(s.abilityRuntime!.cardState[card.instanceId]!.values?.removed_event_power).toBe(18);
  expect(s.eventOutsideGame).toContain(regular);
  expect(s.eventOutsideGame).not.toContain(chosen);
  expect(s.eventDeck??[]).not.toContain(chosen);
  expect(s.eventDiscardPile?.map(c=>c.eventCardId)??[]).not.toContain(chosen);
  const restored=restoreMatchSession(session.serializeSession());
  expect(restored.state.abilityRuntime!.cardState[card.instanceId]!.values?.removed_event_power).toBe(18);
  expect(restored.state.lostbeltEventPile!.drawn).toContain(chosen);
  expect(restored.state.lostbeltEventPile!.removed).toEqual([{eventCardId:chosen,ruleInstanceId:entity}]);
});

it.each(['ordinary discard effect','Drake claims and discards'] as const)('%s keeps a dedicated discard separate from both exile and ordinary discard', path=>{
  const {session,playerId,sourceId}=fixture('servant.drake.skill.sc-drake-2');
  const s=session.state,r=s.abilityRuntime!, regular='event.moon_holy_grail.last_laugh';
  s.lostbeltEventPile=createLostbeltEventPile();
  const mountain=LOSTBELT_EVENT_IDS[0]; s.lostbeltEventPile.remaining=[mountain,...s.lostbeltEventPile.remaining.filter(c=>c!==mountain)]; const id=drawLostbeltEvent(s)!;
  s.eventPlacements=[{eventCardId:id,victoryPoints:5,locationId:'miyama_town',visibility:{scope:'public'}},
    {eventCardId:regular,victoryPoints:4,locationId:'miyama_town',visibility:{scope:'public'}}];
  initializeEventRulePlacements(s,r.pack);
  const entity=s.eventPlacements[0]!.ruleInstanceId;
  expect(entity).toBeTruthy();
  if(path==='ordinary discard effect'){
    const target=listEventRuleCandidates(s,r.pack,['event_battlefield']).find(c=>c.eventCardId===id)!;
    expect(moveEventRuleCandidate(s,r.pack,target.token,'event_discard')).toMatchObject({eventCardId:id,ruleInstanceId:entity,zone:'event_discard'});
  }else{
    active(session,sourceId); advanceAbilityPhase(s,'battle');
    const p=s.players.find(p=>p.id===playerId)!,before=p.vp;
    const sum=s.eventPlacements.reduce((n,e)=>n+(e.victoryPoints??0),0);
    const cmd=dispatchAbilityCommand(s,playerId,{type:'activate_ability',cardInstanceId:sourceId,abilityId:'sc-drake-2.reward-and-move'});
    expect(cmd.ok,JSON.stringify(cmd.rejection)).toBe(true);
    expect(s.players.find(p=>p.id===playerId)!.vp-before).toBe(sum);
    expect(s.eventDiscardPile?.map(e=>e.eventCardId)).toContain(regular);
  }
  expect(s.eventDiscardPile?.map(e=>e.eventCardId)??[]).not.toContain(id);
  expect(s.eventOutsideGame??[]).not.toContain(id);
  expect(s.lostbeltEventPile.removed??[]).toHaveLength(0);
  const restored=restoreMatchSession(session.serializeSession());
  expect(restored.state.lostbeltEventPile).toMatchObject({discarded:[{eventCardId:id,ruleInstanceId:entity}]});
  for(const view of [playerId, s.players.find(p=>p.id!==playerId)!.id, 'spectator:isolation']) expect(JSON.stringify(restored.projectToClientState(view))).not.toContain('lostbeltEventPile');
});

it('accepts older private piles but rejects dual-zone physical entities or retiring undrawn cards',()=>{
  const pile=createLostbeltEventPile(), holder={lostbeltEventPile:pile};
  const first=drawLostbeltEvent(holder)!, second=drawLostbeltEvent(holder)!;
  const retired={eventCardId:first,ruleInstanceId:'ev-1'};
  expect(validLostbeltEventPile(pile)).toBe(true);
  expect(validLostbeltEventPile({...pile,removed:[retired],discarded:[retired]})).toBe(false);
  expect(validLostbeltEventPile({...pile,removed:[retired],discarded:[{...retired,eventCardId:second}]})).toBe(false);
  expect(validLostbeltEventPile({...pile,discarded:[{...retired,eventCardId:pile.remaining[0]}]})).toBe(false);
});
