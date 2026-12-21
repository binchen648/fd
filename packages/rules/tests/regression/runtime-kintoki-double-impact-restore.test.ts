import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, playPair } from '../acceptance/seven-roster-test-helpers';

const HUMANS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];

it('reproduces Kintoki double Golden Impact recovery and restoreMatchSession without manual phase mutation', () => {
  const game = createMatchSession({
    seed: 20261221,
    preserveRosterOrder: true,
    humanPlayerIds: HUMANS,
    startingMasterIds: [
      'master.kiritsugu', 'master.kayneth', 'master.shinji', 'master.waver',
      'master.maiya', 'master.irisviel', 'master.olga-marie',
    ],
    startingServantIds: [
      'servant.kintoki', 'servant.boudica', 'servant.diarmuid', 'servant.anastasia',
      'servant.angra', 'servant.enkidu', 'servant.gil',
    ],
  });
  finishOpening(game);

  const s = game.state;
  const p1 = s.players[0]!;
  p1.mana = 20;
  const impact1 = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === 'servant.kintoki.skill.sc-kintoki-1')!;
  const impact2 = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === 'servant.kintoki.skill.sc-kintoki-2')!;
  const eater = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === 'servant.kintoki.skill.sc-kintoki-3')!;
  expect(impact1).toBeDefined();
  expect(impact2).toBeDefined();
  expect(eater).toBeDefined();

  // Put both Golden Impacts in removed_from_game (as if played in prior rounds).
  impact1.zone = 'removed_from_game';
  impact2.zone = 'removed_from_game';

  const currentActorId = () =>
    game.projectToClientState('p1').priorityPlayerId ??
    game.state.players.find(p => p.seat === game.state.round.prioritySeat)!.id;

  const passAll = (untilPhase: string) => {
    for (let i = 0; i < 120 && game.state.round.activePhase !== untilPhase; i++) {
      const actorId = currentActorId();
      const actor = game.state.players.find(p => p.id === actorId)!;
      const lv = game.getPlayerView(actorId).legalActions;
      if (lv.some(a => a.type === 'choose_target')) {
        const d = game.getPlayerView(actor.id).pendingDecision!;
        expect(game.dispatchPlayerAction(actor.id, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) }).ok).toBe(true);
        continue;
      }
      const decl = lv.find(a => a.type === 'decline_this_window');
      if (decl) {
        expect(game.dispatchPlayerAction(actorId, decl as Parameters<typeof game.dispatchPlayerAction>[1]).ok).toBe(true);
        continue;
      }
      if (game.state.round.activePhase === 'advance' && !actor.locationId && lv.some(a => a.type === 'deploy_player')) {
        const dep = (actor.id === 'p1' ? lv.find(a => a.type === 'deploy_player' && a.locationId === 'miyama_town') : undefined)
          ?? lv.find(a => a.type === 'deploy_player')!;
        expect(game.dispatchPlayerAction(actor.id, dep as Parameters<typeof game.dispatchPlayerAction>[1]).ok).toBe(true);
        continue;
      }
      expect(game.passPriority(actor.id).ok, `passPriority(${actor.id}) in ${game.state.round.activePhase}`).toBe(true);
    }
  };

  // Advance preparation -> advance -> action
  passAll('action');
  expect(game.state.round.activePhase).toBe('action');

  // In action phase, each player plays a pair (p1 plays Golden Eater), then passes into battle phase.
  let p1Played = false;
  for (let i = 0; i < 120 && game.state.round.activePhase === 'action'; i++) {
    const actorId = currentActorId();
    const lv = game.getPlayerView(actorId).legalActions;
    if (lv.some(a => a.type === 'choose_target')) {
      const d = game.getPlayerView(actorId).pendingDecision!;
      expect(game.dispatchPlayerAction(actorId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) }).ok).toBe(true);
      continue;
    }
    const decl = lv.find(a => a.type === 'decline_this_window');
    if (decl) {
      expect(game.dispatchPlayerAction(actorId, decl as Parameters<typeof game.dispatchPlayerAction>[1]).ok).toBe(true);
      continue;
    }
    if (lv.some(a => a.type === 'skip_normal_move')) {
      expect(game.dispatchPlayerAction(actorId, { type: 'skip_normal_move' }).ok).toBe(true);
      continue;
    }
    if (lv.some(a => a.type === 'stage_attack_card')) {
      if (actorId === 'p1' && !p1Played) {
        playPair(game, 'p1', eater.instanceId);
        p1Played = true;
      } else {
        const firstStage = lv.find(a => a.type === 'stage_attack_card' && !a.faceDown);
        if (firstStage) {
          expect(game.dispatchPlayerAction(actorId, firstStage as Parameters<typeof game.dispatchPlayerAction>[1]).ok).toBe(true);
          const sup = game.getPlayerView(actorId).legalActions.find(a => a.type === 'stage_attack_card' && a.faceDown);
          if (sup) {
            expect(game.dispatchPlayerAction(actorId, sup as Parameters<typeof game.dispatchPlayerAction>[1]).ok).toBe(true);
          }
          expect(game.dispatchPlayerAction(actorId, { type: 'confirm_staged_attack' }).ok).toBe(true);
        } else {
          expect(game.dispatchPlayerAction(actorId, { type: 'confirm_staged_attack' }).ok).toBe(true);
        }
      }
      continue;
    }
    const passRes = game.passPriority(actorId);
    expect(passRes.ok, JSON.stringify({ actor: actorId, rej: passRes.rejection, lv })).toBe(true);
  }
  expect(game.state.round.activePhase).toBe('battle');

  // Advance battle phase until p1 has sc-kintoki-3.golden-eater available
  for (let i = 0; i < 60 && game.state.round.activePhase === 'battle'; i++) {
    const actorId = currentActorId();
    const lv = game.getPlayerView(actorId).legalActions;
    if (actorId === 'p1' && lv.some(a => a.type === 'activate_ability' && a.abilityId === 'sc-kintoki-3.golden-eater')) break;
    const decl = lv.find(a => a.type === 'decline_this_window');
    if (decl) {
      game.dispatchPlayerAction(actorId, decl as Parameters<typeof game.dispatchPlayerAction>[1]);
    } else if (lv.some(a => a.type === 'choose_target')) {
      const d = game.getPlayerView(actorId).pendingDecision!;
      game.dispatchPlayerAction(actorId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) });
    } else {
      game.passPriority(actorId);
    }
  }

  // Activate Golden Eater in battle phase
  const actRes = game.dispatchPlayerAction('p1', {
    type: 'activate_ability',
    cardInstanceId: eater.instanceId,
    abilityId: 'sc-kintoki-3.golden-eater',
  });
  expect(actRes.ok, JSON.stringify(actRes.rejection)).toBe(true);

  // 1. Restore before choosing first Golden Impact
  const r1 = restoreMatchSession(game.serializeSession());
  const d1 = r1.getPlayerView('p1').pendingDecision!;
  expect(d1).toBeDefined();
  expect(r1.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: [impact1.instanceId] }).ok).toBe(true);

  // 2. Restore when choosing second Golden Impact
  const r2 = restoreMatchSession(r1.serializeSession());
  expect(r2.state.cards.find(c => c.instanceId === impact1.instanceId)!.zone).toBe('skill');
  expect(r2.state.players[0]!.vp).toBe(2);
  const manaBeforeSecond = r2.state.players[0]!.mana;
  const d2 = r2.getPlayerView('p1').pendingDecision!;
  expect(d2).toBeDefined();

  // Optional decline path also restores cleanly
  const r2Decline = restoreMatchSession(r1.serializeSession());
  const d2Decline = r2Decline.getPlayerView('p1').pendingDecision!;
  expect(r2Decline.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d2Decline.id, selectedIds: [] }).ok).toBe(true);
  const r2DeclinedRestored = restoreMatchSession(r2Decline.serializeSession());
  expect(r2DeclinedRestored.state.cards.find(c => c.instanceId === impact1.instanceId)!.zone).toBe('skill');
  expect(r2DeclinedRestored.state.cards.find(c => c.instanceId === impact2.instanceId)!.zone).toBe('removed_from_game');
  expect(r2DeclinedRestored.state.players[0]!.mana).toBe(manaBeforeSecond);
  expect(r2DeclinedRestored.state.players[0]!.vp).toBe(2);

  expect(r2.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d2.id, selectedIds: [impact2.instanceId] }).ok).toBe(true);

  // 3. Restore after both Golden Impacts are recovered
  const r3 = restoreMatchSession(r2.serializeSession());
  expect(r3.state.cards.find(c => c.instanceId === impact1.instanceId)!.zone).toBe('skill');
  expect(r3.state.cards.find(c => c.instanceId === impact2.instanceId)!.zone).toBe('skill');
  expect(r3.state.players[0]!.mana).toBe(manaBeforeSecond - 7);
  expect(r3.state.players[0]!.vp).toBe(4);
}, 60_000);
