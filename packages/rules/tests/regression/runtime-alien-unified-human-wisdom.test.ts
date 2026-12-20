import { calculateCardPower } from '../../src/ability/interpreter';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import { resolveBattlefield, projectCurrentPlayerPowerBreakdowns } from '../../src/core/combat-resolver';
import { situationById } from '../../src/core/match-situations';
import { expect, it } from 'vitest';
import type { HumanWisdomAttack } from '../../src/ability/event-unified-human-wisdom';

const luck={instanceId:'luck1',definitionId:'basic.luck',attributes:['特殊'],power:2,raisedByEnvironment:false};
const strength={instanceId:'strength1',definitionId:'basic.strength.2',attributes:['力量'],power:4,raisedByEnvironment:true};

it('requires two physical attacks and evaluates four printed conditions independently',async()=>{
  const { humanWisdomConditions }=await import('../../src/ability/event-unified-human-wisdom');
  const conditions=(...attacks:HumanWisdomAttack[])=>humanWisdomConditions(attacks);
  expect(conditions(luck)).toEqual([]);
  expect(conditions(luck,{...luck})).toEqual([]);
  expect(conditions(luck,strength)).toEqual(['limited_attributes','same_parity','includes_luck','environment_increase']);
  expect(conditions({...luck,definitionId:'card.luck'}, {...strength,power:3,raisedByEnvironment:false}))
    .toEqual(['limited_attributes','includes_luck']);
  expect(conditions({...luck,definitionId:'basic.agility.2',attributes:['敏捷','魔术']},strength))
    .toEqual(['same_parity','environment_increase']);
});

it('adds each satisfied condition to the real shared total, leaving zero-power, closed and unplayed cards distinct', async () => {
  const state=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true}).state;
  const target=state.players[0]!;
  target.locationId='miyama_town';
  state.eventPlacements=[{eventCardId:'event.alien_god.unified_human_wisdom',locationId:'miyama_town',visibility:{scope:'public'},battleModifiers:[]}];
  state.currentSituationCardId='situation.perfect_flow';
  state.currentSituationModifiers=situationById.get(state.currentSituationCardId)!.battleModifiers;
  const runtime=state.abilityRuntime!, round=state.round.roundNumber;
  for (const id of ['basic.luck','basic.magecraft.2','basic.strength.3']) {
    state.cards.push({instanceId:id,definitionId:id,ownerPlayerId:target.id,controllerPlayerId:target.id,zone:'attack_area',visibility:{scope:'public'}});
    runtime.cardState[id]={active:true,faceDown:false,playedRound:round};
  }
  // Power zero remains eligible; the third card only entered the zone and was never played.
  runtime.cardState['basic.luck']!.roundPowerBonus={round,amount:-4,sourceAbilityId:'formal-power-layer-fixture'};
  runtime.attackPlayFacts=['basic.luck','basic.magecraft.2','basic.luck'].map(id=>
    ({instanceId:id,definitionId:id,playerId:target.id,round,faceDown:false}));
  const situationEvent='event.alien_god.unified_human_wisdom';
  const result=()=>resolveBattlefield(state,{battlefieldId:'miyama_town'}).nextState.battleResults.at(-1)!;
  const rows=()=>result().participantBreakdowns.find(p=>p.playerId===target.id)!.modifiers.filter(m=>m.payload?.sourceId===situationEvent);
  expect(rows().map(r=>r.value)).toEqual([3,3,3,3]);
  expect(calculateCardPower(state,'basic.luck').value).toBe(0);
  const oldEnvironment=state.currentSituationModifiers;
  state.currentSituationModifiers=[];
  expect(rows().map(r=>r.value)).toEqual([3,3,3]);
  state.currentSituationModifiers=oldEnvironment;
  const projected=projectCurrentPlayerPowerBreakdowns(state,[target.id])[target.id]!;
  expect(projected.effectivePower).toBe(result().participantBreakdowns.find(p=>p.playerId===target.id)!.effectivePower);
  expect(projected.modifiers.filter(row=>row.label.startsWith('人智统合真国：')).map(row=>row.value)).toEqual([3,3,3,3]);
  const ordinaryMaster=target.masterCardId;
  const alien='master.u-olga-marie';
  const existing=runtime.pack.characters![ordinaryMaster!]!;
  runtime.pack={...runtime.pack,characters:{...runtime.pack.characters,[alien]:{...existing,id:alien,
    publicInformation:{...existing.publicInformation,initialRoster:'replacement_only'}}}};
  target.masterCardId=alien;
  expect(rows().map(r=>r.value)).toEqual([5,5,5,5]);
  target.masterCardId=ordinaryMaster;
  runtime.cardState['basic.luck']!.roundPowerBonus={round,amount:-3,sourceAbilityId:'formal-power-layer-fixture'};
  expect(rows()).toHaveLength(3);
  runtime.cardState['basic.luck']!.active=false;
  expect(rows()).toEqual([]);
  runtime.cardState['basic.luck']!.active=true;
  state.eventPlacements[0]!.visibility={scope:'hidden_until_trigger'};
  expect(rows()).toEqual([]);
  state.eventPlacements[0]!.visibility={scope:'public'};
  state.eventPlacements[0]!.locationId='shinto';
  expect(rows()).toEqual([]);
});
