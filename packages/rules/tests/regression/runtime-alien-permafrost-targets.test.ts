import { expect, it } from 'vitest';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import { resolveBattlefield } from '../../src/core/combat-resolver';

const eventId='event.alien_god.permafrost_empire';
const alienId='master.u-olga-marie';

it('takes action-independent targets only from public placement and a committed actual battle result',async()=>{
  const { permafrostTargets }=await import('../../src/ability/event-permafrost-empire');
  const state=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true}).state;
  const [winner,loser,away,alien]=state.players;
  winner!.locationId=loser!.locationId='miyama_town';
  away!.locationId=alien!.locationId='magic_workshop';
  // This proves the already developed replacement-only role, not actual formal admission.
  const runtime=state.abilityRuntime!;
  const original=runtime.pack.characters![alien!.masterCardId!]!;
  runtime.pack={...runtime.pack,characters:{...runtime.pack.characters,[alienId]:{...original,id:alienId,
    publicInformation:{...original.publicInformation,initialRoster:'replacement_only'}}}};
  alien!.masterCardId=alienId;
  state.eventPlacements=[{eventCardId:eventId,locationId:'miyama_town',visibility:{scope:'public'},battleModifiers:[]}];
  const result=resolveBattlefield(state,{battlefieldId:'miyama_town',participants:[
    {playerId:winner!.id,totalPower:20},{playerId:loser!.id,totalPower:1},
  ]}).nextState.battleResults.at(-1)!;
  const source=state.eventPlacements[0]!;
  const penalty=permafrostTargets(state,source,[result]);
  expect(penalty).toContain(loser!.id);
  expect(penalty).toContain(away!.id);
  expect(penalty).not.toContain(winner!.id);
  expect(penalty).not.toContain(alien!.id);
  expect(new Set(penalty).size).toBe(penalty.length);
  expect(permafrostTargets(state,source,[])).toContain(away!.id);
  expect(permafrostTargets(state,source,[])).not.toContain(loser!.id);
  source.visibility={scope:'hidden_until_trigger'};
  expect(permafrostTargets(state,source,[result])).toEqual([]);
});
