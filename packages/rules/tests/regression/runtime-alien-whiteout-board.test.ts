import { expect, it } from 'vitest';
import { announceEventPlacementReveal, dispatchAbilityCommand, getLegalActions } from '../../src/ability/interpreter';
import { ALIEN_CLIMAX_IDS, ALIEN_GOD_MASTER } from '../../src/ability/olga-olive-branch';
import { LAST_LAUGH } from '../../src/ability/event-reward-routing';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';

it('keeps shared Whiteout board rewards and terrain unconditional before and after a private election', () => {
  const session=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true});
  const s=session.state;
  const [alien,other]=s.players;
  alien!.masterCardId=ALIEN_GOD_MASTER;
  s.round={...s.round,roundNumber:9,activePhase:'action'};
  s.currentSituationCardId=ALIEN_CLIMAX_IDS[0];
  Object.assign((s as typeof s & {modeState:object}).modeState,{currentSituationIsClimax:true});
  s.abilityRuntime!.responseWindows=[];
  const terrain='event.midsummer.sea_flier', hidden='event.moon_holy_grail.intimidation';
  s.eventPlacements=[LAST_LAUGH,terrain,hidden].map((eventCardId,i)=>({
    eventCardId,ruleInstanceId:'event-rule-'+(5000+i),locationId:'miyama_town',
    visibility:i===2?{scope:'owner_only',ownerPlayerId:alien!.id}:{scope:'public'},battleModifiers:[],victoryPoints:4,
  }));
  announceEventPlacementReveal(s,0);
  const viewers=[alien!.id,other!.id,'spectator:board'];
  const shared=()=>viewers.map(id=>{
    const row=session.projectToClientState(id).view.boardLocations!.miyama_town!;
    return {effects:row.effects,sources:row.eventSources,terrain:row.terrain?.map(x=>[x.printed,x.adjustedBase])};
  });
  const before=shared();
  for(const row of before) {
    expect(row.effects.filter(e=>e.sourceId===LAST_LAUGH)).toEqual([{kind:'event_vp',sourceId:LAST_LAUGH,value:4}]);
    expect(row.effects.filter(e=>e.sourceId===terrain)).toEqual([{kind:'event_vp',sourceId:terrain,value:4}]);
    expect(row.terrain?.length).toBeGreaterThan(0);
    expect(row.terrain?.every(([printed,base])=>printed===base)).toBe(true);
    expect(JSON.stringify(row)).not.toContain(hidden);
  }
  const offer=getLegalActions(s,alien!.id).find(a=>a.type==='resolve_response'&&a.abilityId==='whiteout.avoid_event');
  if(offer?.type!=='resolve_response') throw new Error('expected private Whiteout option');
  expect(dispatchAbilityCommand(s,alien!.id,offer).ok).toBe(true);
  expect(shared()).toEqual(before);
});
