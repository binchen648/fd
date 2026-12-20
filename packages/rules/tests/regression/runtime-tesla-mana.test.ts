import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { roundTotalPowerAdjustment as playerCombatTotalPowerAdjustment } from '../../src/ability/outer-god-life';
import { hasEffectDefeat } from '../../src/ability/effect-defeat';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { GameState } from '../../src/schema/game';


const TIMING_FIXTURE = 'packages/rules/tests/fixtures/b15-tesla-historical-timing.json';
const ROOT = 'servant.tesla';
const SC1 = `${ROOT}.skill.sc-tesla-1`;
const SC2 = `${ROOT}.skill.sc-tesla-2`;
const SC3 = `${ROOT}.skill.sc-tesla-3`;
const TEXT_SHA = [
  '194e48dddeeca6572784bf75bf20031e29c74f5158eb3cfbcfa2c6413b4d0e62',
  '9cf778b4ccd6aba23d1262e8e5e1b7d36bd3a4588891f1b3259703d4f672ec12',
  'b20d1e984e508c838673d2b5bd596be6ff7620e93dd9bc694e3ca8f6468478f9',
];

const sha = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
function rawArchive(path = TIMING_FIXTURE) { return JSON.parse(readFileSync(path, 'utf8')); }
function pack(path = TIMING_FIXTURE) {
  const loaded = rules.loadAuthoringJson(rawArchive(path));
  expect(loaded.report).toEqual([]);
  return loaded;
}
function add(state: GameState, definitionId: string, owner: string, instanceId: string, zone = 'attack_area', active = true) {
  state.cards.push({ instanceId, definitionId, ownerPlayerId: owner, controllerPlayerId: owner, zone,
    visibility: ['field', 'attack_area'].includes(zone) ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: owner } } as any);
  state.abilityRuntime!.cardState[instanceId] = { active, faceDown: false, playedRound: state.round.roundNumber };
  return instanceId;
}
function setup(path = TIMING_FIXTURE) {
  const loaded = pack(path);
  const state = createSeededGameState({ activeSeats: [1, 2, 3] });
  state.cards = [];
  state.round.activePhase = 'action'; state.round.prioritySeat = 1;
  for (const player of state.players) player.mana = 10;
  state.players[0]!.locationId = 'miyama_town';
  state.players[1]!.locationId = 'miyama_town';
  state.players[2]!.locationId = 'shinto';
  rules.initializeAbilityRuntime(state, loaded, { seed: 20260929 });
  return { state, loaded };
}
function playFromSkill(state: GameState, definitionId: string, instanceId: string) {
  add(state, definitionId, 'p1', instanceId, 'skill', false);
  const action = rules.getLegalActions(state, 'p1').find((entry) => entry.type === 'play_card' && entry.cardInstanceId === instanceId);
  expect(action).toBeDefined();
  const out = rules.dispatchAbilityCommand(state, 'p1', action!);
  expect(out, JSON.stringify(out)).toMatchObject({ ok: true });
  return instanceId;
}
function sessionFor(state: GameState) {
  const session = rules.createMatchSession({ humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2', 'p3'], restorePackKind: 'trusted_authoring_fixture' });
  session.state = state; session.logs = []; session.replay = []; session.replaySnapshots = []; session.battleHistory = [];
  return session;
}

describe('B15 Tesla candidate archive and historical timing boundary', () => {
  it('loads all three exact frozen Tesla skill definitions', () => {
    const raw = rawArchive(TIMING_FIXTURE); const loaded = pack(TIMING_FIXTURE);
    expect(raw).toMatchObject({ id: ROOT, name: '尼古拉·特斯拉', class: 'Archer' });
    expect(raw.cards.map((card: any) => card.id)).toEqual([SC1, SC2, SC3]);
    expect(raw.cards.map((card: any) => sha(card.printedText))).toEqual(TEXT_SHA);
    expect(raw.cards.map((card: any) => [card.cardFace.typeLabel, card.cardFace.attributes, card.cardFace.cost, card.cardFace.basePower])).toEqual([
      ['特殊', ['特殊'], 6, 0], ['宝具', ['宝具'], 0, 3], ['魔术/宝具', ['魔术', '宝具'], 5, 12],
    ]);
    expect(raw.cards.map((card: any) => card.playRequirements)).toEqual([
      [{ type: 'skill_zone_mana_at_least', value: 8 }],
      [{ type: 'skill_zone_mana_at_least', value: 8 }],
      [{ type: 'skill_zone_mana_at_least', value: 8 }],
    ]);
    const privileged = Object.values(loaded.cards).flatMap((card: any) => card.abilities)
      .filter((ability: any) => ability.effects.some((effect: any) => [
        'same_location_other_player_mana_spend_reward', 'self_mana_overflow_round_power_close',
        'opponent_mana_overflow_defeat', 'lose_all_controller_mana_add_round_power', 'grant_same_location_opponents_mana',
      ].includes(effect.type)));
    expect(privileged).toHaveLength(6);
    expect(privileged.every(rules.isAcceptedManaTransactionAbility)).toBe(true);
    expect(loaded.cards[SC2]!.abilities.some((ability) => ability.id === 'sc-tesla-2.true-name-release')).toBe(true);
    expect(loaded.cards[SC3]!.abilities.some((ability) => ability.id === 'sc-tesla-3.true-name-release')).toBe(true);
  });

  it('enforces the final 8-mana skill-zone gate for both candidate cards and pays their printed costs', () => {
    for (const [cardId, printedCost] of [[SC1, 6], [SC2, 0]] as const) {
      const low = setup(); low.state.players[0]!.mana = 7; const lowId = add(low.state, cardId, 'p1', `${cardId}:low`, 'skill', false);
      expect(rules.getLegalActions(low.state, 'p1').some((entry) => entry.type === 'play_card' && entry.cardInstanceId === lowId)).toBe(false);
      const exact = setup(); exact.state.players[0]!.mana = 8; const id = add(exact.state, cardId, 'p1', `${cardId}:exact`, 'skill', false);
      const action = rules.getLegalActions(exact.state, 'p1').find((entry) => entry.type === 'play_card' && entry.cardInstanceId === id);
      expect(action).toBeDefined();
      expect(rules.dispatchAbilityCommand(exact.state, 'p1', action!).ok).toBe(true);
      const expectedMana = cardId === SC2 ? 0 : 8 - printedCost;
      expect(exact.state.players[0]!.mana).toBe(expectedMana);
    }
  });

  it('runs real sc1 spend reward, storage-overflow Power stacking, and canonical battle-terminal close', () => {
    const spend = setup(); const sc1 = add(spend.state, SC1, 'p1', 'tesla-sc1-spend');
    spend.state.players[0]!.mana = 4; spend.state.players[1]!.mana = 10;
    rules.spendMana(spend.state, 'p2', 2);
    expect(spend.state.players[0]!.mana).toBe(6);
    expect(spend.state.abilityRuntime!.events.some((event) => event.type === 'same_location_mana_spend_reward' && event.sourceCardId === sc1)).toBe(true);

    const overflow = setup(); const overflowSc1 = add(overflow.state, SC1, 'p1', 'tesla-sc1-overflow');
    overflow.state.players[0]!.mana = 12;
    rules.grantMana(overflow.state, 'p1', 1, { source: 'generic' });
    rules.grantMana(overflow.state, 'p1', 2, { source: 'generic' });
    expect(playerCombatTotalPowerAdjustment(overflow.state, 'p1')).toBe(10);
    expect(overflow.state.abilityRuntime!.cardState[overflowSc1]!.manaOverflowCloseAfterBattle).toMatchObject({ round: overflow.state.round.roundNumber });
    const terminal = `battle-phase:${overflow.state.round.roundNumber}`;
    rules.processAbilityEvent(overflow.state, { id: `${terminal}:after_battle_ended`, type: 'after_battle_ended', battlePhaseResolutionId: terminal });
    expect(overflow.state.cards.find((card) => card.instanceId === overflowSc1)).toMatchObject({ zone: 'skill', controllerPlayerId: 'p1' });
    expect(overflow.state.abilityRuntime!.cardState[overflowSc1]).toMatchObject({ active: false, faceDown: false });
  });

  it('runs real sc2 overflow defeat and on-play lose-all-mana Power conversion with true-name reveal', () => {
    const passive = setup(); add(passive.state, SC2, 'p1', 'tesla-sc2-passive'); passive.state.players[1]!.mana = 12;
    rules.grantMana(passive.state, 'p2', 1, { source: 'generic' });
    expect(hasEffectDefeat(passive.state,'p2')).toBe(true);

    const play = setup(); play.state.players[0]!.mana = 8;
    playFromSkill(play.state, SC2, 'tesla-sc2-play');
    expect(play.state.players[0]!.mana).toBe(0);
    expect(playerCombatTotalPowerAdjustment(play.state, 'p1')).toBe(8);
    expect(play.state.abilityRuntime!.revealedServants).toContain('p1');
    expect(play.state.abilityRuntime!.events.filter((event) => event.type === 'same_location_mana_spend_reward')).toHaveLength(0);
  });

  it('offers S3 manually and does not repeat it when passing or restoring', () => {
    const { state } = setup(TIMING_FIXTURE); state.players[0]!.mana = 8; state.players[1]!.mana = 8;
    const sc3 = playFromSkill(state, SC3, 'tesla-sc3-play');
    expect(state.players[0]!.mana).toBe(3);
    expect(state.players[1]!.mana).toBe(10);
    expect(state.abilityRuntime!.revealedServants).toContain('p1');

    state.round.prioritySeat = 1;
    rules.advanceAbilityPhase(state, 'battle', state.round.roundNumber);
    expect(state.players[1]!.mana).toBe(10);
    const before=structuredClone(state);
    const command=rules.getLegalActions(state,'p1').find(entry=>entry.type==='activate_ability' && entry.abilityId==='sc-tesla-3.combat-grant')!;
    expect(command).toBeDefined(); expect(state).toEqual(before);
    const session=sessionFor(state);
    expect(session.dispatchPlayerAction('p1',command).ok).toBe(true);
    expect(state.players[1]!.mana).toBe(12);
    const receipts=session.projectToClientState('spectator:tesla-journal').logs
      .flatMap(row=>Array.isArray(row.payload?.tableJournal) ? row.payload.tableJournal : []);
    expect(receipts).toEqual(expect.arrayContaining([expect.objectContaining({
      actor:'p1',source:sc3,outcome:'applied',players:['p2'],deltas:[{player:'p2',amount:2,resource:'mana'}],
    })]));
    const scout=session.projectToClientState('spectator:tesla-journal');
    expect(scout.recentVisualEvents?.some(e=>e.kind==='chain_node_updated' && e.cardInstanceId===sc3 &&
      e.abilityId==='sc-tesla-3.combat-grant' && e.effectOutcome==='applied' && e.resolutionStatus==='resolved')).toBe(true);
    const restored=rules.restoreMatchSession(session.serializeSession(),{restorePackKind:'trusted_authoring_fixture'});
    expect(restored.passPriority('p1').ok).toBe(true);
    expect(restored.state.abilityRuntime!.events.filter(event=>event.type==='same_location_opponent_mana_granted' && event.abilityId==='sc-tesla-3.combat-grant')).toHaveLength(1);
  });

  it('round-trips accepted sc1 overflow-close provenance through MatchSession restore', () => {
    const { state } = setup(); const sc1 = add(state, SC1, 'p1', 'tesla-sc1-restore'); state.players[0]!.mana = 12;
    state.round.activePhase='advance';
    rules.grantMana(state, 'p1', 1, { source: 'generic' });
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(sessionFor(state).serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    expect(restored.state.abilityRuntime!.cardState[sc1]!.manaOverflowCloseAfterBattle).toMatchObject({
      round: state.round.roundNumber,
      sourceAbilityId: 'sc-tesla-1.overflow-power-close',
    });
  });

  it('strictly compiles the 12-card roster and retains the partial-role rejection', () => {
    const library = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', {
      workspaceRoot: process.cwd(),
    })).library;
    library.rules.archives = library.rules.archives.filter(existing => existing.id !== rawArchive(TIMING_FIXTURE).id);
    library.rules.archives.push(rawArchive(TIMING_FIXTURE));
    const compiled = compileExecutableCardPack(library);
    expect(compiled.characters[ROOT]?.cardIds).toEqual([SC1, SC2, SC3]);
    expect(compiled.decks[ROOT]).toHaveLength(12);
    for (const cardId of [SC1, SC2, SC3]) expect(compiled.cards[cardId]?.initialZone).toBe('skill');
  });
});

it('allows Tesla to decline the combat grant by passing after signed restore', () => {
  const {state}=setup();
  add(state,SC3,'p1','tesla-pass');
  state.players[3]!.status='active'; state.players[3]!.locationId='miyama_town'; state.players[3]!.mana=4;
  state.players[1]!.mana=5; state.players[2]!.mana=5;
  rules.advanceAbilityPhase(state,'battle');
  expect(state.players.slice(1,4).map(player=>player.mana)).toEqual([5,5,4]);
  const session=sessionFor(state);
  expect(session.passPriority('p2').ok).toBe(false);
  const restored=rules.restoreMatchSession(session.serializeSession(),{restorePackKind:'trusted_authoring_fixture'});
  expect(restored.passPriority('p1').ok).toBe(true);
  expect(restored.state.players.slice(1,4).map(player=>player.mana)).toEqual([5,5,4]);
  expect(restored.state.abilityRuntime!.events.some(event=>event.abilityId==='sc-tesla-3.combat-grant')).toBe(false);
});

it('pays movement from the origin without mutating the query input', () => {
  const {state}=setup();
  add(state,SC1,'p1','origin-reward');
  state.players[0]!.mana=3;
  state.ruleOverrides={...state.ruleOverrides,ignoreEngagementForMovementPlayerIds:['p2']} as never;
  const before=structuredClone(state);
  const moves=state.map.locations.flatMap(location=>{
    const result=rules.movePlayer(state,{playerId:'p2',to:location.id,movementKind:'normal'});
    return result.moved && result.manaSpent>=2 ? [result] : [];
  });
  expect(moves.length).toBeGreaterThan(0);
  expect(state).toEqual(before);
  const moved=moves[0]!;
  expect(moved.nextState.players[0]!.mana).toBe(5);
  expect(moved.nextState.abilityRuntime!.manaSpentThisRound?.p2).toBe(moved.manaSpent);
});

it('distinguishes storage overflow from reaching the cap, suppression and round gain caps', () => {
  const {state}=setup();
  add(state,SC1,'p1','cap-reward');
  state.players[0]!.mana=11;
  rules.grantMana(state,'p1',1);
  expect(playerCombatTotalPowerAdjustment(state,'p1')).toBe(0);
  state.abilityRuntime!.manaGainBlocked.push('p1');
  rules.grantMana(state,'p1',2);
  expect(playerCombatTotalPowerAdjustment(state,'p1')).toBe(0);
  state.abilityRuntime!.manaGainBlocked=[];
  state.ruleOverrides={...state.ruleOverrides,roundTotalManaGainCapByPlayer:{p1:{regular:1,climax:1}}} as never;
  rules.grantMana(state,'p1',2);
  expect(playerCombatTotalPowerAdjustment(state,'p1')).toBe(0);
  delete state.ruleOverrides;
  state.players[0]!.mana=13;
  rules.grantMana(state,'p1',0);
  expect(state.players[0]!.mana).toBe(13);
  expect(playerCombatTotalPowerAdjustment(state,'p1')).toBe(0);
  rules.grantMana(state,'p1',2);
  expect(playerCombatTotalPowerAdjustment(state,'p1')).toBe(5);
});

it('does not require a combat declaration when the source is closed or all grants have no effect', () => {
  for (const closed of [true,false]) {
    const {state}=setup();
    add(state,SC3,'p1','tesla-no-effect',closed?'skill':'attack_area',true);
    state.players[1]!.mana=closed?5:12;
    rules.advanceAbilityPhase(state,'battle');
    const session=sessionFor(state);
    expect(session.passPriority('p1').ok).toBe(true);
    expect(session.state.players[1]!.mana).toBe(closed?5:12);
  }
});

it('offers a voluntary combat grant at capped mana if a real overflow reaction can apply', () => {
 const {state}=setup();
 add(state,SC3,'p1','grant-with-overflow');
 add(state,SC2,'p1','overflow-defeat');
 state.players[1]!.mana=12;
 rules.advanceAbilityPhase(state,'battle');
 expect(hasEffectDefeat(state,'p2')).toBe(false);
 const cmd=rules.getLegalActions(state,'p1').find(action=>action.type==='activate_ability' && action.abilityId==='sc-tesla-3.combat-grant')!;
 expect(cmd).toBeDefined();
 const session=sessionFor(state);
 expect(session.dispatchPlayerAction('p1',cmd).ok).toBe(true);
 expect(hasEffectDefeat(state,'p2')).toBe(true);
 const projected=session.projectToClientState('spectator:tesla-journal');
 expect(projected.recentVisualEvents?.find(e=>e.kind==='chain_node_updated' && e.cardInstanceId==='grant-with-overflow')).toMatchObject({
   effectOutcome:'no_change',resolutionStatus:'resolved',
 });
 expect(projected.logs.flatMap(r=>Array.isArray(r.payload?.tableJournal) ? r.payload.tableJournal : [])
   .find(r=>r.source==='grant-with-overflow')).not.toHaveProperty('deltas');
 expect(session.state.players[1]!.mana).toBe(12);
 const defeatReceipts=projected.logs.flatMap(r=>Array.isArray(r.payload?.tableJournal) ? r.payload.tableJournal : [])
   .filter(r=>r.source==='overflow-defeat' && r.defeatedPlayers?.includes('p2'));
 expect(defeatReceipts).toEqual([expect.objectContaining({
   source:'overflow-defeat',actor:'p1',defeatedPlayers:['p2'],locations:['miyama_town'],
 })]);
 expect(projected.recentVisualEvents?.filter(e=>e.kind==='effect_defeat_timing')).toEqual([expect.objectContaining({
   actorPlayerId:'p1',targetPlayerIds:defeatReceipts[0].defeatedPlayers,locationId:defeatReceipts[0].locations[0],
   defeatTiming:'post_battle_settlement',
 })]);
});

it('retains the debit and storage cap but suppresses Tesla reactions when effects are prevented', () => {
 const {state}=setup();
 add(state,SC1,'p1','prevented-spend-power');
 add(state,SC2,'p1','prevented-defeat');
 state.abilityRuntime!.preventEffects=true;
 rules.spendMana(state,'p2',2);
 expect(state.players[1]!.mana).toBe(8);
 expect(state.abilityRuntime!.manaSpentThisRound?.p2).toBe(2);
 expect(state.players[0]!.mana).toBe(10);
 rules.grantMana(state,'p1',5);
 rules.grantMana(state,'p2',5);
 expect(state.players.slice(0,2).map(player=>player.mana)).toEqual([12,12]);
 expect(playerCombatTotalPowerAdjustment(state,'p1')).toBe(0);
 expect(hasEffectDefeat(state,'p2')).toBe(false);
});
