import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AbilityPlayerView } from '../packages/rules/src/ability/types.ts';
import {
  HeuristicPolicy,
  computeActionHabitBias,
  computeRouteHabitBias,
  createAiPublicMemory,
  validatePairingPlaybook,
  validatePlayerHabitProfile,
  type AiDecisionInput,
  type AiSeatConfig,
  type PairingPlaybookV1,
  type PlayerHabitProfileV1,
} from '../packages/rules/src/ai/index.ts';
import { decisionContext } from '../packages/rules/src/ai/context.ts';
import type { MatchClientState } from '../packages/rules/src/match-session.ts';

export interface PersonaVerificationResult {
  ok: boolean;
  kind: 'habit_profile' | 'playbook' | 'unknown';
  errors: string[];
  deterministic: boolean;
  baselineActionCount: number;
  guidedActionCount: number;
  maxAbsActionBias: number;
  maxAbsRouteBias: number;
}

function buildProbeInput(config: AiSeatConfig): AiDecisionInput {
  const view: AbilityPlayerView = {
    revision: 5,
    phase: 'action',
    round: 4,
    legalActions: [
      { type: 'play_card', cardInstanceId: 'probe-prep', faceDown: false },
      { type: 'play_card', cardInstanceId: 'probe-luck', faceDown: false },
    ],
    actionTurn: { movement: 'moved', regularPlay: 'pending' } as never,
    players: [
      {
        id: 'p1',
        seat: 0,
        mana: 5,
        manaCap: 6,
        vp: 8,
        commandSpells: 3,
        locationId: 'miyama_town',
        totalPower: 4,
        masterCardId: 'master.waver',
        handCount: 2,
        deckCount: 10,
      },
      {
        id: 'p2',
        seat: 1,
        mana: 4,
        manaCap: 6,
        vp: 9,
        commandSpells: 3,
        locationId: 'miyama_town',
        totalPower: 4,
        masterCardId: 'master.rin',
        handCount: 3,
        deckCount: 10,
      },
    ],
    cards: [
      {
        instanceId: 'probe-prep',
        definitionId: 'basic.preparation',
        ownerPlayerId: 'p1',
        zone: 'hand',
        currentManaCost: 1,
        currentPower: 2,
      },
      {
        instanceId: 'probe-luck',
        definitionId: 'basic.luck',
        ownerPlayerId: 'p1',
        zone: 'hand',
        currentManaCost: 1,
        currentPower: 3,
      },
    ],
  };

  const matchView = {
    matchId: 'verify-probe',
    contentPack: { id: 'fd-playtest-v1', version: 1, definitionHash: 'verify' },
    humanPlayerId: 'p2',
    round: 4,
    phase: 'action',
    priorityPlayerId: 'p1',
    view,
    interactionWindows: [],
    directives: [],
    zones: [],
    replay: [],
    battleBreakdowns: [],
    finalRanking: [],
    recentVisualEvents: [],
  } as unknown as MatchClientState;

  return {
    playerId: 'p1',
    seat: 0,
    seed: 101,
    view,
    matchView,
    memory: createAiPublicMemory(matchView),
    config,
  };
}

export function verifyPersonaOrPlaybook(candidate: unknown): PersonaVerificationResult {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return {
      ok: false,
      kind: 'unknown',
      errors: ['Candidate JSON must be an object'],
      deterministic: false,
      baselineActionCount: 0,
      guidedActionCount: 0,
      maxAbsActionBias: 0,
      maxAbsRouteBias: 0,
    };
  }

  const raw = candidate as Record<string, unknown>;
  const isPlaybook = typeof raw.playbookId === 'string';
  const kind = isPlaybook ? 'playbook' : 'habit_profile';
  const errors: string[] = [];

  let config: AiSeatConfig = { difficulty: 'standard' };
  let playbooks: PairingPlaybookV1[] | undefined;

  if (isPlaybook) {
    const check = validatePairingPlaybook(candidate);
    if (!check.ok) {
      errors.push(check.error);
    } else {
      const enabledPb: PairingPlaybookV1 = { ...check.value, enabled: true };
      playbooks = [enabledPb];
      config = {
        difficulty: 'standard',
        ...(enabledPb.styleOverrides ? { styleOverrides: enabledPb.styleOverrides } : {}),
      };
    }
  } else {
    const check = validatePlayerHabitProfile(candidate);
    if (!check.ok) {
      errors.push(check.error);
    } else {
      config = { difficulty: 'standard', habitProfile: check.value as PlayerHabitProfileV1 };
    }
  }

  if (errors.length > 0) {
    return {
      ok: false,
      kind,
      errors,
      deterministic: false,
      baselineActionCount: 0,
      guidedActionCount: 0,
      maxAbsActionBias: 0,
      maxAbsRouteBias: 0,
    };
  }

  const policy = new HeuristicPolicy();
  const baseInput = buildProbeInput({ difficulty: 'standard' });
  const guidedInput = buildProbeInput(config);
  const baseRes = policy.decide(baseInput);
  const guidedRes1 = policy.decide(guidedInput);
  const guidedRes2 = policy.decide(guidedInput);

  const deterministic = JSON.stringify(guidedRes1) === JSON.stringify(guidedRes2);
  if (!deterministic) errors.push('Non-deterministic HeuristicPolicy output for identical seed/input');

  const ctx = decisionContext(guidedInput);
  let maxAbsActionBias = 0;
  for (const offer of guidedInput.view.legalActions) {
    const b = Math.abs(computeActionHabitBias(ctx, offer, [], { playbooks }));
    if (b > maxAbsActionBias) maxAbsActionBias = b;
  }
  const maxAbsRouteBias = Math.max(
    Math.abs(computeRouteHabitBias(ctx, 'miyama_town', 0, 4, true, { playbooks })),
    Math.abs(computeRouteHabitBias(ctx, 'shinto', 0, 4, true, { playbooks })),
  );

  return {
    ok: errors.length === 0,
    kind,
    errors,
    deterministic,
    baselineActionCount: baseInput.view.legalActions.length,
    guidedActionCount: baseRes.command ? guidedInput.view.legalActions.length : 0,
    maxAbsActionBias,
    maxAbsRouteBias,
  };
}

function main(): void {
  const args = process.argv.slice(2);
  const fileIdx = args.indexOf('--file');
  if (fileIdx < 0 || !args[fileIdx + 1]) {
    console.error('Usage: npx tsx scripts/verify-ai-persona.ts --file <persona-or-playbook.json>');
    process.exitCode = 2;
    return;
  }
  const absPath = resolve(process.cwd(), args[fileIdx + 1]!);
  const parsed = JSON.parse(readFileSync(absPath, 'utf8'));
  const result = verifyPersonaOrPlaybook(parsed);
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
