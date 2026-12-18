import { expect, it } from 'vitest';
import { createPostOpeningSession, humans, playPair, dispatch, choose } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';

const auth={persistenceSecret:'p04-staff-test-only',persistenceScope:'p04-staff'};
const id='servant.artoriac.skill.sc-artoriac-2';

it('keeps the Caster staff deck-top selection out of raw peer and spectator projections',()=>{
  const session=createPostOpeningSession({...auth,seed:20260907,humanPlayerIds:humans});
  const state=session.state;
  const source=state.cards.find(c=>c.definitionId===id)!;
  const owner=source.ownerPlayerId;
  const other=state.players.find(p=>p.id!==owner)!.id;
  state.eventPlacements=[]; state.currentSituationModifiers=[];
  for(const p of state.players) {
    p.mana=12;
    p.locationId=p.id===owner?'miyama_town':'magic_workshop';
  }
  advanceAbilityPhase(state,'action');
  state.round.prioritySeat=state.players.find(p=>p.id===owner)!.seat;
  dispatch(session,owner,{type:'skip_normal_move'});
  playPair(session,owner,source.instanceId);
  dispatch(session,owner,{type:'activate_ability',cardInstanceId:source.instanceId,
    abilityId:'sc-artoriac-2.pay-x-look-x-plus-two',variables:{X:0}});
  const looked=state.cards.filter(c=>c.zone==='looked_cards'&&c.ownerPlayerId===owner);
  expect(looked).toHaveLength(2);
  expect(looked.every(c=>c.visibility.scope==='owner_only')).toBe(true);
  const ids=looked.map(c=>c.instanceId);
  const restored=restoreMatchSession(session.serializeSession(),auth);
  for(const current of [session,restored]){
    expect(current.getPlayerView(owner).pendingDecision?.candidates).toEqual(expect.arrayContaining(ids));
    expect(current.projectToClientState(owner).zones.find(z=>z.id==='generated_cards')?.cardIds).toEqual(expect.arrayContaining(ids));
    for(const viewer of [other,'spectator']){
      const raw=current.projectToClientState(viewer);
      expect(raw.pendingDecision).toBeUndefined();
      expect.soft(raw.zones.find(z=>z.id==='generated_cards')?.cardIds).toEqual([]);
      for(const instance of ids) expect.soft(JSON.stringify(raw)).not.toContain(instance);
    }
  }
  choose(restored,owner,[ids[0]!]);
  expect(restored.state.cards.find(c=>c.instanceId===ids[0])?.zone).toBe('hand');
  expect(restored.state.cards.find(c=>c.instanceId===ids[1])?.zone).toBe('discard');
  for(const viewer of [other,'spectator']){
    const raw=restored.projectToClientState(viewer);
    expect(raw.zones.find(z=>z.id==='generated_cards')?.cardIds).toEqual([]);
    expect(JSON.stringify(raw)).not.toContain(ids[0]);
  }
});
