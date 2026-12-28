import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../../data/generated/fd-playtest-v1.content-library.json', async () => {
  // Compile in an isolated process because the compiler imports runtime modules that
  // themselves depend on the generated content module being mocked here.
  const { execFileSync } = await import('node:child_process');
  const rules = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
    import { compileLoadedPlaytestPack, loadPlaytestContentPack } from './packages/content/src/playtest-pack-loader.ts';
    import { compileExecutableCardPack } from './packages/rules/src/ability/executable-card-pack.ts';
    const library = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() })).library;
    import { readFileSync } from 'node:fs';
    const previous = JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json', 'utf8'));
    for (const archive of library.rules.archives) {
      if (!archive.id.startsWith('master.')) continue;
      // Unpublished unrelated cards are not part of this fixture.
      archive.cards = archive.cards.filter(card => previous.rules.cards[card.id] ||
        card.id.startsWith('master.kayneth.deck.volumen-hydrargyrum'));
    }
    const compiledIds = new Set(library.rules.archives.flatMap(archive => archive.cards.map(card => card.id)));
    for (const master of library.masters) master.skillCardIds = master.skillCardIds.filter(id => compiledIds.has(id));
    process.stdout.write(JSON.stringify({ ...library, rules: compileExecutableCardPack(library) }));
  `], { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
  return { default: JSON.parse(rules) };
});

import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { calculateCardPower, processAbilityEvent } from '../../src/ability/interpreter';
import { immuneToEffectDefeat } from '../../src/ability/effect-defeat';
import { assignDeploymentTerrain, ownedTerrainBase, retainTerrainBase } from '../../src/ability/terrain-state';
import { finishOpening, humans, referenceSevenMasters, referenceSevenServants, rejectAtomically, dispatch } from '../acceptance/seven-roster-test-helpers';

const base = 'master.kayneth.deck.volumen-hydrargyrum';
let testSessionIndex = 0;
function setup(seed = 17) {
  const auth = { persistenceSecret: 'kayneth-real-volumen', persistenceScope: 'kayneth-real-volumen-' + (++testSessionIndex) };
  const session = createMatchSession({ seed, ...auth, humanPlayerIds: humans, startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants });
  const owner = session.state.players.find(p => p.masterCardId === 'master.kayneth')!;
  return { session, owner, auth, side: () => session.state.cards.filter(c => c.ownerPlayerId === owner.id && c.zone === 'independent_deck') };
}

describe('Kayneth exact 3/2/1 independent deck', () => {
  it('shuffles six distinct physical cards deterministically with no client-visible order; private draw survives signed restore', () => {
    const { session, owner, auth, side } = setup();
    const pool = side();
    const order = pool.map(c => c.definitionId);
    expect([...order].sort()).toEqual([base, base, base, base + '-alt', base + '-alt', base + '-zero'].sort());
    expect(new Set(pool.map(c => c.instanceId)).size).toBe(6);
    expect(setup().side().map(c => c.definitionId)).toEqual(order);
    expect(new Set([17,18,19,20,21].map(seed => setup(seed).side().map(c => c.definitionId).join(','))).size).toBeGreaterThan(1);
    expect(session.state.cards.filter(c => c.definitionId.startsWith(base) && c.zone === 'deck')).toHaveLength(0);
    for (const viewer of session.state.players) {
      const client = session.projectToClientState(viewer.id);
      expect(client.view.cards.some(c => pool.some(p => p.instanceId === c.instanceId))).toBe(false);
      expect(client.zones.find(z => z.id === 'independent_deck')).toMatchObject({
        cardIds: [], count: viewer.id === owner.id ? 6 : 0,
      });
    }
    const s = restoreMatchSession(session.serializeSession(), auth);
    expect(s.state.cards.filter(c => c.zone === 'independent_deck').map(c => c.instanceId)).toEqual(pool.map(c => c.instanceId));
    s.state.round.activePhase = 'action';
    s.state.round.prioritySeat = owner.seat;
    s.state.abilityRuntime!.hostRequests = [];
    s.state.abilityRuntime!.responseWindows = [];
    delete s.state.abilityRuntime!.pendingDecision;
    const alchemist = s.state.cards.find(c => c.definitionId === 'master.kayneth.skill.alchemist')!;
    dispatch(s, owner.id, { type: 'activate_ability', cardInstanceId: alchemist.instanceId, abilityId: 'alchemist.draw-volumen' });
    expect(s.state.cards.find(c => c.instanceId === pool[0]!.instanceId)?.zone).toBe('hand');
    expect(s.state.cards.filter(c => c.zone === 'independent_deck').map(c => c.instanceId)).toEqual(pool.slice(1).map(c => c.instanceId));
    for (const viewer of s.state.players) {
      expect(s.getPlayerView(viewer.id).cards.some(c => c.instanceId === pool[0]!.instanceId)).toBe(viewer.id === owner.id);
    }
  });

  it.each([
    ['-alt', 1, 'volumen.tracking'],
    ['-zero', 0, 'volumen.boiling-blood'],
  ] as const)('supports %s as a real 2-mana combat addition, then separate owner opt-in', (suffix, printedPower, abilityId) => {
    const { session, auth, side } = setup();
    finishOpening(session);
    const owner = session.state.players.find(p => p.masterCardId === 'master.kayneth')!;
    const source = side().find(c => c.definitionId === base + suffix)!;
    const opponents = session.state.players.filter(p => p.id !== owner.id);
    const [enemy, second, outsider] = opponents as [typeof owner, typeof owner, typeof owner];
    for (const p of session.state.players) p.locationId = [owner.id, enemy.id, second.id].includes(p.id) ? 'shinto' : 'miyama_town';
    owner.mana = 5;
    assignDeploymentTerrain(session.state, owner.id, 'shinto', [0]);
    assignDeploymentTerrain(session.state, enemy.id, 'shinto', [1]);
    retainTerrainBase(session.state, second.id, 'shinto', 7);
    assignDeploymentTerrain(session.state, outsider.id, 'miyama_town', [0]);
    expect(ownedTerrainBase(session.state, enemy.id, 'shinto')).toBeGreaterThan(0);
    expect(ownedTerrainBase(session.state, outsider.id, 'miyama_town')).toBeGreaterThan(0);
    session.state.round.activePhase = 'battle';
    session.state.round.prioritySeat = owner.seat;
    session.state.abilityRuntime!.hostRequests = [];
    session.state.abilityRuntime!.responseWindows = [];
    delete session.state.abilityRuntime!.pendingDecision;
    const command = { type: 'activate_ability', cardInstanceId: source.instanceId, abilityId } as const;
    rejectAtomically(session, owner.id, command);
    source.zone = 'hand';
    processAbilityEvent(session.state, { id: 'kayneth-variant-combat', type: 'controller_combat_action_window' });
    const response = session.getPlayerView(owner.id).legalActions.find(a => a.type === 'resolve_response' && a.cardInstanceId === source.instanceId);
    expect(response).toBeDefined();
    dispatch(session, owner.id, response!);
    expect(session.state.players.find(p => p.id === owner.id)?.mana).toBe(3);
    expect(session.state.cards.find(c => c.instanceId === source.instanceId)?.zone).toBe('attack_area');
    expect(calculateCardPower(session.state, source.instanceId).value).toBe(printedPower);
    expect(session.getPlayerView(enemy.id).cards.find(c => c.instanceId === source.instanceId))
      .toMatchObject({ currentPower: printedPower, currentManaCost: 0 });
    expect(ownedTerrainBase(session.state, enemy.id, 'shinto')).toBeGreaterThan(0);
    expect(immuneToEffectDefeat(session.state, owner.id, 'shinto')).toBe(false);
    expect(session.getPlayerView(owner.id).legalActions).toContainEqual(expect.objectContaining(command));
    rejectAtomically(session, enemy.id, command);
    dispatch(session, owner.id, command);
    const recovered = restoreMatchSession(session.serializeSession(), auth);
    if (suffix === '-alt') {
      expect(ownedTerrainBase(recovered.state, enemy.id, 'shinto')).toBe(0);
      expect(ownedTerrainBase(recovered.state, second.id, 'shinto')).toBe(0);
      expect(ownedTerrainBase(recovered.state, owner.id, 'shinto')).toBeGreaterThan(0);
      expect(ownedTerrainBase(recovered.state, outsider.id, 'miyama_town')).toBeGreaterThan(0);
    } else {
      expect(immuneToEffectDefeat(recovered.state, owner.id, 'shinto')).toBe(true);
      expect(immuneToEffectDefeat(recovered.state, enemy.id, 'shinto')).toBe(false);
    }
  });
});
