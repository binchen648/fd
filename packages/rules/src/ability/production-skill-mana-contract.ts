import type { CompiledPlaytestContentLibrary } from '@fd/content';
import type { ExecutableCardDefinition, RuleNode } from './types';
import { isRedSkillCard } from './skill-copy-stance';
import { isBeastAttackDefinition } from './chaos-beast-deck';
import { sha256Hex } from './portable-sha256';
import { nodes } from './authoring-value-readers';

/** Compile-only evidence. These rows cannot grant an exception at runtime.
 * Source: exact formal generated output at 78b1cc37; Ciel's separately reviewed
 * selectable candidate #977 e84b58b7. Printed hashes bind the actual card text;
 * gate hashes bind owner, identity, origin, timing and existing gate shape.
 * Adding/changing a row requires separate owner approval and independent review.
 */
const REVIEWED_EXISTING_EXCEPTIONS = [
  ["master.ciel", "master.ciel.skill.s2", "reviewed formal admission #977, printed low-mana exception (only after becoming selectable)", "12f7f6379c73d8ff648eff78c0ba08460e4ed27c7c11a991ada3695fd81fcbb5", "b8837821be90f84d889e2216d6ece5a45aeae6b73edc57ebe7c68b8271c93688"],
  ["master.rin", "master.rin.skill.gandr", "native Gem effect creates and immediately joins the attack, no independent skill purchase", "a31faf5b16c52594c5df98e9077c5da66442272dc1fa14d00194a99b81f3cfb6", "e94a550a84c5fafc95b29837781d6f1eb7422ab895fb67e643b623b5b3d90032"],
  ["master.sion", "master.sion.skill.new-chaldea.berserker", "printed low-mana class-training exception", "f66880d6212572b2e6d5bd98f6c225288e8776655f8b5886480676b2c2179cec", "c1c0768eec9d1b22f294df4092b756903a7dab5ccc7929cf0599d794526acb07"],
  ["master.sion", "master.sion.skill.s11", "printed low-mana card exception", "7256e7964697246b06d3861a075f2beeb906f7e4b2248ba31435393f5f28c8fc", "b5032415129cdb9dabf94ce19989b374b3436181a1f342e66cfb2615e8fc01eb"],
  ["servant.angra", "servant.angra.skill.sc-angra-3", "printed low-mana card exception", "12c80006b8157e92652f08f6cdfa5ed3154a22b584489566081c6f13ef226ed8", "d85df31e07095c370583c382bf7e74d6bbfeb63e79db2b4d3f4bb8ccd5a2fa4f"],
  ["servant.artoria-alt", "servant.artoria-alt.skill.sc-artoria-alt-2", "printed low-mana card exception", "59aa115fd516aa7b4828f663e59e3e606e853ff10a9ab30b2346372006eebdf8", "72a52fcf90065394268dd963d720c0b0bda505dc49303bf6a23cfcbf68b9ea15"],
  ["servant.carmilla", "servant.carmilla.skill.sc-carmilla-1", "printed low-mana card exception", "224e20bbfac78c16d1230e81c1417bee7873798b31a01696499722f79ca9e753", "1528c43bed934c1fe685bef90e29437749143e2af2c8b1d0ea37f29a98f50eb5"],
  ["servant.darius", "servant.darius.skill.sc-darius-1", "printed low-mana card exception, exact zero threshold", "140fbed2b3d455403639cbd3987c20b25279fdd61a28daedaac19892a34ec9e6", "e501ea0b7e31062c5a0e4248e53235951f3170b7a268059e3dd4e8d4e3ee91ad"],
  ["servant.edison", "servant.edison.skill.sc-edison-1", "printed low-mana card exception", "f7a5276eedf80282f5b65beb67bc52c83a37e74ec61e2f69fe7cb5db4c8a2222", "9078d7ac21284e5a07ae235e9a397ff5d69ed4152bbd46d43d06ef5d14f7adce"],
  ["servant.frank", "servant.frank.skill.sc-frank-1", "owner-approved printed low-mana card exception, formal Frank admission", "a01ac8934f5e23f23a54e1249ac17c28a7dcf12ec7cf47b8d20ebd7120a83aad", "856f11b19d6ba2119a8618f4ad6f9b6f7cbdb508db465ed700e0c27b7e74b85f"],
  ["servant.ibaraki", "servant.ibaraki.skill.sc-ibaraki-2", "printed reverse possession requirement strictly below eight", "cb40cf7b139e05d10812ef72501fe09cb3e402832234af95422aa940800dc6ee", "64433f129f2c700a606776b55beaf262645581df7cf1745b06fd0acf885de39f"],
  ["servant.kintoki", "servant.kintoki.skill.sc-kintoki-1", "printed low-mana card exception", "80a764aad48fb0aeda2c91089411d1cee07e8e0108e6c14a231d7b8254327dec", "4242ee418eee154e8a6e34bb26c37cfccf87216d9e42c7b22a45803ede3a4e6d"],
  ["servant.kintoki", "servant.kintoki.skill.sc-kintoki-2", "printed low-mana card exception", "80a764aad48fb0aeda2c91089411d1cee07e8e0108e6c14a231d7b8254327dec", "563b2ded224a5e549a3c5fcd3239249a5c2eba35aa5eb3a3fafff3d8191ff802"],
  ["servant.mandricardo", "servant.mandricardo.skill.sc-mandricardo-2", "printed playable-as-hand-card low-mana exception, formal Mandricardo admission", "a1289bd1df218fa208b99d2896b00c5cddb639377c4bb67117c650dde2f07f68", "661c1fac483b5b9df3823d5cd927b46681cb069a12113d547772e1b8fef45c18"],
  ["servant.nitocris", "servant.nitocris.skill.sc-nitocris-1", "printed low-mana card exception", "a3e1f4ba59401c7eeea1af4b640b4c87057c3f197ef531a3f718df79bd1d685d", "0643cda67bd07f56436868a10472d707629602b63613752258764d34b6ff2d2e"],
  ["servant.okita-alt", "servant.okita-alt.skill.sc-okita-alt-3", "printed low-mana card exception", "b696f579bf88c8bc05db0c38bacca19954bdc56a1b8aa3fe5a2c2424edb70603", "a2ba2eb4980e7b10e62817bf7e9783936fa35ce90a47b7507aa6ad78d936cf75"],
  ["servant.parvati", "servant.parvati.skill.sc-parvati-2", "printed low-mana card exception, formal Parvati admission", "1e286d7f9b13bbe8dfbae9b0ca130ae9d417de936725804a0b4a49b43450f8b5", "ec68196f1459555baab5d3e0dbbd706b5fe9d6d67ce8f29c7af029b4469185a8"],
  ["servant.robin", "servant.robin.skill.sc-robin-2", "printed low-mana card exception while preserving its batch restriction", "74069adaa36d01c309c3fd89683854684a3efeddf6cc883a83ecb2c600940e4f", "576a1830a9f9297d2a061a4a76c901d594d383e762446d4806de6d8c99cb7717"],
  ["servant.sasaki", "servant.sasaki.skill.sc-sasaki-1", "printed low-mana card exception (not Triple Blade)", "67a6ece036e85c2afbe69a2e85a83291b9d1bd6078c74d5ced58122b06454394", "bd0dc6b05b1fc391897476328e2ee3d222884b44f10815dba8f4e6a9812a9d17"],
  ["servant.shuten", "servant.shuten.skill.sc-shuten-2", "printed low-mana additional play exception", "1c9c1ada003b307410a06fd8a8c2efe99b84cdf26a7e763686e78e134be0e6af", "89506ea0284ba960cba3028ea8aeb305d14e4e60cf1132f35522a8091c99154d"],
] as const;

const manaGateRules = new Set(['skill_zone_mana_at_least', 'skill_zone_mana_requirement']);
const manaRequirementTypes = new Set(['skill_zone_mana_at_least', 'controller_mana_at_least', 'min_mana']);

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map(key => [key, canonical(record[key])]));
  }
  return value;
}
function gateModifiers(card: ExecutableCardDefinition) {
  return card.abilities.flatMap(ability => ability.ruleModifiers.filter(modifier => manaGateRules.has(String(modifier.rule)))
    .map(modifier => ({ abilityId: ability.id, kind: ability.kind, activation: ability.activation,
      executionMode: ability.execution.mode, modifier })));
}
function gateFingerprint(card: ExecutableCardDefinition): string {
  return sha256Hex(JSON.stringify(canonical({ cardId: card.id, ownerId: card.ownerId ?? null,
    cardType: card.cardType, playKind: card.playKind, destinationZone: card.destinationZone, mode: card.mode,
    initialZone: card.initialZone ?? null, initialPlacement: card.initialPlacement ?? null, playTiming: card.playTiming,
    playRequirements: card.playRequirements, faceRequirements: nodes(card.cardFace.requirements),
    gateModifiers: gateModifiers(card) })));
}
function containsManaRequirement(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsManaRequirement);
  if (value === null || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return manaRequirementTypes.has(String(row.type)) || Object.values(row).some(containsManaRequirement);
}
function canonicalEightRequirement(requirement: RuleNode): boolean {
  return requirement.type === 'skill_zone_mana_at_least' && requirement.value === 8 &&
    Object.keys(requirement).sort().join(',') === 'type,value';
}

/** Assert content admission, not play eligibility. Only selectable official
 * native red attack definitions are checked; direct effect joins and dynamic
 * copies are not new native card definitions. An absent initialZone is not an
 * exemption: ordinary deferred/ascension cards can enter the skill zone. */
export function validateProductionSkillManaGates(
  library: Pick<CompiledPlaytestContentLibrary, 'pack' | 'masters' | 'servants' | 'cards'>,
  cards: Readonly<Record<string, ExecutableCardDefinition>>,
): void {
  if (library.pack.id !== 'fd-playtest-v1') return; // do not rewrite historical/partial archives
  const owners = new Set([...library.masters, ...library.servants].map(role => role.id));
  const display = new Map(library.cards.map(card => [card.id, card]));
  for (const card of Object.values(cards)) {
    if (!card.ownerId || !owners.has(card.ownerId) || !isRedSkillCard(card) || card.playKind !== 'attack') continue;
    const text = display.get(card.id)?.printedText;
    const reject = (reason: string): never => { throw new Error(`Production skill mana gate: ${card.id}: ${reason}`); };
    if (typeof text !== 'string') reject('missing official printed card evidence');
    const legacy = REVIEWED_EXISTING_EXCEPTIONS.find(row => row[1] === card.id);
    if (legacy) {
      if (card.ownerId !== legacy[0] || sha256Hex(text!) !== legacy[3] || gateFingerprint(card) !== legacy[4])
        reject(`reviewed exception evidence changed (${legacy[2]}); independent owner review required`);
      continue;
    }
    const requirements = card.playRequirements.concat(nodes(card.cardFace.requirements));
    const modifiers = gateModifiers(card);
    if (isBeastAttackDefinition(card)) {
      // The shared exact Beast definition reader binds the outside-game hand
      // pool, not every master card with an outside-game initial placement.
      if (card.initialZone !== undefined || requirements.length || modifiers.length)
        reject('native Beast hand-pool contract changed; independent owner review required');
      continue;
    }
    const manaRequirements = requirements.filter(containsManaRequirement);
    if (!manaRequirements.length || !manaRequirements.every(canonicalEightRequirement) || modifiers.length)
      reject('expected explicit skill_zone_mana_at_least: 8; printed fee is separate, unreviewed exception forbidden');
  }
}
