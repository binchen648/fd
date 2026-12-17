// Locked Reference b2f9fa15, src/content/generated/legacy-content.json.
// Display names unified to "<属性>攻击<威力>" (e.g. 力量攻击2 / 敏捷攻击3 / 魔术攻击4).
export const printedLegacyBasicFaces = {
  'card.carda1': { attribute: 'a', name: '魔术攻击2', basePower: 2, cost: 0 },
  'card.carda2': { attribute: 'a', name: '魔术攻击3', basePower: 3, cost: 0 },
  'card.carda3': { attribute: 'a', name: '魔术攻击4', basePower: 4, cost: 0 },
  'card.carda4': { attribute: 'a', name: '魔术攻击5', basePower: 5, cost: 1 },
  'card.carda5': { attribute: 'a', name: '魔术攻击7', basePower: 7, cost: 3 },
  'card.cardb1': { attribute: 'b', name: '力量攻击2', basePower: 2, cost: 0 },
  'card.cardb2': { attribute: 'b', name: '力量攻击3', basePower: 3, cost: 0 },
  'card.cardb3': { attribute: 'b', name: '力量攻击4', basePower: 4, cost: 0 },
  'card.cardb4': { attribute: 'b', name: '力量攻击5', basePower: 5, cost: 1 },
  'card.cardb5': { attribute: 'b', name: '力量攻击7', basePower: 7, cost: 3 },
  'card.cardb6': { attribute: 'b', name: '力量攻击9', basePower: 9, cost: 5 },
  'card.cardq1': { attribute: 'q', name: '敏捷攻击2', basePower: 2, cost: 0 },
  'card.cardq2': { attribute: 'q', name: '敏捷攻击3', basePower: 3, cost: 0 },
  'card.cardq3': { attribute: 'q', name: '敏捷攻击4', basePower: 4, cost: 0 },
  'card.cardq4': { attribute: 'q', name: '敏捷攻击5', basePower: 5, cost: 1 },
  'card.cardq5': { attribute: 'q', name: '敏捷攻击7', basePower: 7, cost: 3 },
} as const;


export function printedLegacyBasicAttackFace(definitionId: string) {
  const id = definitionId.toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(printedLegacyBasicFaces, id)) return undefined;
  const face = printedLegacyBasicFaces[id as keyof typeof printedLegacyBasicFaces];
  const families = {a: ['magecraft', '魔术'], b: ['strength', '力量'], q: ['agility', '迅捷']} as const;
  const [family, attribute] = families[face.attribute];
  return {...face, family, attribute};
}

/** Gameplay classification only; the face lookup above also supplies printed non-Basic attacks. */
export function isPrintedBasicAttackId(definitionId: string): boolean {
  const id=definitionId.toLowerCase();
  if (['basic.preparation','basic.surveil','basic.luck','card.luck'].includes(id)) return true;
  if (/^basic\.(strength|agility|magecraft)\.[2-5]$/.test(id)) return true;
  const face=printedLegacyBasicAttackFace(id);
  return !!face && face.basePower >= 2 && face.basePower <= 5;
}
