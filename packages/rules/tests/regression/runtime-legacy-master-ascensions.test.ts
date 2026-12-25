import { afterEach, expect, it, vi } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { advanceAbilityPhase } from '../../src/ability/interpreter';

import shakespeareFixture from './legacy-master-ascension-shakespeare.fixture.json';

const bard = 'servant.shakespeare';
const bardSkill = bard + '.skill.sc-shakespeare-2';
const kiritsugu = 'master.kiritsugu';
const gatou = 'master.gatou';
const bullet = kiritsugu + '.deck.origin-bullet';
const humans = ['p1','p2','p3','p4','p5','p6','p7'];

afterEach(() => {
  vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');
  vi.resetModules();
});

async function start(masterId: string) {
  const library = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', {
    workspaceRoot: process.cwd(),
  })).library;
  // Use the exact accepted local Shakespeare archive only when the tested main roster does not yet list him.
  if (!library.rules.archives.some(archive => archive.id === bard)) {
    library.rules.archives.push(structuredClone(shakespeareFixture) as typeof library.rules.archives[number]);
  }
  const rules = compileExecutableCardPack(library);

  expect(rules.cards[masterId+'.skill.ascension']).toMatchObject({ initialPlacement: 'outside_game', mode: 'automatic' });
  vi.resetModules();
  vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json', () => ({ default: { ...library, rules } }));
  const { createMatchSession, restoreMatchSession } = await import('../../src/match-session');
  const roster = Object.values(rules.characters);
  const masters = [masterId, ...roster.filter(x => x.id !== masterId && x.kind === 'master').slice(0, 6).map(x => x.id)];
  const servants = [bard, ...roster.filter(x => x.id !== bard && x.kind === 'servant' && rules.decks[x.id]?.length === 12).slice(0, 6).map(x => x.id)];
  let room: ReturnType<typeof createMatchSession> | undefined;
  for (let offset = 0; offset < 7; offset++) {
    const candidate = createMatchSession({ seed: 72, startingMasterIds: masters, startingServantIds: [...servants.slice(offset), ...servants.slice(0,offset)], humanPlayerIds: humans });
    if (candidate.state.players.some(x => x.masterCardId === masterId && x.servantCardId === bard)) { room = candidate; break; }
  }
  if (!room) throw Error('Could not seat Shakespeare with the designated master');
  for (let i = 0; i < 30; i++) {
    const { pendingDecision: d, responseWindows: [w] } = room.state.abilityRuntime!;
    if (!d && !w) break;
    const result = d ? room.dispatchPlayerAction(d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0,d.min) }) :
      room.dispatchPlayerAction(w!.controllerId, { type: 'decline_this_window', windowId: w!.id });
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  }
  const state = room.state, owner = state.players.find(x => x.masterCardId === masterId)!;
  const opponent = state.players.find(x => x.id !== owner.id)!;
  const source = state.cards.find(x => x.definitionId === bardSkill && x.ownerPlayerId === owner.id)!;
  const ascensionDefinition = masterId + '.skill.ascension';
  expect(state.cards.some(x => x.definitionId === ascensionDefinition)).toBe(false);
  state.round.activePhase = 'action';
  state.round.prioritySeat = owner.seat;
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  state.modeState = { ...state.modeState, closedLocations: [], cardPlayForbids: [], actionTurns: { version: 1, round: state.round.roundNumber, byPlayer: { [owner.id]: { movement: 'skipped', regularPlay: 'pending' } } } };
  const unlock = { type: 'activate_ability' as const, cardInstanceId: source.instanceId, abilityId: 'sc-shakespeare-2.role-reversal' };
  expect(room.dispatchPlayerAction(opponent.id, unlock).ok).toBe(false);
  return { room, restoreMatchSession, owner, opponent, unlock, ascensionDefinition };
}

it('does not admit an increased stock count or stock on a non-Kiritsugu source', () => {
  const library = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:process.cwd()})).library;
  for (const mutation of ['count','source'] as const) {
    const fixture=structuredClone(library);
    const archive=fixture.rules.archives.find(a=>a.id===kiritsugu)!;
    const source=archive.cards.find(c=>c.id===kiritsugu+'.skill.ascension')!;
    if (mutation==='count') source.abilities[0]!.effects[1]!.count=3;
    else source.id=kiritsugu+'.skill.ascension-other';
    expect(()=>compileExecutableCardPack(fixture)).toThrow(mutation==='count' ? 'Unsupported setup create-to-skill semantic shape' : 'references missing skill card');
  }
});

it.each([0,1,2,3])('Kiritsugu removes at most exactly two chosen discard cards and receives two new private bullets (discard=%i)', async n => {
  const { room, restoreMatchSession, owner, opponent, unlock, ascensionDefinition } = await start(kiritsugu);
  for (const card of room.state.cards) if (card.zone === 'discard') card.zone = 'deck';
  const oldBullet = room.state.cards.find(x => x.ownerPlayerId === owner.id && x.definitionId === bullet)!;
  expect(oldBullet).toBeDefined();
  oldBullet.zone = 'deck';
  const candidates = room.state.cards.filter(x => x.ownerPlayerId === owner.id && x.zone === 'deck' && x.definitionId !== bullet).slice(0,n);
  const foreign = room.state.cards.find(x => x.ownerPlayerId === opponent.id && x.zone === 'deck')!;
  foreign.zone = 'discard';
  for (const c of candidates) c.zone = 'discard';
  const r = room.dispatchPlayerAction(owner.id, unlock);
  expect(r.ok, JSON.stringify(r.rejection)).toBe(true);
  const restore = () => restoreMatchSession(room.serializeSession());
  const session = restore();
  let selected = candidates.map(x => x.instanceId);
  const decision = session.state.abilityRuntime!.pendingDecision;
  if (n < 2) expect(decision).toBeUndefined();
  else {
    expect(decision).toMatchObject({ controllerId: owner.id, min: 2, max: 2 });
    expect(decision!.candidates.slice().sort()).toEqual(selected.slice().sort());
    selected = selected.slice(-2);
    const choose = (actor: string, selectedIds: string[]) => session.dispatchPlayerAction(actor, { type: 'choose_target', decisionId: decision!.id, selectedIds });
    expect(choose(opponent.id, selected).ok).toBe(false);
    expect(choose(owner.id, selected.slice(0,1)).ok).toBe(false);
    expect(choose(owner.id, [selected[0]!, foreign.instanceId]).ok).toBe(false);
    const result = choose(owner.id, selected);
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  }
  for (const c of candidates) expect(session.state.cards.find(x=>x.instanceId===c.instanceId)?.zone).toBe(selected.includes(c.instanceId) ? 'removed_from_game' : 'discard');
  expect(session.state.cards.find(x=>x.instanceId===foreign.instanceId)?.zone).toBe('discard');
  expect(session.state.cards.find(x=>x.instanceId===oldBullet.instanceId)?.zone).toBe('deck');
  const asc = session.state.cards.find(x => x.definitionId === ascensionDefinition)!;
  const added = session.state.cards.filter(x => x.definitionId === bullet && x.generatedBy === asc.instanceId);
  expect(added).toHaveLength(2);
  for (const c of added) expect(c).toMatchObject({ zone: 'hand', ownerPlayerId: owner.id, visibility: { scope: 'owner_only', ownerPlayerId: owner.id } });
  expect(session.dispatchPlayerAction(owner.id, unlock).ok).toBe(false);
  expect(restoreMatchSession(session.serializeSession()).state.cards.filter(x => x.definitionId === bullet && x.generatedBy === asc.instanceId)).toHaveLength(2);
});

it.each(['wins','loses','never played'] as const)('Gatou recovers exactly one seal only when the attack is active and he %s', async outcome => {
  const { room, restoreMatchSession, owner, opponent, unlock, ascensionDefinition } = await start(gatou);
  const state = room.state;
  for (const p of state.players) p.locationId = 'magic_workshop';
  owner.locationId = 'miyama_town';
  opponent.locationId = 'miyama_town';
  owner.mana = 12;
  owner.commandSpells = 1;
  const result = room.dispatchPlayerAction(owner.id, unlock);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  const asc = state.cards.find(c => c.definitionId === ascensionDefinition)!;
  expect(asc).toMatchObject({zone:'skill',ownerPlayerId:owner.id});
  const ownProjection = room.projectToClientState(owner.id);
  expect(ownProjection.recentVisualEvents?.some(e=>e.kind==='master_ascension_used')).toBe(false);
  const ownFace = ownProjection.view.cards.find(c=>c.instanceId===asc.instanceId);
  expect(ownFace?.masterAscension).toEqual(expect.objectContaining({name:expect.any(String),printedText:expect.stringContaining('令咒')}));
  expect(ownFace?.publiclyVisible).toBe(true);
  for (const viewer of [opponent.id,'spectator:projection-test']) {
    const projected = room.projectToClientState(viewer).view.cards.find(c=>c.instanceId===asc.instanceId);
    expect(projected?.definitionId).toBe(ascensionDefinition);
    expect(projected?.publiclyVisible).toBe(true);
  }
  expect(room.projectToClientState(owner.id).view.legalActions).toEqual(expect.arrayContaining([
    expect.objectContaining({type:'stage_attack_card',cardInstanceId:asc.instanceId}),
  ]));
  if (outcome !== 'never played') {
    // A basic already occupies the other attack slot, so the normal batch is explicitly complete.
    const basic = state.cards.find(c => c.ownerPlayerId === owner.id && c.zone === 'hand' && state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    const stageBasic = room.dispatchPlayerAction(owner.id,{type:'stage_attack_card',cardInstanceId:basic.instanceId,faceDown:true});
    expect(stageBasic.ok,JSON.stringify(stageBasic.rejection)).toBe(true);
    const stageAsc = room.dispatchPlayerAction(owner.id,{type:'stage_attack_card',cardInstanceId:asc.instanceId});
    expect(stageAsc.ok,JSON.stringify(stageAsc.rejection)).toBe(true);
    const commit = room.dispatchPlayerAction(owner.id,{type:'confirm_staged_attack'});
    expect(commit.ok,JSON.stringify(commit.rejection)).toBe(true);
    expect(commit.events.some(e=>e.type==='master_ascension_used')).toBe(false);
    expect(state.players.find(x=>x.id===owner.id)?.mana).toBe(8);
    expect(room.projectToClientState(owner.id).recentVisualEvents?.filter(e=>e.kind==='master_ascension_used'))
      .toEqual([expect.objectContaining({ cardInstanceId:asc.instanceId,actorPlayerId:owner.id })]);
    const peerProjection = room.projectToClientState(opponent.id);
    expect(peerProjection.recentVisualEvents?.some(e=>e.kind==='master_ascension_used')).toBe(false);
    expect(room.projectToClientState('spectator:projection-test').recentVisualEvents?.some(e=>e.kind==='master_ascension_used')).toBe(false);
    const publicAsc = peerProjection.view.cards.find(c=>c.instanceId===asc.instanceId);
    expect(publicAsc).toMatchObject({zone:'attack_area',publiclyVisible:true,masterAscension:ownFace?.masterAscension});
  }
  if (outcome === 'loses') {
    const rival = state.cards.find(c=>c.ownerPlayerId===opponent.id && c.zone==='hand')!;
    rival.zone='attack_area'; rival.visibility={scope:'public'};
    state.abilityRuntime!.cardState[rival.instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};
    state.abilityRuntime!.ongoingEffects.push({
      id:'fixture-rival-power', controllerId:opponent.id, sourceCardId:rival.instanceId, abilityId:'fixture-rival-power',
      starts:'immediate',duration:'this_round',startRound:state.round.roundNumber, expiresAtRound:state.round.roundNumber+1,
      cleanup:'expire_after_duration',sourceMustRemainActive:false,publicZones:[],
      ruleModifiers:[{sourceCardId:rival.instanceId,controllerId:opponent.id,
        definition:{rule:'battle.totalPower',operation:'add',value:100,scope:{subject:'explicit_ids',playerIds:[opponent.id]}}}],
    });
  }
  const session = restoreMatchSession(room.serializeSession());
  advanceAbilityPhase(session.state,'battle');
  for (let i=0;i<24 && ['combat','battle'].includes(session.state.round.activePhase);i++) {
    const r = session.state.abilityRuntime!, d = r.pendingDecision, w = r.responseWindows[0];
    const active = session.state.players.find(p=>p.seat===session.state.round.prioritySeat)!;
    const pass = d ? session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}) :
      w ? session.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}) : session.passPriority(active.id);
    expect(pass.events.some(e=>e.type==='master_ascension_used')).toBe(false);
    if (!pass.ok && pass.rejection?.code==='battle_settling') break;
    expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
  }
  session.runUntilHumanInputOrRoundEnd();
  const battle=session.battleHistory.find(b=>b.battlefieldId==='miyama_town');
  expect(battle).toBeDefined();
  if (outcome==='wins') expect(battle?.winnerPlayerIds).toContain(owner.id);
  if (outcome==='loses') expect(battle?.winnerPlayerIds).toEqual([opponent.id]);
  expect(session.state.players.find(p=>p.id===owner.id)?.commandSpells).toBe(outcome==='wins'?2:1);
});
