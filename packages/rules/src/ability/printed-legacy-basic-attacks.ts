// Locked Reference b2f9fa15, src/content/generated/legacy-content.json.
export const printedLegacyBasicFaces = {
  'card.carda1': { attribute: 'a', name: '低位魔法', basePower: 2, cost: 0 },
  'card.carda2': { attribute: 'a', name: '中位魔法', basePower: 3, cost: 0 },
  'card.carda3': { attribute: 'a', name: '高位魔法', basePower: 4, cost: 0 },
  'card.carda4': { attribute: 'a', name: '高位魔法', basePower: 5, cost: 1 },
  'card.carda5': { attribute: 'a', name: '狂战士魔法1', basePower: 7, cost: 3 },
  'card.cardb1': { attribute: 'b', name: '迫击', basePower: 2, cost: 0 },
  'card.cardb2': { attribute: 'b', name: '强打', basePower: 3, cost: 0 },
  'card.cardb3': { attribute: 'b', name: '浑身的一击', basePower: 4, cost: 0 },
  'card.cardb4': { attribute: 'b', name: '会心的一击', basePower: 5, cost: 1 },
  'card.cardb5': { attribute: 'b', name: '狂战士力量1', basePower: 7, cost: 3 },
  'card.cardb6': { attribute: 'b', name: '狂战士力量2', basePower: 9, cost: 5 },
  'card.cardq1': { attribute: 'q', name: '翻弄', basePower: 2, cost: 0 },
  'card.cardq2': { attribute: 'q', name: '瞬间移动', basePower: 3, cost: 0 },
  'card.cardq3': { attribute: 'q', name: '瞬间的一击', basePower: 4, cost: 0 },
  'card.cardq4': { attribute: 'q', name: '刹那的一击', basePower: 5, cost: 1 },
  'card.cardq5': { attribute: 'q', name: '狂战士迅捷1', basePower: 7, cost: 3 },
} as const;


export function printedLegacyBasicAttackFace(definitionId: string) {
  const id = definitionId.toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(printedLegacyBasicFaces, id)) return undefined;
  const face = printedLegacyBasicFaces[id as keyof typeof printedLegacyBasicFaces];
  const families = {a: ['magecraft', '魔术'], b: ['strength', '力量'], q: ['agility', '迅捷']} as const;
  const [family, attribute] = families[face.attribute];
  return {...face, family, attribute};
}
