import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import * as rules from '../../src/index';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { stageBattleTerminalEvent, flushBattleTerminalEvent } from '../../src/ability/battle-terminal';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { grantedBasicDoubleRemoveAbility } from '../../src/ability/revealed-card-mechanics';

function compileSigurd() {
  const archive = JSON.parse(readFileSync('packages/rules/tests/fixtures/b18-sigurd.json', 'utf8'));
  const {library} = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', {
    workspaceRoot: process.cwd(),
  }));
  library.rules.archives = library.rules.archives.filter(existing => existing.id !== archive.id);
  library.rules.archives.push(archive);
  return {archive, pack: compileExecutableCardPack(library)};
}

it('strictly compiles all three frozen B18 Sigurd skills and their deck', () => {
  const {archive, pack} = compileSigurd();
  expect(pack.characters['servant.sigurd']?.cardIds).toEqual(archive.cards.map((card: {id: string}) => card.id));
  expect(pack.decks['servant.sigurd']).toHaveLength(12);
  const {library: production} = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', {
    workspaceRoot: process.cwd(),
  }));
  const productionPack = compileExecutableCardPack(production);
  for (const [id, abilityId] of [
    ['servant.sigurd.skill.sc-sigurd-1', 'sc-sigurd-1.curse'],
    ['servant.sigurd.skill.sc-sigurd-2', 'sc-sigurd-2.curse'],
  ]) {
    const eligibility = productionPack.cards[id]!.abilities.find(a => a.id === abilityId)?.sourceEligibility;
    expect(eligibility).toEqual({kind: 'native_skill_or_active'});
    expect(pack.cards[id]!.abilities.find(a => a.id === abilityId)?.sourceEligibility).toEqual(eligibility);
  }
});

const GRAM = 'servant.sigurd.skill.sc-sigurd-1';
const BLADE = 'servant.sigurd.skill.sc-sigurd-2';
const RIDILL = 'servant.sigurd.skill.sc-sigurd-3';
const BASIC = 'card.cardq4';
function setup(...cards: [string, string, string, 'hand' | 'skill'][]) {
  const {pack} = compileSigurd();
  const state = createSeededGameState({activeSeats: [1, 2, 3]});
  state.cards = cards.map(([instanceId, definitionId, owner, zone]) => ({
    instanceId, definitionId, ownerPlayerId: owner, controllerPlayerId: owner, zone,
    visibility: {scope: 'owner_only', ownerPlayerId: owner},
  }));
  state.round.activePhase = 'action';
  for (const [i, player] of state.players.entries()) {
    player.mana = 12;
    player.vp = 5;
    player.locationId = i < 2 ? 'miyama_town' : 'shinto';
  }
  rules.initializeAbilityRuntime(state, pack);
  return state;
}
type State = ReturnType<typeof setup>;
it('does not inspect reveal state for physical sources without the granting rule', () => {
  const state = setup(['basic', BASIC, 'p1', 'hand'], ['unrelated', GRAM, 'p1', 'skill']);
  let unrelatedReads = 0;
  Object.defineProperty(state.abilityRuntime!.cardState, 'unrelated', {
    enumerable: true,
    get() { unrelatedReads++; return undefined; },
  });
  expect(grantedBasicDoubleRemoveAbility(state, 'basic')).toBeUndefined();
  expect(unrelatedReads).toBe(0);
});
function play(state: State, id: string, actor = 'p1') {
  state.round.prioritySeat = state.players.find(player => player.id === actor)!.seat;
  const result = rules.dispatchAbilityCommand(state, actor, {type: 'play_card', cardInstanceId: id});
  expect(result, JSON.stringify(result.rejection)).toMatchObject({ok: true});
}

it('retains a physical reveal after closure, charges the next round once and adds owned attributes', () => {
  const gramId = 'p1-' + GRAM, ridillId = 'p1-' + RIDILL, otherId = 'p2-' + RIDILL;
  const state = setup([gramId, GRAM, 'p1', 'skill'], [ridillId, RIDILL, 'p1', 'skill'], [otherId, RIDILL, 'p2', 'skill']);
  state.players[0]!.servantCardId = 'servant.sigurd';
  state.players[1]!.servantCardId = 'servant.sigurd';
  const base = getEffectiveCardAttributes(state, ridillId);
  play(state, gramId);
  const gram = state.cards.find(card => card.instanceId === gramId)!;
  gram.zone = 'skill';
  state.abilityRuntime!.cardState[gramId]!.active = false;
  expect(getEffectiveCardAttributes(state, ridillId).length).toBeGreaterThan(base.length);
  expect(getEffectiveCardAttributes(state, otherId)).toEqual(base);
  rules.advanceAbilityPhase(state, 'round_start', 2);
  rules.advanceAbilityPhase(state, 'preparation', 2);
  expect(state.players[0]!.vp).toBe(4);
  expect(state.players[1]!.vp).toBe(5);
});

it('doubles a paid basic attack at the base layer and removes it only at staged terminal', () => {
  const state = setup(['blade', BLADE, 'p1', 'skill'], ['basic', BASIC, 'p1', 'hand']);
  play(state, 'blade');
  state.players[0]!.mana = 8;
  rules.advanceAbilityPhase(state, 'action', 2);
  play(state, 'basic');
  const action = rules.getLegalActions(state, 'p1').find(candidate => candidate.type === 'activate_ability' && candidate.cardInstanceId === 'basic');
  expect(action).toBeDefined();
  expect(rules.dispatchAbilityCommand(state, 'p1', action!).ok).toBe(true);
  expect(rules.dispatchAbilityCommand(state, 'p1', action!).ok).toBe(false);
  expect(state.players[0]!.mana).toBe(5);
  expect(rules.calculateCardPower(state, 'basic', 3).value).toBe(13);
  // Move the same physical card to hand, then use the real play command.
  const physical = state.cards.find(card => card.instanceId === 'basic')!;
  physical.zone = 'hand';
  state.abilityRuntime!.cardState.basic!.active = false;
  state.abilityRuntime!.playCounters.attacksDeclaredByPlayer.p1 = 0;
  play(state, 'basic');
  expect(rules.calculateCardPower(state, 'basic', 3).value).toBe(13);

  stageBattleTerminalEvent(state, {battlePhaseResolutionId: 'battle-phase:2', battleIds: [], resultIds: [],
    scoringReceiptIds: [], battleParticipantIds: [], battleOutcomes: []});
  expect(flushBattleTerminalEvent(state)).toBeDefined();
  expect(state.cards.find(card => card.instanceId === 'basic')?.zone).toBe('removed_from_game');
  expect(flushBattleTerminalEvent(state)).toBeUndefined();
});

it('refunds the paid cost from a staged terminal opponent attack exactly once after restore', () => {
  let state = setup(['gram', GRAM, 'p1', 'skill'], ['other', BASIC, 'p2', 'hand'], ['remote', BASIC, 'p3', 'hand']);
  play(state, 'gram');
  play(state, 'other', 'p2');
  play(state, 'remote', 'p3');
  state.round.activePhase = 'battle';
  const session = rules.createMatchSession({humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2', 'p3'], restorePackKind: 'trusted_authoring_fixture'});
  session.state = state; session.logs = []; session.replay = []; session.replaySnapshots = []; session.battleHistory = [];
  (session as unknown as {resolveBattlePhase(): void}).resolveBattlePhase();
  expect(session.battleHistory.find(battle => battle.battlefieldId === 'miyama_town')).toBeDefined();
  expect(session.logs.some(log => log.type === 'battle_terminal_event_dispatched')).toBe(true);
  const forged = structuredClone(session.serializeSession());
  forged.state.abilityRuntime!.pendingDecision!.context.event!.battleOutcomes![0]!.participantPlayerIds!.push('p3');
  expect(() => rules.restoreMatchSession(forged, {restorePackKind: 'trusted_authoring_fixture'})).toThrow();
  state = rules.restoreMatchSession(session.serializeSession(), {restorePackKind: 'trusted_authoring_fixture'}).state;
  const decision = state.abilityRuntime!.pendingDecision!;
  expect(decision?.candidates).toEqual(['other']);
  const command = {type: 'choose_target' as const, decisionId: decision.id, selectedIds: ['other']};
  expect(rules.dispatchAbilityCommand(state, 'p1', {...command, selectedIds: ['remote']}).ok).toBe(false);
  const refund = rules.dispatchAbilityCommand(state, 'p1', command);
  expect(refund, JSON.stringify(refund.rejection)).toMatchObject({ok: true});
  expect(rules.dispatchAbilityCommand(state, 'p1', command).ok).toBe(false);
  expect(state.players[0]!.mana).toBe(2);
});

it('serializes simultaneous paid-cost refunds without replacing the first choice', () => {
  const state = setup(['gram1', GRAM, 'p1', 'skill'], ['gram2', GRAM, 'p2', 'skill'],
    ['basic1', BASIC, 'p1', 'hand'], ['basic2', BASIC, 'p2', 'hand']);
  play(state, 'gram1');
  play(state, 'gram2', 'p2');
  rules.advanceAbilityPhase(state, 'action', 2);
  state.players[0]!.mana = 8;
  state.players[1]!.mana = 8;
  play(state, 'basic1');
  play(state, 'basic2', 'p2');
  const session = rules.createMatchSession({humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2', 'p3'], restorePackKind: 'trusted_authoring_fixture'});
  session.state = state; session.logs = []; session.replay = []; session.replaySnapshots = []; session.battleHistory = [];
  state.round.activePhase = 'battle';
  (session as unknown as {resolveBattlePhase(): void}).resolveBattlePhase();
  const restored = rules.restoreMatchSession(session.serializeSession(), {restorePackKind: 'trusted_authoring_fixture'}).state;
  const seen = new Set<string>();
  for (let index = 0; index < 2; index++) {
    const pending = restored.abilityRuntime!.pendingDecision!;
    expect(pending).toBeDefined();
    seen.add(pending.controllerId);
    expect(rules.dispatchAbilityCommand(restored, pending.controllerId, {
      type: 'choose_target', decisionId: pending.id, selectedIds: [pending.controllerId === 'p1' ? 'basic2' : 'basic1'],
    }).ok).toBe(true);
  }
  expect(seen).toEqual(new Set(['p1', 'p2']));
  expect(restored.players.slice(0, 2).map(player => player.mana)).toEqual([8, 8]);
});

it.each([6,11,12])('publishes only actual Sigurd refund mana when signed terminal resumes from %i', initialMana=>{
  const state=setup(['gram',GRAM,'p1','skill'],['refund-attack',BASIC,'p2','hand'],['remote-attack',BASIC,'p3','hand']);
  play(state,'gram');
  play(state,'refund-attack','p2');
  play(state,'remote-attack','p3');
  state.round.activePhase='battle';
  const auth={restorePackKind:'trusted_authoring_fixture' as const,
    persistenceSecret:'stage2c-sigurd-refund',persistenceScope:'stage2c-sigurd-refund'};
  const session=rules.createMatchSession({...auth,humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3']});
  session.state=state; session.logs=[]; session.replay=[]; session.replaySnapshots=[]; session.battleHistory=[];
  (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  const paid=state.abilityRuntime!.cardState['refund-attack']!.paidManaOnPlay!;
  expect(paid).toBeGreaterThan(0);
  state.players[0]!.mana=initialMana;
  const restored=rules.restoreMatchSession(session.serializeSession(),auth);
  const decision=restored.state.abilityRuntime!.pendingDecision!;
  expect(decision.candidates).toEqual(['refund-attack']);
  const command={type:'choose_target' as const,decisionId:decision.id,selectedIds:['refund-attack']};
  const forbidden=restored.dispatchPlayerAction('p1',{...command,selectedIds:['remote-attack']});
  expect(forbidden.ok).toBe(false);
  const result=restored.dispatchPlayerAction('p1',command);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  const after=Math.min(12,initialMana+paid);
  const delta=after-initialMana;
  expect(restored.state.players[0]!.mana).toBe(after);
  const read=()=>restored.state.abilityRuntime!.events.filter(event=>event.type==='mana_adjusted'&&
    event.sourceCardId==='gram'&&event.abilityId==='sc-sigurd-1.after-battle-refund');
  const deltaEvents=delta?[expect.objectContaining({playerId:'p1',controllerId:'p1',resource:'mana',
    before:initialMana,after,delta,requestedDelta:paid})]:[];
  expect(read()).toEqual(deltaEvents);
  expect(JSON.stringify(read())).not.toContain('refund-attack');
  for (const viewerId of ['p2','spectator:sigurd-stage2c']) {
    const choice=restored.projectToClientState(viewerId).logs.findLast(row=>
      row.type==='dispatch_ok'&&(row.payload?.command as {type?:string}|undefined)?.type==='choose_target');
    expect(choice?.payload?.command).toEqual({type:'choose_target',privateSelection:'redacted'});
  }
  expect(restored.dispatchPlayerAction('p1',command).ok).toBe(false);
  expect(read()).toEqual(deltaEvents);
});
