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
  'packages/rules/tests/regression/round-transition.test.ts',
  'packages/rules/tests/regression/cb-a0-time-alter-origin-bullet.test.ts',
  'packages/rules/tests/regression/full-seven-player-match.test.ts',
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
}

export function describeTiming(input: TimingInput, previous?: TimingBaseline) {
  if (!Number.isFinite(input.timeoutMs) || input.timeoutMs <= 0) {
    throw new Error('Test timeout must be finite and positive');
  }
  const comparable = !!previous && previous.platform === process.platform
    && previous.nodeMajor === Number(process.versions.node.split('.')[0]);
  const measured = input.durationMs !== null && input.state !== 'skipped';
  const deltaMs = measured && previous?.durationMs != null
    ? input.durationMs! - previous.durationMs : null;
  return {
    ...input,
    tier: input.timeoutMs >= FULL_MATCH_TIMEOUT_MS ? 'L3'
      : input.project === 'runtime' || input.project === 'server' ? 'L2' : 'L1',
    oldLimitMs: previous?.oldLimitMs ?? null,
    exceedsOldLimit: measured && previous?.oldLimitMs != null
      ? input.durationMs! > previous.oldLimitMs : null,
    previousDurationMs: previous?.durationMs ?? null,
    baselineSource: previous?.source ?? null,
    comparableEnvironment: comparable,
    deltaMs,
    regressionWarning: comparable && deltaMs !== null && deltaMs > 1_000
      && input.durationMs! > previous!.durationMs! * 1.2,
  };
}
