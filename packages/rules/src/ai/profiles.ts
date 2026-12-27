import { mergeHabitStyleOverrides } from './habit-bias';
import type { AiArchetype, AiSeatConfig, StrategicIntent, StrategyProfile } from './types';

export function defaultArchetype(servantClass = ''): AiArchetype {
  switch (servantClass.toLowerCase()) {
    case 'berserker': case 'lancer': case '狂战士': case '枪兵': return 'aggressive';
    case 'caster': case 'rider': case '魔术师': case '骑兵': return 'builder';
    case 'assassin': case 'ruler': case '暗杀者': case '裁定者': return 'control';
    default: return 'balanced';
  }
}

const styles: Record<AiArchetype, Partial<StrategyProfile>> = {
  aggressive: { aggression: 1.65, manaConservation: 0.5, riskTolerance: 1.6 },
  builder: { aggression: 0.6, manaConservation: 1.7, riskTolerance: 0.6, vpGreed: 0.85 },
  control: { leaderTargeting: 1.8, responseReadiness: 1.6, bluffFaceDown: 1.4 },
  balanced: {},
};

export function strategyProfile(config: AiSeatConfig, servantClass?: string): StrategyProfile {
  const level = config.difficulty;
  const base: StrategyProfile = {
    aggression: 1, manaConservation: 1, vpGreed: 1, leaderTargeting: level === 'advanced' ? 1.4 : 1,
    responseReadiness: level === 'advanced' ? 1.25 : 1, bluffFaceDown: 0.45, riskTolerance: 1,
    noiseLevel: level === 'novice' ? 1.8 : level === 'standard' ? 0.16 : 0.001,
    ...styles[config.archetype ?? defaultArchetype(servantClass)],
  };
  return mergeHabitStyleOverrides(base, config);
}

export function mergeIntent(profile: StrategyProfile, intent?: StrategicIntent): StrategyProfile {
  const result = { ...profile };
  for (const key of Object.keys(profile) as (keyof StrategyProfile)[]) {
    const delta = intent?.weightDeltas?.[key];
    if (delta !== undefined && Number.isFinite(delta)) result[key] = Math.max(0, Math.min(2, result[key] + delta));
  }
  return result;
}
