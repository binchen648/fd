// L1 stays at the existing, stricter Vitest default (5s, below the 10s ceiling).
export const UNIT_TIMEOUT_MS = 5_000;
export const RUNTIME_TIMEOUT_MS = 20_000;
export const FULL_MATCH_TIMEOUT_MS = 90_000;

// Vitest 3 inline projects do not inherit its resolved cliExclude field. Retain
// the user's existing CLI exclusions in each project, without adding new ones.
export function cliExcludes(argv: readonly string[]): string[] {
  return argv.flatMap((value, index) => value.startsWith('--exclude=')
    ? [value.slice('--exclude='.length)]
    : value === '--exclude' && argv[index + 1] ? [argv[index + 1]!] : []);
}

export const rootTestFiles = [
  'packages/**/tests/**/*.test.ts',
  'packages/**/__tests__/**/*.test.ts',
  'scripts/tests/**/*.test.ts',
];

// These suites exercise Session, consumers, interactions or restore. Pure rule,
// compiler, schema and component tests retain their ordinary budget.
export const runtimeTestFiles = [
  'packages/rules/tests/regression/runtime*.test.ts',
  'packages/rules/tests/acceptance/**/*.test.ts',
  'packages/rules/tests/match*.test.ts',
  'packages/rules/src/__tests__/match*.test.ts',
  'packages/rules/src/__tests__/*integration*.test.ts',
  'packages/rules/tests/*consumer*.test.ts',
  'packages/rules/tests/*interaction*.test.ts',
  'packages/rules/tests/*integration*.test.ts',
  'packages/rules/tests/regression/*interaction*.test.ts',
  'packages/rules/tests/regression/*production*.test.ts',
  'packages/rules/tests/regression/*delivery*.test.ts',
  'packages/rules/tests/regression/*state-transform*.test.ts',
  'packages/rules/tests/regression/nitocris-source-native.test.ts',
  'packages/rules/tests/regression/round-transition.test.ts',
  'packages/rules/tests/regression/cb-a0-time-alter-origin-bullet.test.ts',
  'packages/rules/tests/regression/full-seven-player-match.test.ts',
  // Historical Runtime consumers with names predating the runtime-* convention.
  'packages/rules/tests/authoring-interpreter.test.ts',
  'packages/rules/tests/fb2-30-master-skill-definition-return.test.ts',
  'packages/rules/tests/fb2-31-event-player-relation.test.ts',
  'packages/rules/tests/fb2-32-source-state-conditions.test.ts',
  'packages/rules/tests/fb2-33-event-combat-outcome.test.ts',
  'packages/rules/tests/fb2-34-combat-reward-distribution.test.ts',
  'packages/rules/tests/fb2-35-round-active-attack-paid-cost-combat-power.test.ts',
  'packages/rules/tests/fb2-36-skill-use-forbid-selectors.test.ts',
  'packages/rules/tests/fb2-37-deployment-destinations.test.ts',
  'packages/rules/tests/fb2-38-current-round-combat-loss-condition.test.ts',
  'packages/rules/tests/fb2-39-game-start-player-status-assignment.test.ts',
  'packages/rules/tests/fb2-40-source-active-round-count.test.ts',
  'packages/rules/tests/fb2-41-current-round-combat-win-condition.test.ts',
  'packages/rules/tests/fb2-42-controlled-card-close-forbid.test.ts',
  'packages/rules/tests/fb2-43-event-location-equals-controller.test.ts',
  'packages/rules/tests/fb2-44-face-up-cards-per-round.test.ts',
  'packages/rules/tests/fb2-45-prebattle-defeat-round-attack-attribute.test.ts',
  'packages/rules/tests/fb2-46-battle-loss-vp-winner-reward.test.ts',
  'packages/rules/tests/fb2-47-controller-defeated-vp-reward.test.ts',
  'packages/rules/tests/fb2-48-combat-opponent-power-vp-reward.test.ts',
  'packages/rules/tests/fm05-territory-variant-extension.test.ts',
  'packages/rules/tests/seven-servant-decks.test.ts',
  'packages/rules/src/__tests__/all-card-types.test.ts',
  'packages/rules/src/__tests__/content-bridge.test.ts',
  'packages/rules/tests/core/card-source-state.test.ts',
  'packages/rules/tests/core/game-loop-action-play.test.ts',
  'packages/rules/tests/core/game-loop-action.test.ts',
  'packages/rules/tests/core/game-loop-battle-cleanup.test.ts',
  'packages/rules/tests/core/game-loop-round-start.test.ts',
  'packages/rules/tests/core/phase-machine.test.ts',
  'packages/rules/tests/regression/achilles-gale-advance.test.ts',
  'packages/rules/tests/regression/attack-play-classifier-regression.test.ts',
  'packages/rules/tests/regression/b11-conversion-binding-ownership.test.ts',
  'packages/rules/tests/regression/b67-native-medea-seals-authoring.test.ts',
  'packages/rules/tests/regression/battle-first-loss-delayed-activation-recert.test.ts',
  'packages/rules/tests/regression/battle-loss-resource-trigger.test.ts',
  'packages/rules/tests/regression/battle-loss-servant-reveal.test.ts',
  'packages/rules/tests/regression/battle-loss-unpreventable-vp-trigger.test.ts',
  'packages/rules/tests/regression/battle-result-optional-extra-vp-trigger.test.ts',
  'packages/rules/tests/regression/battle-result-optional-vp-trigger.test.ts',
  'packages/rules/tests/regression/battle-shared-victory-vp-trigger.test.ts',
  'packages/rules/tests/regression/battle-terminal-gatou-reward.test.ts',
  'packages/rules/tests/regression/battle-terminal-source-card-zone.test.ts',
  'packages/rules/tests/regression/battle-win-unique-create-card-trigger.test.ts',
  'packages/rules/tests/regression/battle-win-unique-luck-trigger.test.ts',
  'packages/rules/tests/regression/battle-winner-conformance.test.ts',
  'packages/rules/tests/regression/card-action-activate.test.ts',
  'packages/rules/tests/regression/card-action-add-to-attack.test.ts',
  'packages/rules/tests/regression/card-action-close.test.ts',
  'packages/rules/tests/regression/card-action-play-source-response.test.ts',
  'packages/rules/tests/regression/card-action-play.test.ts',
  'packages/rules/tests/regression/card-zone-core-direct-action.test.ts',
  'packages/rules/tests/regression/complex-skills-regression.test.ts',
  // These exercise MatchRoom/MatchSession with durable or signed restore.
  'packages/rules/tests/regression/carmilla-deployment-choice.test.ts',
  'packages/rules/tests/regression/carmilla-vampirism.test.ts',
  'packages/rules/tests/regression/preparation-upkeep-opening.test.ts',
  'packages/rules/tests/regression/fb2-alter-ego-transform.test.ts',
  'packages/rules/tests/regression/fb2-any-location-except-workshop-movement.test.ts',
  'packages/rules/tests/regression/fb2-ciel-s2-support-definition.test.ts',
  'packages/rules/tests/regression/fb2-deployment-resource-reward.test.ts',
  'packages/rules/tests/regression/fb2-event-rule-executable-bridge.test.ts',
  'packages/rules/tests/regression/fb2-fixed-controller-draw.test.ts',
  'packages/rules/tests/regression/fb2-fixed-controller-mana-cost.test.ts',
  'packages/rules/tests/regression/fb2-fixed-controller-resource-component.test.ts',
  'packages/rules/tests/regression/fb2-game-start-fixed-set-mana.test.ts',
  'packages/rules/tests/regression/fb2-game-start-rule-overrides.test.ts',
  'packages/rules/tests/regression/fb2-game-start-skill-provisioning.test.ts',
  'packages/rules/tests/regression/fb2-nonplayable-master-rule-archive.test.ts',
  'packages/rules/tests/regression/fb2-outer-god-life-subsystem.test.ts',
  'packages/rules/tests/regression/fb2-presence-concealment-pre-scoring.test.ts',
  'packages/rules/tests/regression/fb2-required-additional-play.test.ts',
  'packages/rules/tests/regression/fb2-round-number-formula.test.ts',
  'packages/rules/tests/regression/fb2-ruler-seal-subsystem.test.ts',
  'packages/rules/tests/regression/fb2-ryougi-s3-support-definition.test.ts',
  'packages/rules/tests/regression/fb2-saber-magic-resistance.test.ts',
  'packages/rules/tests/regression/fb2-source-play-basic-draw-trigger.test.ts',
  'packages/rules/tests/regression/fb2-terrain-deployment-bonus-metric.test.ts',
  'packages/rules/tests/regression/golden-card-content-pipeline.test.ts',
  'packages/rules/tests/regression/golden-flow-2-combat-power-winner-vp.test.ts',
  'packages/rules/tests/regression/lifecycle-source-active-runtime.test.ts',
  'packages/rules/tests/regression/resolution-dataflow.test.ts',
  'packages/rules/tests/regression/resource-numeric-core-direct-action.test.ts',
  'packages/rules/tests/regression/setup-create-to-skill-current-lineage.test.ts',
  'packages/rules/tests/regression/standard-endgame.test.ts',
  'packages/rules/tests/regression/trigger-resource-runtime.test.ts',
];

export interface TimingInput {
  file: string;
  name: string;
  fullName: string;
  project: string;
  state: string;
  durationMs: number | null;
  timeoutMs: number;
}

export interface TimingBaseline {
  file: string;
  name: string;
  durationMs: number | null;
  oldLimitMs: number | null;
  platform: string;
  nodeMajor: number;
  source: string;
  state: string;
}

export function describeTiming(input: TimingInput, previous?: TimingBaseline) {
  if (!Number.isFinite(input.timeoutMs) || input.timeoutMs <= 0) {
    throw new Error('Test timeout must be finite and positive');
  }
  const comparable = !!previous && previous.platform === process.platform
    && previous.nodeMajor === Number(process.versions.node.split('.')[0]);
  const measured = input.durationMs !== null && input.state !== 'skipped';
  const completedPair = input.state === 'passed' && previous?.state === 'passed';
  const deltaMs = measured && completedPair && previous?.durationMs != null
    ? input.durationMs! - previous.durationMs : null;
  return {
    ...input,
    tier: input.timeoutMs >= FULL_MATCH_TIMEOUT_MS ? 'L3'
      : input.project === 'runtime' || input.project === 'server' ? 'L2' : 'L1',
    oldLimitMs: previous?.oldLimitMs ?? null,
    exceedsOldLimit: measured && previous?.oldLimitMs != null
      ? input.durationMs! > previous.oldLimitMs : null,
    previousDurationMs: previous?.durationMs ?? null,
    previousState: previous?.state ?? null,
    baselineSource: previous?.source ?? null,
    comparableEnvironment: comparable,
    comparableDuration: comparable && completedPair && deltaMs !== null,
    deltaMs,
    regressionWarning: comparable && completedPair && deltaMs !== null && deltaMs > 1_000
      && input.durationMs! > previous!.durationMs! * 1.2,
  };
}
