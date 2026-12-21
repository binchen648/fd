import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { applyBattleScoring, applyOccupiedLocationRewards } from '../../src/core/scoring-resolver';
import { commitVictoryPoints } from '../../src/core/victory-point-transaction';
import { commitObservedAbilityVictoryPoints } from '../../src/ability/definition-resource-binding-capability';
import { AKIHA_BLOODLUST_STACKS, AKIHA_TRANSFORMED_ROUND } from '../../src/ability/akiha-red-vermilion';
import { resolveExtendedEffect } from '../../src/ability/extended-effects';
import type { GameState } from '../../src/schema/game';

const RULES_SRC_DIR = path.resolve(__dirname, '../../src');
const VP_TX_REL = 'core/victory-point-transaction.ts';
const BYPASS_ALLOWLIST = new Set(['ability/fou-elimination-rescue.ts']);

function listTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listTsFiles(full));
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) out.push(full);
  }
  return out;
}

function stripCommentsAndStrings(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

function makeSession(masters: readonly string[] = referenceSevenMasters, servants: readonly string[] = referenceSevenServants) {
  const session = createPostOpeningSession({
    seed: 20261221,
    preserveRosterOrder: true,
    humanPlayerIds: humans,
    startingMasterIds: masters,
    startingServantIds: servants,
  });
  const s = session.state;
  s.round.roundNumber = 4;
  s.round.activePhase = 'battle';
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  for (const p of s.players) {
    p.vp = 10;
    p.mana = 10;
    p.locationId = 'miyama_town';
  }
  s.roundVpCredits = [];
  return { session, s };
}

function addLocationVpForbid(state: GameState, locationId: string, subject: 'all_players' | 'controller' = 'all_players', controllerId = 'p2') {
  state.abilityRuntime!.ongoingEffects.push({
    id: `test-vp-forbid:${locationId}`,
    sourceCardId: 'test-source',
    abilityId: 'test-vp-forbid',
    controllerId,
    startRound: state.round.roundNumber,
    expiresAtRound: state.round.roundNumber + 1,
    ruleModifiers: [{
      id: 'mod-vp-forbid',
      controllerId,
      sourceCardId: 'test-source',
      abilityId: 'test-vp-forbid',
      definition: {
        rule: 'location.resource_gain',
        operation: 'forbid',
        resources: ['vp'],
        scope: { locationId, subject },
      },
    }],
    publicZones: [],
  });
}

function makeAkihaRedVermilion(state: GameState, playerId: string) {
  const player = state.players.find(p => p.id === playerId)!;
  player.masterCardId = 'master.akiha';
  const flags = (state.abilityRuntime!.structuredPlayerFlagsByPlayer ??= {});
  const bag = (flags[playerId] ??= {});
  bag[AKIHA_TRANSFORMED_ROUND] = state.round.roundNumber;
  bag[AKIHA_BLOODLUST_STACKS] = 15;
}

describe('Victory Point Unified Gate & Anti-Bypass Guard', () => {
  it('Static Guard: forbids direct .vp mutation, external setVictoryPoints usage, and unauthorized gainPolicy bypass', () => {
    const files = listTsFiles(RULES_SRC_DIR);
    const directMutations: string[] = [];
    const externalSetCalls: string[] = [];
    const unauthorizedBypass: string[] = [];

    for (const file of files) {
      const rel = path.relative(RULES_SRC_DIR, file).replace(/\\/g, '/');
      const raw = fs.readFileSync(file, 'utf8');
      const cleaned = stripCommentsAndStrings(raw);

      if (rel === VP_TX_REL) {
        expect(cleaned).not.toMatch(/\bexport\s+function\s+setVictoryPoints\b/);
        continue;
      }

      if (/\bsetVictoryPoints\b/.test(cleaned)) {
        externalSetCalls.push(rel);
      }
      if (/\.vp\s*(?:[+\-*/]?=(?!=)|\+\+|--)|(?:\+\+|--)\s*[A-Za-z0-9_$.]+\.vp\b/.test(cleaned)) {
        directMutations.push(rel);
      }
      if (/gainPolicy\s*:\s*['"]bypass['"]/.test(cleaned) && !BYPASS_ALLOWLIST.has(rel)) {
        unauthorizedBypass.push(rel);
      }
    }

    expect(externalSetCalls, `External setVictoryPoints references found: ${externalSetCalls.join(', ')}`).toEqual([]);
    expect(directMutations, `Direct .vp mutations found outside ${VP_TX_REL}: ${directMutations.join(', ')}`).toEqual([]);
    expect(unauthorizedBypass, `Unauthorized gainPolicy:'bypass' found: ${unauthorizedBypass.join(', ')}`).toEqual([]);
  });

  it('applyBattleScoring records roundVpCredits natively without external callback and respects location VP forbid', () => {
    const { s } = makeSession();
    s.battleResults = [{
      battlefieldId: 'miyama_town',
      winnerPlayerId: 'p1',
      winnerPlayerIds: ['p1'],
      vpReward: 4,
      margin: 2,
      vpAdjustments: [{ playerId: 'p2', delta: 2, source: 'competition_vp', label: 'miyama_town.competition' }],
    }];

    // Direct call without captureCommittedVp callback must still record roundVpCredits on nextState
    const res1 = applyBattleScoring(s);
    expect(res1.nextState.players.find(p => p.id === 'p1')!.vp).toBe(14);
    expect(res1.nextState.players.find(p => p.id === 'p2')!.vp).toBe(12);
    expect(res1.nextState.roundVpCredits).toEqual([
      { playerId: 'p1', amount: 4 },
      { playerId: 'p2', amount: 2 },
    ]);
    // Pure immutability: input state must not have been mutated
    expect(s.players.find(p => p.id === 'p1')!.vp).toBe(10);
    expect(s.roundVpCredits).toEqual([]);

    // With location VP forbid on miyama_town, battle scoring grants 0 VP
    addLocationVpForbid(s, 'miyama_town');
    const res2 = applyBattleScoring(s);
    expect(res2.nextState.players.find(p => p.id === 'p1')!.vp).toBe(10);
    expect(res2.nextState.players.find(p => p.id === 'p2')!.vp).toBe(10);
    expect(res2.nextState.roundVpCredits).toEqual([]);
  });

  it('applyOccupiedLocationRewards records roundVpCredits natively and respects location VP forbid', () => {
    const { s } = makeSession();
    s.players.find(p => p.id === 'p1')!.locationId = 'recon';
    const res1 = applyOccupiedLocationRewards(s);
    expect(res1.nextState.players.find(p => p.id === 'p1')!.vp).toBe(12);
    expect(res1.nextState.roundVpCredits).toEqual([{ playerId: 'p1', amount: 2 }]);
    expect(s.roundVpCredits).toEqual([]);

    addLocationVpForbid(s, 'recon');
    const res2 = applyOccupiedLocationRewards(s);
    expect(res2.nextState.players.find(p => p.id === 'p1')!.vp).toBe(10);
    expect(res2.nextState.roundVpCredits).toEqual([]);
  });

  it('commitObservedAbilityVictoryPoints enforces location VP forbid and Akiha Red Vermilion halving by default', () => {
    const { s } = makeSession();
    const p1 = s.players.find(p => p.id === 'p1')!;
    const skill = s.cards.find(c => c.controllerPlayerId === 'p1' && c.zone === 'skill')!;

    // Akiha Red Vermilion halves +3 ability VP gain to +1 and records 1 in roundVpCredits
    makeAkihaRedVermilion(s, 'p1');
    const halved = commitObservedAbilityVictoryPoints(s, {
      playerId: 'p1',
      after: p1.vp + 3,
      controllerId: 'p1',
      sourceCardId: skill.instanceId,
      abilityId: 'test.vp.gain',
    });
    expect(halved.delta).toBe(1);
    expect(p1.vp).toBe(11);
    expect(s.roundVpCredits).toEqual([{ playerId: 'p1', amount: 1 }]);

    // Location VP forbid blocks positive ability VP gain completely
    addLocationVpForbid(s, 'miyama_town');
    const blocked = commitObservedAbilityVictoryPoints(s, {
      playerId: 'p1',
      after: p1.vp + 4,
      controllerId: 'p1',
      sourceCardId: skill.instanceId,
      abilityId: 'test.vp.gain',
    });
    expect(blocked.delta).toBe(0);
    expect(p1.vp).toBe(11);
    expect(s.roundVpCredits).toEqual([{ playerId: 'p1', amount: 1 }]);
  });

  it('transfer_vp_to_owner respects location VP forbid and Akiha Red Vermilion halving on recipient', () => {
    const { s } = makeSession();
    const p1 = s.players.find(p => p.id === 'p1')!;
    const p2 = s.players.find(p => p.id === 'p2')!;
    const p1Card = s.cards.find(c => c.ownerPlayerId === 'p1')!;

    makeAkihaRedVermilion(s, 'p1');
    resolveExtendedEffect(s, 'p2', { type: 'transfer_vp_to_owner', amount: 3 }, {
      sourceCardId: p1Card.instanceId,
      abilityId: 'test.transfer',
    });
    // p2 pays 3 (cost is not halved), p1 (Red Vermilion) receives floor(3/2) = 1
    expect(p2.vp).toBe(7);
    expect(p1.vp).toBe(11);
    expect(s.roundVpCredits).toEqual([{ playerId: 'p1', amount: 1 }]);

    addLocationVpForbid(s, 'miyama_town');
    resolveExtendedEffect(s, 'p2', { type: 'transfer_vp_to_owner', amount: 2 }, {
      sourceCardId: p1Card.instanceId,
      abilityId: 'test.transfer',
    });
    expect(p2.vp).toBe(5);
    expect(p1.vp).toBe(11);
  });

  it('does NOT double-halve Akiha Red Vermilion in battle scoring and does NOT block/halve costs or refunds', () => {
    const { s } = makeSession();
    makeAkihaRedVermilion(s, 'p1');
    s.battleResults = [{
      battlefieldId: 'miyama_town',
      winnerPlayerId: 'p1',
      winnerPlayerIds: ['p1'],
      vpReward: 4,
      margin: 2,
    }];
    const scored = applyBattleScoring(s);
    // 4 halved ONCE = 2 (must NOT be 1!)
    expect(scored.nextState.players.find(p => p.id === 'p1')!.vp).toBe(12);
    expect(scored.nextState.roundVpCredits).toEqual([{ playerId: 'p1', amount: 2 }]);

    // Cost and refund bypass gain restrictions even with location VP forbid + Red Vermilion
    addLocationVpForbid(s, 'miyama_town');
    const p1 = s.players.find(p => p.id === 'p1')!;
    const paid = commitVictoryPoints(s, { playerId: 'p1', after: p1.vp - 3, semantic: 'cost' });
    expect(paid.delta).toBe(-3);
    expect(p1.vp).toBe(7);
    const refunded = commitVictoryPoints(s, { playerId: 'p1', after: p1.vp + 3, semantic: 'refund' });
    expect(refunded.delta).toBe(3);
    expect(p1.vp).toBe(10);
    expect(s.roundVpCredits).toEqual([]);
  });
});
