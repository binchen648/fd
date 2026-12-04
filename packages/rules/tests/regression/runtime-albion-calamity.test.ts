import { describe, expect, it } from 'vitest';
import {
  advanceAbilityPhase, calculateCardPower, initializeAbilityRuntime, initializeActionTurns,
} from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import type { CardInstance } from '../../src/schema/card';
import { createSeededGameState } from '../../src/tools/seeded-state';

const cardId = 'servant.albion.skill.sc-albion-2';
const originId = 'servant.melusine.skill.sc-melusine-1';
const marker = 'sc-albion-2.first-move-calamity';
const print = '<每局游戏限一次>\n被动：当你于每回合第一次进行移动后，此攻击获得等于你移动距离的威力直至游戏结束。';
const playTiming = { phase: 'action', window: 'controller_play_card_window' };
const options = { humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2', 'p3'],
  restorePackKind: 'trusted_authoring_fixture', persistenceSecret: 'albion-calamity-native-fixture' } as const;

function setup(mode: 'original' | 'near-match' | 'no-native-origin' = 'original') {
  const pack = loadAuthoringJson({
    schemaVersion: 'fd-card-authoring-v1', id: 'fixture.albion', name: 'Albion native Calamity',
    cards: [
      { id: originId, name: '光之地平线', cardType: 'servant_skill', playTiming: {"mode":"ability_only"}, abilities: [] },
      { id: cardId, name: '炎之灾厄', cardType: 'servant_skill', playTiming,
        cardFace: { typeLabel: '宝具', attributes: ['宝具'], cost: 0, basePower: 7 },
        playRequirements: [{ type: 'skill_zone_mana_at_least', value: 8 }],
        abilities: [{ id: marker, kind: 'passive', printedClause: print, activation: {}, effects: [],
          ...(mode === 'near-match' ? { conditions: [{ type: 'controller_mana_at_least', value: 99 }] } : {}),
          limit: { type: 'per_game', uses: 1, scope: 'this_card' },
          execution: { mode: 'automatic', allowedOperations: [] } }] },
      { id: 'fixture.albion.basic', name: 'Strength', cardType: 'basic_attack', playTiming,
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 3 }, abilities: [] },
    ],
  });
  expect(pack.report).toEqual([]);
  const state = createSeededGameState({ activeSeats: [1, 2, 3] });
  state.round.activePhase = 'action';
  state.round.prioritySeat = 1;
  state.players[0]!.servantCardId = 'servant.albion';
  state.players[0]!.locationId = 'magic_workshop';
  state.players[0]!.mana = 20;
  for (const p of state.players.slice(1)) p.locationId = 'shinto';
  const put = (instanceId: string, definitionId: string, zone: CardInstance['zone']): CardInstance =>
    ({ instanceId, definitionId, zone, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } });
  state.cards = [put('origin', originId, 'removed_from_game'), {
    ...put('calamity', cardId, 'skill'), ...(mode === 'no-native-origin' ? {} : { generatedBy: 'origin' }),
  }, put('ordinary', 'fixture.albion.basic', 'hand')];
  initializeAbilityRuntime(state, pack);
  initializeActionTurns(state);
  const session = new MatchSession(options, false);
  session.state = state;
  return session;
}

function move(session: MatchSession) {
  const command = session.getPlayerView('p1').legalActions.find(action => action.type === 'normal_move');
  expect(command).toBeDefined();
  expect(session.dispatchPlayerAction('p1', command!).ok).toBe(true);
  expect(session.state.abilityRuntime!.movementDistanceThisRound.p1).toBe(1);
  return command!;
}
const permanent = (session: MatchSession) => session.state.abilityRuntime!.cardState.calamity?.permanentPowerBonus;

describe('Albion Calamity exact native movement', () => {
  it('uses first movement per round, preserves power across authenticated recovery and pays no mana on the marked attack', () => {
    let session = setup();
    const first = move(session);
    expect(permanent(session)).toBe(1);
    expect(session.state.cards.find(c => c.instanceId === 'calamity')?.visibility.scope).toBe('public');
    expect(session.state.cards.find(c => c.instanceId === 'ordinary')?.visibility.scope).toBe('owner_only');
    expect(session.dispatchPlayerAction('p1', first).ok).toBe(false);
    expect(permanent(session)).toBe(1);
    session = restoreMatchSession(session.serializeSession(), options);
    expect(permanent(session)).toBe(1);
    const s = session.state;
    advanceAbilityPhase(s, 'action', 2);
    s.players[0]!.locationId = 'magic_workshop';
    initializeActionTurns(s);
    move(session);
    expect(permanent(session)).toBe(2);
    for (const cardInstanceId of ['calamity', 'ordinary']) {
      expect(session.dispatchPlayerAction('p1', {type:'stage_attack_card',cardInstanceId,faceDown:false}).ok).toBe(true);
    }
    expect(session.dispatchPlayerAction('p1', {type:'confirm_staged_attack'}).ok).toBe(true);
    expect(s.abilityRuntime!.cardState.calamity).toMatchObject({permanentPowerBonus:2,paidManaOnPlay:0,removeAtRoundEnd:true});
    expect(calculateCardPower(s, 'calamity').value).toBe(9);
    expect(s.abilityRuntime!.events.filter(e=>e.type==='source_card_revealed'&&e.sourceCardId==='calamity')).toHaveLength(1);
  });
  it.each(['near-match','no-native-origin'] as const)('ignores %s without showing the private skill', mode => {
    const session = setup(mode);
    move(session);
    expect(permanent(session)).toBeUndefined();
    expect(session.state.cards.find(c=>c.instanceId==='calamity')?.visibility.scope).toBe('owner_only');
  });
});
