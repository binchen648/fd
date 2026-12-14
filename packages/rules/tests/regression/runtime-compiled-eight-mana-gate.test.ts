import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import type { CardInstance } from '../../src/schema/card';
import { createSeededGameState } from '../../src/tools/seeded-state';

const library = JSON.parse(readFileSync(new URL('../../../../data/generated/fd-playtest-v1.content-library.json', import.meta.url), 'utf8'));
const gated = [
  "servant.amor.skill.sc-amor-2",
  "servant.carmilla.skill.sc-carmilla-2",
  "servant.hassanhf.skill.sc-hassanhf-1",
  "servant.hassanhf.skill.sc-hassanhf-2",
  "servant.kama.skill.sc-kama-2",
  "servant.oberon.skill.sc-oberon-1",
  "servant.sasaki.skill.sc-sasaki-2",
  "servant.siegfried.skill.sc-siegfried-1",
  "servant.okita-alt.skill.sc-okita-alt-2",
  "servant.hassanser.skill.sc-hassanser-3",
  "master.sion.skill.s5",
  "master.sion.skill.s6",
  "master.sion.skill.s7",
  "master.sion.skill.s8",
  "master.sion.skill.s9",
  "master.sion.skill.s10",
  "master.sion.skill.s16",
  "servant.oberon.skill.sc-oberon-2",
  "servant.bedivere.skill.sc-bedivere-3",
  "servant.hijikata.skill.sc-hijikata-3"
] as const;
const alwaysAbilities = ['servant.vlad.skill.sc-vlad-1', 'servant.chiron.skill.sc-chiron-2'] as const;
const bedivere = 'servant.bedivere.skill.sc-bedivere-3';
const pretender = 'servant.oberon.skill.sc-oberon-2';
const noGate = [
  'servant.okita-alt.skill.sc-okita-alt-3',
  'servant.sasaki.skill.sc-sasaki-1',
  'servant.carmilla.skill.sc-carmilla-1',
  'master.sion.skill.s11',
] as const;
function physical(instanceId: string, definitionId: string, zone: CardInstance['zone']): CardInstance {
  return { instanceId, definitionId, zone, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
    visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } };
}
function setup(id: string, mana: number) {
  const s = createSeededGameState({ activeSeats: [1, 2, 3, 4, 5, 6, 7] });
  s.round.activePhase = 'action';
  s.round.prioritySeat = 1;
  for (const p of s.players) p.locationId = 'shinto';
  s.players[0]!.mana = mana;
  if (id.startsWith('servant.')) s.players[0]!.servantCardId = id.split('.skill.')[0]!;
  initialize();
  function initialize() {
    s.cards = [];
    rules.initializeAbilityRuntime(s, library.rules);
    s.cards = [physical('source', id, 'skill'), physical('partner', 'card.cardb1', 'hand')];
    rules.initializeActionTurns(s);
    expect(rules.dispatchAbilityCommand(s, 'p1', { type: 'skip_normal_move' }).ok).toBe(true);
  }
  return s;
}
const stage = { type: 'stage_attack_card' as const, cardInstanceId: 'source', faceDown: false };
type State = ReturnType<typeof setup>;
const tryStage = (s: State) => rules.dispatchAbilityCommand(s, 'p1', stage);
function confirm(s: State) {
  expect(rules.dispatchAbilityCommand(s, 'p1', {
    type: 'stage_attack_card', cardInstanceId: 'partner', faceDown: true,
  }).ok).toBe(true);
  expect(rules.dispatchAbilityCommand(s, 'p1', { type: 'confirm_staged_attack' }).ok).toBe(true);
  expect(s.cards.find(c => c.instanceId === 'source')?.zone).toBe('attack_area');
}

describe('compiled skill-zone gate vs direct addition', () => {
  it.each(gated)('%s rejects ordinary 7 mana, but at 8 pays only printed cost', id => {
    const below = setup(id, 7);
    expect(tryStage(below).ok).toBe(false);
    expect(below.players[0]!.mana).toBe(7);
    expect(below.cards.find(c => c.instanceId === 'source')?.zone).toBe('skill');
    const enough = setup(id, 8);
    expect(tryStage(enough).ok).toBe(true);
    confirm(enough);
    expect(enough.players[0]!.mana).toBe(8 - library.rules.cards[id].cardFace.cost);
  });
  it.each(noGate)('%s keeps its printed low-mana exception', id => {
    const mana = library.rules.cards[id].cardFace.cost as number;
    const s = setup(id, mana);
    expect(tryStage(s).ok).toBe(true);
    confirm(s);
    expect(s.players[0]!.mana).toBe(0);
  });
  it.each(alwaysAbilities)('%s is not an ordinary attack even at 8', id => {
    const s = setup(id, 8);
    expect(rules.classifyCardPlay(library.rules.cards[id]).playKind).toBe('ability_only');
    expect(tryStage(s).ok).toBe(false);
    expect(s.cards.find(c => c.instanceId === 'source')?.zone).toBe('skill');
  });
  it('lets Bedivere directly join at 0 mana without opening the ordinary play inlet', () => {
    const s = setup(bedivere, 0);
    expect(tryStage(s).ok).toBe(false);
    s.cards.push(physical('top1', 'card.cardb1', 'deck'), physical('top2', 'card.cardb1', 'deck'));
    expect(rules.dispatchAbilityCommand(s, 'p1', { type: 'activate_ability', cardInstanceId: 'source',
      abilityId: 'sc-bedivere-3.grip-the-sword' }).ok).toBe(true);
    expect(s.cards.find(c => c.instanceId === 'source')?.zone).toBe('attack_area');
    expect(s.players[0]!.mana).toBe(0);
    expect(s.abilityRuntime!.attackPlayFacts?.some(f => f.instanceId === 'source') ?? false).toBe(false);
  });
  it('lets Pretender join below eight when the true-name event occurs', () => {
    const s = setup(pretender, 0);
    expect(tryStage(s).ok).toBe(false);
    rules.processAbilityEvent(s, { id: 'verified-pretender-native-reveal', type: 'on_true_name_revealed', playerId: 'p1' });
    expect(s.cards.find(c => c.instanceId === 'source')?.zone).toBe('attack_area');
    expect(s.players[0]!.mana).toBe(0);
    expect(s.abilityRuntime!.attackPlayFacts?.some(f => f.instanceId === 'source') ?? false).toBe(false);
  });
});

