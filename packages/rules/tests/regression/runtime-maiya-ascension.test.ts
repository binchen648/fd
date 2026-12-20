import { afterEach, expect, it, vi } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';

const master = 'master.maiya';
const ascension = master + '.skill.ascension';
const shot = master + '.deck.support-shot';
const servant = 'servant.shakespeare';
const sourceId = servant + '.skill.sc-shakespeare-2';
const abilityId = 'sc-shakespeare-2.role-reversal';
const seats = ['p1','p2','p3','p4','p5','p6','p7'];

afterEach(() => { vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json'); vi.resetModules(); });

it.each([3, 11])('uses a legal Shakespeare unlock to exile only owned magecraft, grant actual mana from %s, and add a distinct Support Shot', async startingMana => {
  const { library } = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() }));
  const pack = compileExecutableCardPack(library);
  vi.resetModules();
  vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json', () => ({ default: { ...library, rules: pack } }));
  const { createMatchSession, restoreMatchSession } = await import('../../src/match-session');
  const chars = Object.values(pack.characters);
  const masters = [master, ...chars.filter(c => c.kind === 'master' && c.id !== master).slice(0,6).map(c => c.id)];
  const servants = [servant, ...chars.filter(c => c.kind === 'servant' && c.id !== servant && pack.decks[c.id]?.length === 12).slice(0,6).map(c => c.id)];
  const candidates = servants.map((_,i) => [...servants.slice(i), ...servants.slice(0,i)]);
  const room = candidates.map(startingServantIds => createMatchSession({ seed: 72, startingMasterIds: masters, startingServantIds, humanPlayerIds: seats }))
    .find(game => game.state.players.some(p => p.masterCardId === master && p.servantCardId === servant))!;
  expect(room).toBeDefined();
  for (let i = 0; i < 40; i++) {
    const r = room.state.abilityRuntime!, d = r.pendingDecision, w = r.responseWindows[0];
    if (!d && !w) break;
    const result = d ? room.dispatchPlayerAction(d.controllerId, { type:'choose_target', decisionId:d.id, selectedIds:d.candidates.slice(0,d.min) })
      : room.dispatchPlayerAction(w!.controllerId, { type:'decline_this_window', windowId:w!.id });
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  }
  const s = room.state, p = s.players.find(x => x.masterCardId === master)!, q = s.players.find(x => x.id !== p.id)!;
  const original = s.cards.find(c => c.ownerPlayerId === p.id && c.definitionId === shot)!;
  expect(original.zone).toBe('skill');
  const magecraft = s.cards.filter(c => c.ownerPlayerId === p.id && ['hand','deck','discard'].includes(c.zone) &&
    pack.cards[c.definitionId]?.cardFace.attributes?.includes('魔术'));
  expect(magecraft.length).toBeGreaterThanOrEqual(3);
  magecraft[0]!.zone = 'hand'; magecraft[1]!.zone = 'deck'; magecraft[2]!.zone = 'discard';
  const hidden = magecraft.filter(c => c.zone === 'hand' || c.zone === 'deck').filter(c => c.visibility.scope !== 'public').map(c => c.instanceId);
  expect(hidden.length).toBeGreaterThan(0);
  const preserved = s.cards.filter(c => ['hand','deck','discard'].includes(c.zone) && !magecraft.includes(c)).map(c => [c.instanceId,c.zone] as const);
  p.mana = startingMana; s.abilityRuntime!.manaCaps[p.id] = 12; p.locationId = 'miyama_town';
  s.round.activePhase = 'action'; s.round.prioritySeat = p.seat;
  s.modeState = { ...s.modeState, actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{[p.id]:{movement:'skipped',regularPlay:'pending'}}} };
  const src = s.cards.find(c => c.ownerPlayerId === p.id && c.definitionId === sourceId)!;
  const cmd = { type:'activate_ability' as const, cardInstanceId:src.instanceId, abilityId };
  const result = room.dispatchPlayerAction(p.id,cmd);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  const host = room.state.cards.find(c => c.definitionId === ascension)!;
  expect(host.zone).toBe('skill');
  const dessert='maiya.ascension.dessert-fanatic';
  const owner=room.getClientProjection(p.id).view;
  expect(owner.legalActions.some(a => (a.type==='activate_ability'||a.type==='resolve_response')&&a.abilityId===dessert)).toBe(false);
  expect(room.state.abilityRuntime!.responseWindows.some(w=>w.choices.some(c=>c.abilityId===dessert))).toBe(false);
  expect(room.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:host.instanceId,abilityId:dessert}).ok).toBe(false);
  const gained = room.state.cards.filter(c => c.definitionId === shot && c.ownerPlayerId === p.id);
  expect(gained).toHaveLength(2);
  expect(gained).toContainEqual(expect.objectContaining({instanceId:original.instanceId,zone:'skill'}));
  expect(gained).toContainEqual(expect.objectContaining({generatedBy:host.instanceId,zone:'skill'}));
  for (const c of magecraft) expect(room.state.cards.find(z=>z.instanceId===c.instanceId)?.zone).toBe('removed_from_game');
  for (const [id,zone] of preserved) expect(room.state.cards.find(z=>z.instanceId===id)?.zone).toBe(zone);
  const after = Math.min(12,startingMana+2*magecraft.length);
  expect(room.state.players.find(x=>x.id===p.id)?.mana).toBe(after);
  const receipt = room.state.abilityRuntime!.events.filter(e=>e.type==='mana_adjusted' && e.sourceCardId===host.instanceId);
  expect(receipt).toMatchObject([{playerId:p.id,delta:after-startingMana,requestedDelta:after-startingMana}]);
  for (const instanceId of hidden) {
    expect(JSON.stringify(room.getPlayerView(q.id))).not.toContain(instanceId);
    expect(JSON.stringify(room.getClientProjection('spectator'))).not.toContain(instanceId);
  }
  const restored = restoreMatchSession(room.serializeSession());
  expect(restored.state.cards.filter(c=>c.ownerPlayerId===p.id&&c.definitionId===shot)).toHaveLength(2);
  for (const instanceId of hidden) {
    expect(restored.state.cards.find(c=>c.instanceId===instanceId)?.visibility).toMatchObject({scope:'owner_only',ownerPlayerId:p.id});
    expect(JSON.stringify(restored.getPlayerView(q.id))).not.toContain(instanceId);
    expect(JSON.stringify(restored.getClientProjection('spectator'))).not.toContain(instanceId);
  }
  expect(restored.dispatchPlayerAction(p.id,cmd).ok).toBe(false);
  expect(restored.state.cards.filter(c=>c.ownerPlayerId===p.id&&c.definitionId===shot)).toHaveLength(2);
});
