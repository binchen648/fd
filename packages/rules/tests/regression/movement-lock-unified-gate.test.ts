import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { initializeActionTurns } from '../../src/ability/interpreter';
import {
  createPostOpeningSession,
  dispatch,
  humans,
  playPair,
} from '../acceptance/seven-roster-test-helpers';

const FIXED_SEVEN_MASTERS = [
  'master.kayneth',
  'master.shinji',
  'master.kiritsugu',
  'master.maiya',
  'master.gatou',
  'master.irisviel',
  'master.olga-marie',
];
const JAGUAR_OZY_SERVANTS = [
  'servant.jaguarman',
  'servant.ozymandias',
  'servant.astolfo',
  'servant.sasaki',
  'servant.artoriac',
  'servant.drake',
  'servant.achilles',
];
const HASSAN_OZY_SERVANTS = [
  'servant.hassanhf',
  'servant.ozymandias',
  'servant.astolfo',
  'servant.sasaki',
  'servant.artoriac',
  'servant.drake',
  'servant.achilles',
];

const PERSISTENCE_SECRET = 'movement-lock-unified-gate';
const PERSISTENCE_SCOPE = 'movement-lock-unified-gate';
const CLAW_DEF = 'servant.jaguarman.skill.sc-jaguarman-3';
const CLAW_PULL = 'sc-jaguarman-3.pull';
const TEMPLE_DEF = 'servant.ozymandias.skill.sc-ozymandias-1';
const TEMPLE_PLACE = `${TEMPLE_DEF}.place-temple`;
const HASSAN_RECON_DEF = 'servant.hassanhf.skill.sc-hassanhf-2';
const HASSAN_RECON = 'sc-hassanhf-2.recon';

function setupJaguarOzyRoom(options: { ozyStaysAtTemple: boolean; kitsyLand?: boolean }) {
  const m = createPostOpeningSession({
    persistenceSecret: PERSISTENCE_SECRET,
    persistenceScope: PERSISTENCE_SCOPE,
    seed: 20261229,
    preserveRosterOrder: true,
    humanPlayerIds: humans,
    startingMasterIds: FIXED_SEVEN_MASTERS,
    startingServantIds: JAGUAR_OZY_SERVANTS,
  });
  const s = m.state;
  Object.assign(s.round, { roundNumber: 3, activePhase: 'action', prioritySeat: 2, startingSeat: 2 });
  s.eventPlacements = options.kitsyLand
    ? [{
        eventCardId: 'event.witch_on_the_holy_night.kitsy_land',
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: 'kitsy-land-pull-guard',
      }]
    : [];
  s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], currentSituationIsClimax: false, terrainAssignments: {} });

  // P1 (Jaguar Man) & P2 (Ozymandias) at miyama_town; P3 alone (unengaged) at adjacent shinto; others at magic_workshop.
  for (const p of s.players) {
    p.mana = 20;
    p.vp = 10;
    p.locationId = p.id === 'p1' || p.id === 'p2' ? 'miyama_town' : p.id === 'p3' ? 'shinto' : 'magic_workshop';
  }
  initializeActionTurns(s);

  if (!options.kitsyLand) {
    const temple = s.cards.find(c => c.ownerPlayerId === 'p2' && c.definitionId === TEMPLE_DEF)!;
    expect(temple).toBeDefined();
    dispatch(m, 'p2', { type: 'activate_ability', cardInstanceId: temple.instanceId, abilityId: TEMPLE_PLACE });
    expect(s.abilityRuntime!.cardState[temple.instanceId]?.boardLocationId).toBe('miyama_town');
    if (!options.ozyStaysAtTemple) {
      // Ozymandias leaves the Temple location: movement lock no longer applies.
      s.players.find(p => p.id === 'p2')!.locationId = 'magic_workshop';
    }
  }

  s.round.prioritySeat = 1;
  const claw = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === CLAW_DEF)!;
  expect(claw).toBeDefined();
  dispatch(m, 'p1', { type: 'skip_normal_move' });
  playPair(m, 'p1', claw.instanceId);
  expect(s.cards.find(c => c.instanceId === claw.instanceId)?.zone).toBe('attack_area');
  return { m, clawId: claw.instanceId };
}

describe('Unified movement-lock gate (Ramesses Temple, Kitsy Land, and co-sourced movement checks)', () => {
  it('blocks Jaguar Man S3 from pulling a third-party opponent into Ramesses Temple while Ozymandias is there', () => {
    const { m, clawId } = setupJaguarOzyRoom({ ozyStaysAtTemple: true });
    dispatch(m, 'p1', { type: 'activate_ability', cardInstanceId: clawId, abilityId: CLAW_PULL });
    const d = m.state.abilityRuntime!.pendingDecision;
    // P3 must not be offered as a pullable candidate while Ozymandias stands at Ramesses Temple.
    expect(d?.candidates ?? []).not.toContain('p3');
    expect(m.state.players.find(p => p.id === 'p3')?.locationId).toBe('shinto');
  });

  it('allows Jaguar Man S3 to pull P3 into Ramesses Temple once Ozymandias has left the Temple location', () => {
    const { m, clawId } = setupJaguarOzyRoom({ ozyStaysAtTemple: false });
    dispatch(m, 'p1', { type: 'activate_ability', cardInstanceId: clawId, abilityId: CLAW_PULL });
    const d = m.state.abilityRuntime!.pendingDecision!;
    expect(d).toBeDefined();
    expect(d.candidates).toContain('p3');
    dispatch(m, 'p1', { type: 'choose_target', decisionId: d.id, selectedIds: ['p3'] });
    expect(m.state.players.find(p => p.id === 'p3')?.locationId).toBe('miyama_town');
  });

  it('blocks Jaguar Man S3 from pulling an opponent into a Kitsy Land movement-locked battlefield', () => {
    const { m, clawId } = setupJaguarOzyRoom({ ozyStaysAtTemple: false, kitsyLand: true });
    dispatch(m, 'p1', { type: 'activate_ability', cardInstanceId: clawId, abilityId: CLAW_PULL });
    const d = m.state.abilityRuntime!.pendingDecision;
    expect(d?.candidates ?? []).not.toContain('p3');
    expect(m.state.players.find(p => p.id === 'p3')?.locationId).toBe('shinto');
  });

  it('blocks Hassan of Hundred Faces S2 recon exit when trapped at Ramesses Temple with Ozymandias', () => {
    const m = createPostOpeningSession({
      persistenceSecret: PERSISTENCE_SECRET,
      persistenceScope: PERSISTENCE_SCOPE,
      seed: 20261230,
      preserveRosterOrder: true,
      humanPlayerIds: humans,
      startingMasterIds: FIXED_SEVEN_MASTERS,
      startingServantIds: HASSAN_OZY_SERVANTS,
    });
    const s = m.state;
    Object.assign(s.round, { roundNumber: 3, activePhase: 'action', prioritySeat: 2, startingSeat: 2 });
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], currentSituationIsClimax: false, terrainAssignments: {} });
    for (const p of s.players) {
      p.mana = 20;
      p.locationId = p.id === 'p1' || p.id === 'p2' ? 'miyama_town' : 'magic_workshop';
    }
    initializeActionTurns(s);
    const temple = s.cards.find(c => c.ownerPlayerId === 'p2' && c.definitionId === TEMPLE_DEF)!;
    dispatch(m, 'p2', { type: 'activate_ability', cardInstanceId: temple.instanceId, abilityId: TEMPLE_PLACE });

    const hassanCard = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === HASSAN_RECON_DEF)!;
    expect(hassanCard).toBeDefined();
    hassanCard.zone = 'attack_area';
    hassanCard.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[hassanCard.instanceId] = { active: true, faceDown: false, playedRound: 3 };
    s.round.activePhase = 'combat';
    s.round.prioritySeat = 1;

    const reconAction = m.getPlayerView('p1').legalActions.find(
      a => a.type === 'activate_ability' && a.cardInstanceId === hassanCard.instanceId && a.abilityId === HASSAN_RECON,
    );
    expect(reconAction).toBeUndefined();
  });

  it('static guard: isMovementEdgeForbidden enforces lockedBattlefieldIdsForMovement and co-sourced movement entries use it', () => {
    const src = readFileSync(resolve(__dirname, '../../src/ability/interpreter.ts'), 'utf8');
    const edgeFnMatch = src.match(/function isMovementEdgeForbidden\([\s\S]*?\n\}/);
    expect(edgeFnMatch, 'isMovementEdgeForbidden must exist in interpreter.ts').toBeTruthy();
    expect(
      edgeFnMatch![0],
      '位置：packages/rules/src/ability/interpreter.ts / isMovementEdgeForbidden\n原因：漏查 lockedBattlefieldIdsForMovement 会导致拉人与效果移动绕过大神殿、Kitsy Land 等移动锁\n替代：在 isMovementEdgeForbidden 内统一拦截 lockedBattlefieldIdsForMovement(s, playerId)',
    ).toContain('lockedBattlefieldIdsForMovement(s, playerId)');

    for (const [label, pattern] of [
      ['canMoveEncounteredOpponent', /function canMoveEncounteredOpponent\([\s\S]*?\n\}/],
      ["case 'exchange_if_higher_current_power'", /case 'exchange_if_higher_current_power':[\s\S]*?if\(plan\.kind!=='exchange'\)return;/],
      ["case 'move_player'", /case 'move_player':[\s\S]*?reject\('movement_locked'/],
    ] as const) {
      const block = src.match(pattern)?.[0] ?? '';
      expect(
        block,
        `位置：packages/rules/src/ability/interpreter.ts / ${label}\n原因：仅检查 movementLockAt 会绕过大神殿、Kitsy Land 及边移动禁令\n替代：同步通过共享入口 isMovementEdgeForbidden(s, playerId, from, to) 校验`,
      ).toContain('isMovementEdgeForbidden(');
    }
  });
});
