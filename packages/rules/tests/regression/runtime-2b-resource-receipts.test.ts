import { expect, it } from 'vitest';
import { processAbilityEvent } from '../../src/index';
import { active, fixture, player } from '../acceptance/seven-roster-test-helpers';

it.each([10, 11, 12])('records Artoria Caster S5 actual mana or VP settlement from mana %i', mana => {
  const { session, playerId, sourceId } = fixture('servant.artoriac.skill.sc-artoriac-5');
  const abilityId = 'sc-artoriac-5.gain-mana-or-vp';
  active(session, sourceId);
  player(session, playerId).mana = mana;
  const beforeVp = player(session, playerId).vp;
  const start = session.state.abilityRuntime!.events.length;
  expect(session.dispatchPlayerAction(playerId, {type:'activate_ability',cardInstanceId:sourceId,abilityId}).ok).toBe(true);
  expect(player(session, playerId).mana).toBe(Math.min(12, mana + 2));
  expect(player(session, playerId).vp).toBe(beforeVp + (mana === 12 ? 2 : 0));
  const events = session.state.abilityRuntime!.events.slice(start).filter(e => e.sourceCardId === sourceId && e.abilityId === abilityId);
  const resource = mana < 12 ? 'mana' : 'victory_points';
  expect(events.filter(e=>e.resource===resource&&e.playerId===playerId)).toEqual([expect.objectContaining({
    before:mana<12?mana:beforeVp,after:mana<12?12:beforeVp+2,delta:mana<12?12-mana:2,
  })]);
});

it('records actual mana and seal resets when the False Attendant Book master asset is unavailable', () => {
  const {session,playerId}=fixture('master.shinji.skill.clown');
  const state=session.state;
  const p=player(session,playerId);
  const book=state.cards.find(c=>c.ownerPlayerId===playerId&&c.definitionId==='master.shinji.skill.false-attendant-book')!;
  expect(book).toBeDefined();
  expect(state.players.some(p=>p.masterCardId==='master.sakura')).toBe(false);
  // This fixture models an old pack without the character asset, not simply an empty Sakura seat.
  const runtime=state.abilityRuntime!;
  const characters={...runtime.pack.characters};
  delete characters['master.sakura'];
  runtime.pack={...runtime.pack,characters};
  expect(state.abilityRuntime!.pack.cards['master.sakura']).toBeUndefined();
  const start=state.abilityRuntime!.events.length;
  p.mana=11;
  (p as unknown as {commandSpells:number}).commandSpells=0;
  processAbilityEvent(state,{id:'invariant-empty-shinji-seals',type:'after_controller_loses_all_command_seals',playerId});
  expect(player(session,playerId).mana).toBe(4);
  expect((player(session,playerId) as unknown as {commandSpells:number}).commandSpells).toBe(2);
  expect(state.log).toContainEqual(expect.objectContaining({type:'replacement_missing_master_asset'}));
  const facts=state.abilityRuntime!.events.slice(start).filter(r=>r.sourceCardId===book.instanceId&&r.playerId===playerId&&r.resource);
  expect(facts).toEqual([
    expect.objectContaining({resource:'mana',before:11,after:4,delta:-7,abilityId:expect.any(String)}),
    expect.objectContaining({resource:'command_seals',before:0,after:2,delta:2,abilityId:expect.any(String)}),
  ]);
});
