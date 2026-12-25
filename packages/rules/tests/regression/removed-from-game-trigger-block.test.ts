import { describe, expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession } from '../../src/match-session';
import {
  collectTriggeredAbilities,
  getLegalActions,
  processAbilityEvent,
} from '../../src/ability/interpreter';

const AUTH = {
  persistenceSecret: 'removed-from-game-trigger-block-test',
  persistenceScope: 'removed-from-game-trigger-block-test',
};
const SEATS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const SERVANTS = Object.entries(pack.rules.decks)
  .filter(([, deck]) => deck.length === 12)
  .slice(0, 7)
  .map(([id]) => id);
const MASTERS = [
  'master.shinji',
  'master.bazett',
  'master.kayneth',
  'master.kiritsugu',
  'master.maiya',
  'master.gatou',
  'master.irisviel',
];

function createShinjiSession() {
  const session = new MatchSession({
    ...AUTH,
    seed: 20261225,
    startingMasterIds: MASTERS,
    startingServantIds: SERVANTS,
    humanPlayerIds: SEATS,
    preserveRosterOrder: true,
  });
  for (let i = 0; i < 40; i++) {
    const rt = session.state.abilityRuntime!;
    if (!rt.pendingDecision && rt.responseWindows.length === 0) break;
    const res = rt.pendingDecision
      ? session.dispatchPlayerAction(rt.pendingDecision.controllerId, {
          type: 'choose_target',
          decisionId: rt.pendingDecision.id,
          selectedIds: rt.pendingDecision.candidates.slice(0, rt.pendingDecision.min),
        })
      : session.dispatchPlayerAction(rt.responseWindows[0]!.controllerId, {
          type: 'decline_this_window',
          windowId: rt.responseWindows[0]!.id,
        });
    expect(res.ok).toBe(true);
  }
  return session;
}

describe('removed_from_game and outside_game cards never trigger or activate abilities', () => {
  it('blocks retired Shinji clown and drain-command skills after moving to removed_from_game', () => {
    const session = createShinjiSession();
    const state = session.state;
    const shinji = state.players.find(p => p.masterCardId === 'master.shinji')!;
    const clown = state.cards.find(
      c => c.ownerPlayerId === shinji.id && c.definitionId === 'master.shinji.skill.clown',
    )!;
    const drain = state.cards.find(
      c => c.ownerPlayerId === shinji.id && c.definitionId === 'master.shinji.skill.drain-command',
    )!;

    // Simulate post-False-Attendant-Book replacement: Shinji retired to Sakura with 2 seals
    shinji.masterCardId = 'master.sakura';
    (shinji as { commandSpells?: number }).commandSpells = 2;
    clown.zone = 'removed_from_game';
    drain.zone = 'removed_from_game';
    if (state.abilityRuntime!.cardState[clown.instanceId]) {
      state.abilityRuntime!.cardState[clown.instanceId]!.active = false;
    }
    if (state.abilityRuntime!.cardState[drain.instanceId]) {
      state.abilityRuntime!.cardState[drain.instanceId]!.active = false;
    }

    // 1. Battle loss must NOT trigger removed clown.lose-command-seal
    const lossEvent = {
      id: `test-loss:${state.round.roundNumber}:${shinji.id}`,
      type: 'after_controller_loses_battle' as const,
      playerId: shinji.id,
      battlefieldId: 'shinto' as const,
      battleParticipantIds: [shinji.id, 'p2'],
    };
    const triggeredOnLoss = collectTriggeredAbilities(state, lossEvent);
    expect(triggeredOnLoss.some(t => t.abilityId === 'clown.lose-command-seal')).toBe(false);
    processAbilityEvent(state, lossEvent);
    expect((shinji as { commandSpells?: number }).commandSpells).toBe(2);

    // 2. Deploying / entering miyama_town must NOT trigger removed drain-command
    const manaBefore = shinji.mana;
    const deployEvent = {
      id: `test-deploy-miyama:${state.round.roundNumber}:${shinji.id}`,
      type: 'after_player_deployed_to_location' as const,
      playerId: shinji.id,
      locationId: 'miyama_town' as const,
      locationChanged: true,
    };
    const enterEvent = {
      id: `test-enter-miyama:${state.round.roundNumber}:${shinji.id}`,
      type: 'after_controller_enters_location' as const,
      playerId: shinji.id,
      locationId: 'miyama_town' as const,
      locationChanged: true,
    };
    expect(
      collectTriggeredAbilities(state, deployEvent).some(t => t.abilityId === 'drain-command.deploy-miyama'),
    ).toBe(false);
    expect(
      collectTriggeredAbilities(state, enterEvent).some(t => t.abilityId === 'drain-command.enter-miyama'),
    ).toBe(false);
    processAbilityEvent(state, deployEvent);
    processAbilityEvent(state, enterEvent);
    expect(shinji.mana).toBe(manaBefore);
  });

  it('blocks phase_action activation for cards in removed_from_game or outside_game', () => {
    const session = createShinjiSession();
    const state = session.state;
    const shinji = state.players.find(p => p.masterCardId === 'master.shinji')!;
    const seal = state.cards.find(
      c => c.ownerPlayerId === shinji.id && c.definitionId === 'master.shinji.command-spell',
    )!;
    state.round.activePhase = 'action';
    state.round.prioritySeat = shinji.seat;

    seal.zone = 'removed_from_game';
    expect(
      getLegalActions(state, shinji.id).some(
        a => a.type === 'activate_ability' && a.cardInstanceId === seal.instanceId,
      ),
    ).toBe(false);
    const rejectedRemoved = session.dispatchPlayerAction(shinji.id, {
      type: 'activate_ability',
      cardInstanceId: seal.instanceId,
      abilityId: 'command-spell.gain-mana',
    });
    expect(rejectedRemoved.ok).toBe(false);

    seal.zone = 'outside_game';
    expect(
      getLegalActions(state, shinji.id).some(
        a => a.type === 'activate_ability' && a.cardInstanceId === seal.instanceId,
      ),
    ).toBe(false);
  });
});
