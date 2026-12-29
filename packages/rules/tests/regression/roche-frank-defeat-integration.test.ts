import { expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { effectDefeatedPlayerIds, hasEffectDefeat, validEffectDefeatState } from '../../src/ability/effect-defeat';
import { dispatch, finishOpening, humans, playPair } from '../acceptance/seven-roster-test-helpers';
import { auth, cards, clean, entry, id, next, owner, signed, stock, top } from './roche-draw-test-helpers';

it('keeps real native Frank next-round and Roche dispute defeat authorities independent in the same signed match', () => {
  // Fixed physical roster; the bounded phase/deck arrangement is deterministic.
  // Both defeat records themselves must come from their actual commands and settlement.
  let r=createMatchSession({...auth, seed:17, preserveRosterOrder:true, randomizeInitialSeats:false, humanPlayerIds:humans,
    startingMasterIds:['master.roche','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
    startingServantIds:['servant.artoriac','servant.frank','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
  finishOpening(r);
  entry(r);
  const generated=stock(r,3);
  expect(generated).toHaveLength(3);
  const frank='p2-servant.frank.skill.sc-frank-3', p2=r.state.players[1]!;
  expect(p2.servantCardId).toBe('servant.frank');
  expect(r.state.cards.find(c=>c.instanceId===frank)?.zone).toBe('skill');
  r.state.round.prioritySeat=p2.seat;
  p2.mana=20;
  dispatch(r,'p2',{type:'skip_normal_move'});
  playPair(r,'p2',frank);
  clean(r);
  expect(r.state.abilityRuntime!.roundStartDefeatObligations).toEqual([expect.objectContaining({controllerId:'p2',sourceCardId:frank})]);
  expect(hasEffectDefeat(r.state,'p2')).toBe(false);
  next(r);
  const s=r.state, normal=s.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,3);
  expect(normal).toHaveLength(3);
  for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
  top(r,...generated.map(c=>c.instanceId),...normal.map(c=>c.instanceId));
  s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;
  Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});
  for(const p of s.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=8;}
  s.players[0]!.vp=10;
  expect(hasEffectDefeat(s,'p2')).toBe(true);
  r.advanceToNextDecision();
  const choice=r.state.abilityRuntime!.pendingDecision!;
  expect(choice.target.id).toBe('participant-dispute');
  expect(hasEffectDefeat(r.state,owner)).toBe(false);
  dispatch(r,owner,{type:'choose_target',decisionId:choice.id,selectedIds:['decline']});
  expect(cards(r,'discard').filter(c=>c.definitionId===id)).toHaveLength(3);
  expect(r.state.abilityRuntime!.participantEffectDefeats).toEqual([expect.objectContaining({targetPlayerId:owner})]);
  expect(hasEffectDefeat(r.state,owner)).toBe(true);
  expect(hasEffectDefeat(r.state,'p2')).toBe(true);
  expect(effectDefeatedPlayerIds(r.state,'miyama_town')).toContain(owner);
  expect(effectDefeatedPlayerIds(r.state,'shinto')).toContain('p2');
  expect(effectDefeatedPlayerIds(r.state,'miyama_town')).not.toContain('p2');
  expect(validEffectDefeatState(r.state)).toBe(true);
  r=signed(r);
  expect(hasEffectDefeat(r.state,owner)).toBe(true);
  expect(hasEffectDefeat(r.state,'p2')).toBe(true);
  expect(r.state.abilityRuntime!.events.filter(e=>e.type==='round_start_player_defeat_assigned')).toHaveLength(1);
  expect(r.state.abilityRuntime!.events.filter(e=>e.type==='participant_effect_defeat_assigned')).toHaveLength(1);
},60_000);
