import { createHistoricalFixtureSession } from "../acceptance/seven-roster-test-helpers";
import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeAbilityRuntime, initializeActionTurns } from '../../src/ability/interpreter';
import { powerEchoState } from '../../src/ability/power-echoes';

const hero = 'servant.baobhan';
const collect = 'sc-baobhan-1.blessed-successor';
const hunt = 'sc-baobhan-2.fairy-vampirism';
const cfg = { persistenceSecret: 'b4-echo-test-only', persistenceScope: 'b4:echo-executable' };
const seats = Array.from({ length: 7 }, (_, i) => 'p' + (i + 1));

function setup(origin: 'shinto' | 'miyama_town') {
  const m = createHistoricalFixtureSession({
    ...cfg,
    seed: 20261207,
    humanPlayerIds: seats,
    // Preserve the historic servant seats and isolate the exact printed deck from Kiritsugu's legitimate replacement.
    preserveRosterOrder: true,
    startingMasterIds: ['master.goredolf','master.waver','master.caules','master.araya','master.olga-marie','master.amakusa','master.iliya'],
    startingServantIds: ['servant.gil',hero,'servant.enkidu','servant.diarmuid','servant.angra','servant.anastasia','servant.jaguarman'],
  });
  const s = m.state;
  const p = s.players.find(pl => pl.servantCardId === hero)!;
  const others = s.players.filter(q => q.id !== p.id);
  const [body, small, remote, competitor] = others;
  const target = origin === 'shinto' ? 'miyama_town' : 'shinto';
  const main = s.cards
    .filter(c => c.ownerPlayerId === p.id && c.zone === 'skill' && c.definitionId.startsWith(hero + '.'))
    .sort((a, b) => a.definitionId.localeCompare(b.definitionId))
    .map(c => c.instanceId);
  expect(main).toHaveLength(3);
  expect(s.cards.filter(c => c.ownerPlayerId === p.id && ['deck', 'hand'].includes(c.zone)).map(c => c.definitionId).sort()).toEqual(
    ['card.cardb2', 'card.cardb2', 'card.cardq1', 'card.cardq2', 'card.cardq3', 'card.cardq3', 'card.carda1', 'card.carda4', 'card.carda4', 'basic.surveil', 'basic.preparation', 'basic.preparation'].sort(),
  );
  const act = (x: Parameters<typeof m.dispatchPlayerAction>[1], session = m, ok = true, who = p.id) => {
    const res = session.dispatchPlayerAction(who, x);
    expect(res.ok, JSON.stringify({ x, who, rejection: res.rejection })).toBe(ok);
    return res;
  };
  const choose = (ids: string[], session = m, ok = true, who = p.id) =>
    act({ type: 'choose_target', decisionId: session.state.abilityRuntime!.pendingDecision!.id, selectedIds: ids }, session, ok, who);
  const save = (session = m) => restoreMatchSession(session.serializeSession(), cfg);
  const add = (session: typeof m, instanceId: string, definitionId: string, id: string, zone: 'attack_area' | 'hand', power?: number) => {
    const r = session.state.abilityRuntime!;
    session.state.cards.push({
      instanceId,
      definitionId,
      ownerPlayerId: id,
      controllerPlayerId: id,
      zone,
      visibility: zone === 'attack_area' ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: id },
    });
    if (zone === 'attack_area') {
      r.cardState[instanceId] = {
        active: true,
        faceDown: false,
        playedRound: session.state.round.roundNumber,
        ...(power !== undefined ? { permanentPowerBonus: power - 5 } : {}),
      };
    }
  };
  const setCombat = (session = m) => {
    advanceAbilityPhase(session.state, 'battle');
    session.state.round.prioritySeat = p.seat;
  };
  const settle = (session = m) => {
    const round = session.state.round.roundNumber;
    for (let i = 0; i < 16 && session.state.round.activePhase === 'battle' && session.state.round.roundNumber === round; i++) {
      const who = session.projectToClientState().priorityPlayerId;
      const res = session.passPriority(who);
      expect(res.ok, JSON.stringify({ who, rejection: res.rejection })).toBe(true);
    }
    expect(session.state.round.activePhase === 'battle' && session.state.round.roundNumber === round).toBe(false);
  };
  const turn = (round: number, session = m) => {
    const t = session.state;
    t.round.activePhase = 'action';
    t.round.prioritySeat = p.seat;
    t.round.startingSeat = p.seat;
    t.modeState = { ...t.modeState, actionTurns: { version: 1, round, byPlayer: { [p.id]: { movement: 'moved', regularPlay: 'pending' } } } };
  };
  const play = (index: number, id: string, session = m) => {
    add(session, id, 'card.cardb4', p.id, 'hand');
    act({ type: 'stage_attack_card', cardInstanceId: main[index]! }, session);
    act({ type: 'stage_attack_card', cardInstanceId: id }, session);
    act({ type: 'confirm_staged_attack' }, session);
  };
  s.modeState = {};
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  s.round = { roundNumber: 3, activePhase: 'action', prioritySeat: p.seat, startingSeat: p.seat };
  for (const q of s.players) {
    q.locationId = [p.id, body!.id, small!.id].includes(q.id) ? origin : target;
    q.mana = 20;
  }
  const pack = s.abilityRuntime!.pack;
  delete s.abilityRuntime;
  initializeAbilityRuntime(s, pack);
  initializeActionTurns(s);
  turn(3);
  return { m, s, p, body: body!, small: small!, remote: remote!, competitor: competitor!, target, origin, main, act, choose, save, add, setCombat, settle, turn, play };
}

it.each([['shinto', 'hits'], ['miyama_town', 'hits'], ['shinto', 'ties'], ['shinto', 'immune']] as const)(
  'Baobhan Sith S1+S2 binds native power echoes and settles hunt (%s, %s)',
  (origin, caseName) => {
    const { m, p, body, small, remote, competitor, target, main, act, choose, save, add, setCombat, settle, turn, play } = setup(origin);
    play(0, 'collection-companion');
    add(m, 'first-body', 'card.cardb4', body.id, 'attack_area', caseName === 'ties' ? 17 : 10);
    add(m, 'first-small', 'card.cardb4', small.id, 'attack_area', 5);
    setCombat();
    act({ type: 'activate_ability', cardInstanceId: main[0]!, abilityId: collect });
    expect(m.getPlayerView(p.id).pendingDecision?.candidates.sort()).toEqual([body.id, small.id].sort());
    expect(m.getPlayerView(remote.id).pendingDecision).toBeUndefined();
    const pending = caseName === 'hits' ? save() : m;
    choose([remote.id], pending, false);
    choose([body.id, small.id], pending);
    settle(pending);
    const a = pending.state;
    const echoes = powerEchoState(a)?.echoes ?? [];
    const firstBody = echoes.find(e => e.bodyId === body.id)!;
    expect(echoes.map(e => e.bodyId).sort()).toEqual([body.id, small.id].sort());
    const vs = Object.values(a.abilityRuntime!.trustedBattleResultSnapshots ?? {}).find(x => x.battlefieldId === origin)!;
    expect(firstBody.power).toBe(vs.battleParticipantPowers?.[body.id]);
    const clean = caseName === 'hits' ? save(pending) : pending;
    advanceAbilityPhase(clean.state, 'round_start', 4);
    clean.state.battleResults = [];
    for (const pl of clean.state.players) {
      pl.locationId = pl.id === p.id ? origin : target;
      pl.mana = 20;
    }
    for (const c of clean.state.cards.filter(c => c.zone === 'attack_area')) {
      c.zone = c.definitionId.startsWith(hero + '.') ? 'skill' : 'discard';
      delete clean.state.abilityRuntime!.cardState[c.instanceId];
    }
    turn(4, clean);
    add(clean, 'body-second', 'card.cardb4', body.id, 'attack_area', 21);
    if (caseName === 'immune') add(clean, 'body-luck', 'basic.luck', body.id, 'attack_area');
    add(clean, 'competitor-second', 'card.cardb4', competitor.id, 'attack_area', 11);
    play(1, 'hunt-companion', clean);
    const activate = { type: 'activate_ability', cardInstanceId: main[1]!, abilityId: hunt } as const;
    act(activate, clean);
    const picked = caseName === 'hits' ? save(clean) : clean;
    expect(picked.getPlayerView(p.id).pendingDecision?.candidates).toContain(firstBody.id);
    expect(picked.projectToClientState(p.id).interactionWindows.find(w => w.id === picked.state.abilityRuntime!.pendingDecision?.id)?.title).toContain('妖精吸血');
    choose(['power-echo-999999'], picked, false);
    choose([firstBody.id], picked);
    setCombat(picked);
    if (caseName === 'immune') {
      picked.state.round.prioritySeat = body.seat;
      expect(picked.dispatchPlayerAction(body.id, {
        type: 'activate_ability', cardInstanceId: 'body-luck', abilityId: 'basic.luck.immune-to-defeat',
      }).ok).toBe(true);
      picked.state.round.prioritySeat = p.seat;
    }
    const replay = caseName === 'hits' ? save(picked) : picked;
    settle(replay);
    const outcome = Object.values(replay.state.abilityRuntime!.trustedBattleResultSnapshots ?? {}).find(x => x.battlefieldId === target && x.battlePhaseResolutionId === 'battle-phase:4')!;
    expect(outcome.winners).toContain(caseName === 'hits' ? competitor.id : body.id);
    expect(outcome.winners).not.toContain(caseName === 'hits' ? body.id : competitor.id);
    if (caseName === 'ties') {
      expect(Object.values(replay.state.abilityRuntime!.trustedBattleResultSnapshots ?? {})
        .find(x => x.battlefieldId === origin && x.battlePhaseResolutionId === 'battle-phase:4')?.battleParticipantPowers?.[p.id]).toBe(firstBody.power);
    }
    const hit = replay.state.abilityRuntime!.events.filter(e => e.type === 'power_echo_hunt_settled');
    expect(hit).toHaveLength(1);
    expect(hit[0]?.details?.echoId).toBe(firstBody.id);
    expect(hit[0]?.details?.targetId).toBe(caseName === 'hits' ? body.id : undefined);
    if (caseName === 'hits') expect(hit[0]?.battlefieldId).toBe(target);
    expect(powerEchoState(replay.state)?.echoes.map(e => e.bodyId)).toEqual([small.id]);
    const final = caseName === 'hits' ? save(replay) : replay;
    expect(final.state.abilityRuntime!.events.filter(e => e.type === 'power_echo_hunt_settled')).toHaveLength(1);
  },
  30000,
);

it('Baobhan Sith S1 does not capture an opponent who left the selected location before official scoring', () => {
  const { s, body, small, target, main, act, choose, setCombat, settle, play } = setup('shinto');
  play(0, 'departure-companion');
  setCombat();
  act({ type: 'activate_ability', cardInstanceId: main[0]!, abilityId: collect });
  choose([body.id, small.id]);
  s.players.find(q => q.id === body.id)!.locationId = target;
  settle();
  expect(powerEchoState(s)?.echoes.map(e => e.bodyId)).toEqual([small.id]);
});
