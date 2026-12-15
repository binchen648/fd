import { expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { createAiPublicMemory, HeuristicPolicy } from '../../src/ai';

it('dispatches deterministic decisions through the real seven-seat projection, deployment and attack paths', () => {
  const seed = 20260904;
  const humanPlayerIds = Array.from({length:7}, (_, index) => 'p' + (index + 1));
  const session = createMatchSession({ seed, humanPlayerIds });
  const policy = new HeuristicPolicy();
  const kinds: string[] = [];
  for (let step = 0; step < 54; step++) {
    const reason = session.runUntilHumanInputOrRoundEnd();
    expect(reason).toBe('human_input');
    let playerId = session.getClientProjection('p1').priorityPlayerId;
    let matchView = session.getClientProjection(playerId);
    if (matchView.view.waitingLabel) {
      const controller = humanPlayerIds.find(id => {
        const v = session.getPlayerView(id);
        return v.pendingDecision || v.responseWindow;
      });
      expect(controller).toBeDefined();
      playerId = controller!;
      matchView = session.getClientProjection(playerId);
    }
    const view = matchView.view;
    const seat = view.players.find(p => p.id === playerId)!.seat;
    const config = {difficulty:'standard' as const};
    const i = {view, matchView, seed, seat, playerId, config, memory:createAiPublicMemory(matchView)};
    const a = policy.decide(i);
    expect(new HeuristicPolicy().decide(i)).toEqual(a);
    const { command } = a;
    const result = command.type === 'pass_turn'
      ? session.passPriority(playerId) : session.dispatchPlayerAction(playerId, command);
    expect(result.ok, JSON.stringify({playerId, step, command, rejection:result.rejection})).toBe(true);
    kinds.push(command.type);
    if (command.type === 'confirm_staged_attack') break;
  }
  expect(kinds.filter(k => k === 'deploy_player')).toHaveLength(7);
  expect(kinds).toContain('stage_attack_card');
  expect(kinds).toContain('confirm_staged_attack');
});
