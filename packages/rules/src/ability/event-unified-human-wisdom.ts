export const HUMAN_WISDOM = {
  id:'event.alien_god.unified_human_wisdom',
  name:'人智统合真国',
  printedReward:5,
  amountPerCondition:3,
  specialAmountPerCondition:5,
} as const;

export interface HumanWisdomAttack {
  instanceId:string;
  definitionId:string;
  attributes:readonly string[];
  power:number;
  raisedByEnvironment:boolean;
}

export const humanWisdomLabels = {
  limited_attributes:'人智统合真国：至多两种攻击属性',
  same_parity:'人智统合真国：攻击威力同奇偶',
  includes_luck:'人智统合真国：攻击含《幸运》',
  environment_increase:'人智统合真国：攻击受局势或事件加成',
} as const;
export type HumanWisdomCondition=keyof typeof humanWisdomLabels;

export function humanWisdomConditions(input: readonly HumanWisdomAttack[]): HumanWisdomCondition[] {
  const attacks=[...new Map(input.map(attack=>[attack.instanceId,attack])).values()];
  if (attacks.length<2) return [];
  const result:HumanWisdomCondition[]=[];
  if (new Set(attacks.flatMap(attack=>attack.attributes)).size<=2) result.push('limited_attributes');
  if (attacks.every(attack=>Number.isSafeInteger(attack.power)) &&
      new Set(attacks.map(attack=>Math.abs(attack.power%2))).size===1) result.push('same_parity');
  if (attacks.some(attack=>attack.definitionId==='basic.luck'||attack.definitionId==='card.luck')) result.push('includes_luck');
  if (attacks.some(attack=>attack.raisedByEnvironment)) result.push('environment_increase');
  return result;
}
