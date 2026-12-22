import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { projectCurrentPlayerPowerBreakdowns, resolveBattlefield } from '../../src/core/combat-resolver';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import type { CompiledPlaytestContentLibrary } from '@fd/content';

const C = 'servant.nitocris';
const S1 = `${C}.skill.sc-nitocris-1`;
const S2 = `${C}.skill.sc-nitocris-2`;
const S3 = `${C}.skill.sc-nitocris-3`;

function setupNitocrisSession() {
  const loaded = loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() });
  const lib = compileLoadedPlaytestPack(loaded).library;
  const nitocrisArchive = JSON.parse(
    readFileSync(new URL('../../../../data/authoring/servants/servant.nitocris.playtest.json', import.meta.url), 'utf8'),
  ) as CompiledPlaytestContentLibrary['rules']['archives'][number];
  const merged: CompiledPlaytestContentLibrary = {
    ...lib,
    rules: { ...lib.rules, archives: [...lib.rules.archives.filter(a => a.id !== C), nitocrisArchive] },
  };
  const pack = compileExecutableCardPack(merged);
  const masters = Object.values(pack.characters).filter(c => c.kind === 'master').slice(0, 7).map(c => c.id);
  const servants = [C, ...Object.values(pack.characters).filter(c => c.kind === 'servant' && c.id !== C && pack.decks[c.id]?.length === 12).slice(0, 6).map(c => c.id)];
  const session = createMatchSession({
    seed: 20261222,
    preserveRosterOrder: true,
    humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
    startingMasterIds: masters,
    startingServantIds: servants,
    compiledLibrary: { ...merged, rules: pack },
  });
  for (let i = 0; i < 16 && session.state.round.activePhase === 'round_start'; i++) {
    const rt = session.state.abilityRuntime!;
    const owner = rt.pendingDecision?.controllerId ?? rt.responseWindows[0]?.controllerId ?? session.projectToClientState('p1').priorityPlayerId!;
    const actions = session.getPlayerView(owner).legalActions;
    const target = actions.find(a => a.type === 'choose_target');
    const action = target
      ? { type: 'choose_target' as const, decisionId: target.decisionId, selectedIds: target.candidates.slice(0, target.min) }
      : actions.find(a => a.type === 'decline_this_window');
    if (!action) break;
    expect(session.dispatchPlayerAction(owner, action).ok).toBe(true);
  }
  return session;
}

it('accumulates multiple buried events across rounds for S3 Holy Festival VP and S2 Mirror Codex total power', () => {
  let game = setupNitocrisSession();
  const ceremony = 'event.waxing_moon_ritual.keian_ceremony'; // printedVp: 1
  const banquet = 'event.waxing_moon_ritual.banquet'; // printedVp: 3

  const buryOneInBattle = (round: number, eventCardId: string, printedVp: number) => {
    const s = game.state;
    advanceAbilityPhase(s, 'action', round);
    s.round.prioritySeat = 1;
    s.currentSituationModifiers = [];
    for (const p of s.players.filter(pl => pl.status === 'active')) {
      p.locationId = p.id === 'p1' ? 'shinto' : 'magic_workshop';
      p.mana = 12;
    }
    const s1 = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === S1)!;
    s1.zone = 'attack_area';
    s1.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[s1.instanceId] = { active: true, faceDown: false, playedRound: round };
    s.eventPlacements = [{ locationId: 'shinto', eventCardId, victoryPoints: printedVp, visibility: { scope: 'public' } }];

    expect(game.dispatchPlayerAction('p1', { type: 'skip_normal_move' }).ok).toBe(true);
    expect(game.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: s1.instanceId, abilityId: 'sc-nitocris-1.egyptian-magic' }).ok).toBe(true);
    s.round.activePhase = 'battle';
    for (let i = 0; i < 8 && !game.getPlayerView('p1').pendingDecision; i++) {
      const owner = game.projectToClientState('p1').priorityPlayerId!;
      expect(game.passPriority(owner).ok).toBe(true);
    }
    const burial = game.getPlayerView('p1').pendingDecision!;
    expect(burial).toBeDefined();
    expect(game.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: burial.id, selectedIds: [burial.candidates[0]!] }).ok).toBe(true);
    game = restoreMatchSession(game.serializeSession());
  };

  buryOneInBattle(2, ceremony, 1);
  expect((game.state as { modeState?: { nitocrisBuriedEvents?: unknown[] } }).modeState?.nitocrisBuriedEvents).toHaveLength(1);
  buryOneInBattle(3, banquet, 3);
  expect((game.state as { modeState?: { nitocrisBuriedEvents?: unknown[] } }).modeState?.nitocrisBuriedEvents).toHaveLength(2);

  // Round 4: verify S3 Holy Festival grants 2 VP (2 buried events) AND S2 Mirror Codex grants +4 total power (1 + 3)
  const s = game.state;
  advanceAbilityPhase(s, 'action', 4);
  s.round.prioritySeat = 1;
  s.players[0]!.locationId = 'miyama_town';
  s.currentSituationModifiers = [];
  const s3 = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === S3)!;
  s3.zone = 'attack_area';
  s3.visibility = { scope: 'public' };
  s.abilityRuntime!.cardState[s3.instanceId] = { active: true, faceDown: false, playedRound: 4 };

  const vpBefore = game.state.players[0]!.vp;
  const buriedTokenBefore = game.getPlayerView('p2').players.find(p => p.id === 'p1')?.tokens?.find(t => t.id === 'nitocris.buried_events');
  expect(buriedTokenBefore).toMatchObject({
    id: 'nitocris.buried_events',
    labelZh: '已埋葬事件',
    stacks: 2,
    visibility: 'public',
  });
  expect(buriedTokenBefore?.summaryZh).toContain('1战果');
  expect(buriedTokenBefore?.summaryZh).toContain('3战果');
  expect(buriedTokenBefore?.summaryZh).toContain('合计 4 战果');
  const buried = (game.state as { modeState?: { nitocrisBuriedEvents?: Array<{ physicalId: string; printedVp: number }> } }).modeState?.nitocrisBuriedEvents;
  expect(game.dispatchPlayerAction('p1', { type: 'skip_normal_move' }).ok).toBe(true);
  const festRes = game.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: s3.instanceId, abilityId: 'sc-nitocris-3.holy-festival' });
  expect(festRes.ok).toBe(true);
  expect({ vpBefore, vpAfter: game.state.players[0]!.vp, master0: game.state.players[0]!.masterCardId, events: festRes.events, buried }).toEqual({ vpBefore, vpAfter: vpBefore + 2, master0: game.state.players[0]!.masterCardId, events: festRes.events, buried });

  const s2 = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === S2)!;
  s2.zone = 'attack_area';
  s2.visibility = { scope: 'public' };
  s.abilityRuntime!.cardState[s2.instanceId] = { active: true, faceDown: false, playedRound: 4 };

  const powerBefore = projectCurrentPlayerPowerBreakdowns(s, ['p1']).p1!.effectivePower;
  expect(game.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: s2.instanceId, abilityId: 'sc-nitocris-2.return-buried-events' }).ok).toBe(true);
  const restoreDecision = game.getPlayerView('p1').pendingDecision!;
  expect(restoreDecision.min).toBe(0);
  expect(restoreDecision.max).toBe(2);
  expect(game.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: restoreDecision.id, selectedIds: restoreDecision.candidates }).ok).toBe(true);
  expect(game.getPlayerView('p1').players.find(p => p.id === 'p1')?.tokens?.some(t => t.id === 'nitocris.buried_events')).toBe(false);

  const powerAfter = projectCurrentPlayerPowerBreakdowns(game.state, ['p1']).p1!.effectivePower;
  expect(powerAfter - powerBefore).toBe(4);
  const resolved = resolveBattlefield(game.state, {
    battlefieldId: 'miyama_town',
    participants: [{ playerId: 'p1', totalPower: 0, attackTags: [] }],
  }).nextState.battleResults.at(-1)!;
  expect(resolved.participantBreakdowns[0]!.modifiers.filter(m => m.source === 'skill').reduce((sum, m) => sum + m.value, 0)).toBeGreaterThanOrEqual(4);
}, 30000);
