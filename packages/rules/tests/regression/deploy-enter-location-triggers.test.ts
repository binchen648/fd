import { describe, expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession } from '../../src/match-session';
import { advanceAbilityPhase, processAbilityEvent } from '../../src/ability/interpreter';
import { projectCurrentPlayerPowerBreakdowns } from '../../src/core/combat-resolver';

const AUTH = {
  persistenceSecret: 'deploy-enter-location-test',
  persistenceScope: 'deploy-enter-location-test',
};
const SEATS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const REQUIRED_SERVANTS = [
  'servant.barghest',
  'servant.ozymandias',
  'servant.jaguarman',
  'servant.leonidas',
];
const EXTRA_SERVANTS = Object.entries(pack.rules.decks)
  .filter(([id, deck]) => deck.length === 12 && !REQUIRED_SERVANTS.includes(id))
  .slice(0, 3)
  .map(([id]) => id);
const DEFAULT_SERVANTS = [...REQUIRED_SERVANTS, ...EXTRA_SERVANTS];
const DEFAULT_MASTERS = [
  'master.shinji',
  'master.chaos',
  'master.bazett',
  'master.kayneth',
  'master.kiritsugu',
  'master.maiya',
  'master.gatou',
];

function settleOpening(session: MatchSession) {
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
}

function createDeploySession(masters = DEFAULT_MASTERS, servants = DEFAULT_SERVANTS) {
  const session = new MatchSession({
    ...AUTH,
    seed: 20261224,
    startingMasterIds: masters,
    startingServantIds: servants,
    humanPlayerIds: SEATS,
  });
  settleOpening(session);
  return session;
}

function deployTo(
  session: MatchSession,
  playerId: string,
  locationId: 'miyama_town' | 'shinto' | 'magic_workshop',
) {
  const player = session.state.players.find(p => p.id === playerId)!;
  delete player.locationId;
  advanceAbilityPhase(session.state, 'advance', session.state.round.roundNumber);
  session.state.round.prioritySeat = player.seat;
  const res = session.dispatchPlayerAction(playerId, {
    type: 'deploy_player',
    locationId,
  });
  expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
}

describe('deploy_player triggers for 「进入…」 abilities', () => {
  it('master.shinji.skill.drain-command gains 1 mana when deploying to miyama_town', () => {
    const session = createDeploySession();
    const shinji = session.state.players.find(p => p.masterCardId === 'master.shinji')!;
    shinji.locationId = 'shinto';
    const drainCard = session.state.cards.find(
      c => c.ownerPlayerId === shinji.id && c.definitionId === 'master.shinji.skill.drain-command',
    )!;
    drainCard.zone = 'skill';
    drainCard.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[drainCard.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
    };

    const manaBefore = shinji.mana;
    deployTo(session, shinji.id, 'miyama_town');
    const shinjiAfter = session.state.players.find(p => p.id === shinji.id)!;
    expect(shinjiAfter.mana).toBe(manaBefore + 1);
  });

  it('master.chaos.skill.s5 (潜影) applies -5 totalPower to opponents deploying to Chaos location afterward', () => {
    const session = createDeploySession();
    const chaos = session.state.players.find(p => p.masterCardId === 'master.chaos')!;
    const opponent = session.state.players.find(p => p.masterCardId === 'master.bazett')!;
    chaos.locationId = 'shinto';
    opponent.locationId = 'shinto';

    const shadowCard = session.state.cards.find(
      c => c.ownerPlayerId === chaos.id && c.definitionId === 'master.chaos.skill.s5',
    )!;
    shadowCard.zone = 'attack_area';
    shadowCard.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[shadowCard.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
    };

    // Give opponent an active 5-power attack card so -5 reduction is directly observable
    const oppBasic = session.state.cards.find(
      c => c.controllerPlayerId === opponent.id && c.zone === 'deck',
    )!;
    oppBasic.definitionId = 'basic.strength.5';
    oppBasic.zone = 'attack_area';
    oppBasic.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[oppBasic.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
    };

    deployTo(session, chaos.id, 'miyama_town');
    deployTo(session, opponent.id, 'miyama_town');

    const breakdown = projectCurrentPlayerPowerBreakdowns(session.state, [opponent.id])[opponent.id]!;
    expect(breakdown.basePower).toBe(3);
    expect(breakdown.effectivePower).toBe(0);
    expect(breakdown.modifiers.some(m => m.value === -5)).toBe(true);
  });

  it('servant.barghest.skill.sc-barghest-3 closes when controller deploys to magic_workshop', () => {
    const session = createDeploySession();
    const barghestPlayer = session.state.players.find(p => p.servantCardId === 'servant.barghest')!;
    barghestPlayer.locationId = 'shinto';

    const card = session.state.cards.find(
      c => c.ownerPlayerId === barghestPlayer.id && c.definitionId === 'servant.barghest.skill.sc-barghest-3',
    )!;
    card.zone = 'attack_area';
    card.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[card.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
    };

    deployTo(session, barghestPlayer.id, 'magic_workshop');
    expect(session.state.abilityRuntime!.cardState[card.instanceId]!.active).toBe(false);
  });

  it('servant.ozymandias.skill.sc-ozymandias-2 drains 2 mana when opponent deploys to Ozymandias battlefield', () => {
    const session = createDeploySession();
    const ozyPlayer = session.state.players.find(p => p.servantCardId === 'servant.ozymandias')!;
    const opponent = session.state.players.find(p => p.id !== ozyPlayer.id)!;
    ozyPlayer.locationId = 'shinto';
    opponent.locationId = 'magic_workshop';
    opponent.mana = 5;

    const sphinx = session.state.cards.find(
      c => c.ownerPlayerId === ozyPlayer.id && c.definitionId === 'servant.ozymandias.skill.sc-ozymandias-2',
    )!;
    sphinx.zone = 'attack_area';
    sphinx.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[sphinx.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
    };

    deployTo(session, opponent.id, 'shinto');
    const opponentAfter = session.state.players.find(p => p.id === opponent.id)!;
    expect(opponentAfter.mana).toBe(3);
  });

  it('servant.jaguarman.skill.sc-jaguarman-2 opens optional join window when controller deploys to recon', () => {
    const session = createDeploySession();
    const jaguarPlayer = session.state.players.find(p => p.servantCardId === 'servant.jaguarman')!;
    jaguarPlayer.locationId = 'shinto';

    const card = session.state.cards.find(
      c => c.ownerPlayerId === jaguarPlayer.id && c.definitionId === 'servant.jaguarman.skill.sc-jaguarman-2',
    )!;
    card.zone = 'skill';
    card.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[card.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
    };

    jaguarPlayer.locationId = 'recon';
    processAbilityEvent(session.state, {
      id: 'test-deploy-recon',
      type: 'after_player_deployed_to_location',
      playerId: jaguarPlayer.id,
      locationId: 'recon',
      locationChanged: true,
    });
    const window = session.state.abilityRuntime!.responseWindows.find(
      w => w.controllerId === jaguarPlayer.id && w.choices.some(ch => ch.abilityId === 'sc-jaguarman-2.recon-join-deploy'),
    );
    expect(window).toBeDefined();
    const accept = session.dispatchPlayerAction(jaguarPlayer.id, {
      type: 'resolve_response',
      windowId: window!.id,
      cardInstanceId: card.instanceId,
      abilityId: 'sc-jaguarman-2.recon-join-deploy',
    });
    expect(accept.ok, JSON.stringify(accept.rejection)).toBe(true);
    const cardAfter = session.state.cards.find(c => c.instanceId === card.instanceId)!;
    expect(cardAfter.zone).toBe('attack_area');
  });

  it('movement-only abilities (e.g. servant.leonidas.skill.sc-leonidas-1) do NOT trigger on deploy_player', () => {
    const session = createDeploySession();
    const leoPlayer = session.state.players.find(p => p.servantCardId === 'servant.leonidas')!;
    leoPlayer.locationId = 'shinto';

    const card = session.state.cards.find(
      c => c.ownerPlayerId === leoPlayer.id && c.definitionId === 'servant.leonidas.skill.sc-leonidas-1',
    )!;
    card.zone = 'attack_area';
    card.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[card.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
    };

    deployTo(session, leoPlayer.id, 'miyama_town');
    expect(session.state.abilityRuntime!.cardState[card.instanceId]!.active).toBe(true);
  });

  it('static guard: every 「进入」 ability listening to after_controller_enters_location also has a sibling after_player_deployed_to_location ability', () => {
    const violations: string[] = [];
    for (const [cardId, card] of Object.entries(pack.rules.cards)) {
      const abilities = (card as { abilities?: Array<{ id: string; printedClause?: string; activation?: { trigger?: string } }> }).abilities ?? [];
      const hasDeployTrigger = abilities.some(
        a => a.activation?.trigger === 'after_player_deployed_to_location',
      );
      for (const ability of abilities) {
        if (ability.activation?.trigger !== 'after_controller_enters_location') continue;
        const clause = ability.printedClause ?? '';
        // Movement-only abilities explicitly say 移动 and do not say 进入
        const isMovementOnly = clause.includes('移动') && !clause.includes('进入');
        if (isMovementOnly) continue;
        if (!hasDeployTrigger) {
          violations.push(
            `违规位置: ${cardId}:${ability.id} (printedClause="${clause}") | ` +
              `禁止原因: 印刷文本含「进入」却未同时绑定 after_player_deployed_to_location，会导致前哨部署漏触发 | ` +
              `推荐替代入口/改法: 在对应 authoring JSON 中补充 after_player_deployed_to_location 同构能力并重新执行 npm run content:compile`,
          );
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
