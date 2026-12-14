import { expect, it } from 'vitest';
import type { GameState } from '../src/schema/game';
import { createSuperiorFirepowerCopy, SUPERIOR_FIREPOWER } from '../src/ability/superior-firepower';
import { dissolveTemporaryAttacks, effectiveCardDefinition, validTemporaryAttackState } from '../src/ability/temporary-attacks';

it.each(['basic_attack','servant_attack'])('copies only the printed face of %s and expires with the exact source', (cardType) => {
  const face = { basePower: 3, attributes: ['力量'] };
  const original = { instanceId:'basic', definitionId:'basic', ownerPlayerId:'a', controllerPlayerId:'a',
    zone:'attack_area', visibility: { scope:'public' } };
  const s = {
    round:{ activePhase:'action', roundNumber:1 }, players:[{ id:'a', locationId:'shinto', status:'active' }],
    cards:[original, {...original, instanceId:'dark', visibility:{scope:'private'}}],
    eventPlacements:[{ locationId:'shinto', eventCardId:SUPERIOR_FIREPOWER, ruleInstanceId:'neutral-1', visibility:{scope:'public'} }],
    abilityRuntime:{ pack:{ cards:{ basic:{id:'basic',name:'Basic',cardType, mode:'automatic',cardFace:face,abilities:[]} },
      eventRules:{ [SUPERIOR_FIREPOWER]:{cardType:'event',mode:'automatic'} } },
      cardState:{ basic:{active:true,attributeOverrides:['特殊']}, dark:{active:true,faceDown:true} },
      events:[], abilityUsage:{}, ongoingEffects:[], responseWindows:[],hostRequests:[] },
  } as unknown as GameState;
  const make = (id:string) => createSuperiorFirepowerCopy(s,'a','neutral-1',id,()=>true,()=>['特殊'],()=> 'temporary-attack-1');
  expect(make('dark')).toBeUndefined();
  expect(make('basic')).toBe('temporary-attack-1');
  expect(make('basic')).toBeUndefined();
  expect(effectiveCardDefinition(s,'temporary-attack-1')?.cardFace).toEqual(face);
  expect(validTemporaryAttackState(s)).toBe(true);
  const snapshot = structuredClone(s);
  snapshot.abilityRuntime!.cardState['temporary-attack-1']!.temporaryAttack!.basePower = 9;
  expect(validTemporaryAttackState(snapshot)).toBe(false);
  s.eventPlacements = [];
  dissolveTemporaryAttacks(s);
  expect(s.cards.map(c=>c.instanceId)).toEqual(['basic','dark']);
});
