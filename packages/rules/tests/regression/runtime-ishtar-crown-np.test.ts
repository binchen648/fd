import { resolveBattlefield } from '../../src/core/combat-resolver';
import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import * as api from '../../src/ability/interpreter';
import { immuneToEffectDefeat } from '../../src/ability/effect-defeat';

const hero = 'servant.ishtar';
const claim = 'sc-ishtar-2.claim-victory';
const exchange = 'sc-ishtar-1.exchange-luck';
const cfg = { persistenceSecret: 'b4-ishtar-test-only', persistenceScope: 'b4:ishtar-executable' };
const seats = Array.from({ length: 7 }, (_, i) => 'p' + (i + 1));

function setup() {
  const m = afterKiritsuguSetup(createMatchSession({
    ...cfg,
    seed: 20261208,
    startingMasterIds: referenceSevenMasters,
    humanPlayerIds: seats,
    startingServantIds: [hero, 'servant.diarmuid', 'servant.anastasia', 'servant.jaguarman', 'servant.angra', 'servant.enkidu', 'servant.gil'],
  }));
  const s = m.state;
  const p = s.players.find(q => q.servantCardId === hero)!;
  const [opponent, runner, other, ...rest] = s.players.filter(q => q.id !== p.id);
  const cards = s.cards
    .filter(c => c.ownerPlayerId === p.id && c.zone === 'skill' && c.definitionId.startsWith(hero + '.'))
    .sort((a, b) => a.definitionId.localeCompare(b.definitionId));
  expect(cards).toHaveLength(3);
  expect(s.cards.filter(c => c.ownerPlayerId === p.id && ['deck', 'hand'].includes(c.zone)).map(c => c.definitionId).sort()).toEqual(
    ['card.cardb1', 'card.cardb2', 'card.cardq1', 'card.cardq2', 'card.cardq3', 'card.carda1', 'card.carda3', 'card.carda3', 'card.carda4', 'basic.surveil', 'basic.surveil', 'basic.preparation'].sort(),
  );
  s.modeState = {};
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  s.round = { roundNumber: 3, activePhase: 'action', prioritySeat: p.seat, startingSeat: p.seat };
  for (const q of s.players) {
    q.locationId = q.id === p.id || rest.some(r => r.id === q.id) ? 'shinto' : 'miyama_town';
    q.mana = 25;
  }
  const pack = s.abilityRuntime!.pack;
  delete s.abilityRuntime;
  api.initializeAbilityRuntime(s, pack);
  api.initializeActionTurns(s);
  const save = (session = m) => restoreMatchSession(session.serializeSession(), cfg);
  const act = (command: Parameters<typeof m.dispatchPlayerAction>[1], session = m, expected = true, who = p.id) => {
    const result = session.dispatchPlayerAction(who, command);
    expect(result.ok, JSON.stringify({ command, rejection: result.rejection })).toBe(expected);
  };
  const choose = (ids: string[], session = m, expected = true, who = p.id) =>
    act({ type: 'choose_target', decisionId: session.state.abilityRuntime!.pendingDecision!.id, selectedIds: ids }, session, expected, who);
  const add = (instanceId: string, definitionId: string, owner: string, zone: 'hand' | 'attack_area', bonus = 0) => {
    s.cards.push({
      instanceId,
      definitionId,
      ownerPlayerId: owner,
      controllerPlayerId: owner,
      zone,
      visibility: zone === 'hand' ? { scope: 'owner_only', ownerPlayerId: owner } : { scope: 'public' },
    });
    if (zone === 'attack_area') s.abilityRuntime!.cardState[instanceId] = { active: true, faceDown: false, playedRound: 3, permanentPowerBonus: bonus };
  };
  const settle = (session = m) => {
    for (let i = 0; i < 20 && session.state.round.roundNumber === 3 && session.state.round.activePhase === 'battle'; i++) {
      const who = session.projectToClientState().priorityPlayerId;
      const r = session.passPriority(who);
      expect(r.ok, JSON.stringify(r.rejection)).toBe(true);
    }
  };
  return { m, s, p, opponent: opponent!, runner: runner!, other: other!, rest, cards, save, act, choose, add, settle };
}

it.each(['higher', 'equal', 'lower', 'declined'] as const)(
  'Ishtar S2 compares absent Ishtar against real original winner without paying a second battlefield: %s',
  value => {
    const { s, p, opponent, runner, cards, save, act, choose, add, settle } = setup();
    const np = cards[1]!.instanceId;
    const id = p.id;
    add('np-companion', 'card.cardb4', id, 'hand');
    const expectedMana = api.cardManaCost(s, np) + api.cardManaCost(s, 'np-companion');
    const before = () => s.players.find(q => q.id === id)!;
    const mana = before().mana;
    act({ type: 'skip_normal_move' });
    act({ type: 'stage_attack_card', cardInstanceId: np });
    act({ type: 'stage_attack_card', cardInstanceId: 'np-companion' });
    act({ type: 'confirm_staged_attack' });
    expect(before().locationId).toBeUndefined();
    expect(before().status).toBe('active');
    expect(before().mana).toBe(mana - expectedMana);
    expect(s.abilityRuntime!.revealedServants).toContain(id);
    const own = api.calculateCardPower(s, np).value + api.calculateCardPower(s, 'np-companion').value;
    add('winner', 'card.cardb4', opponent.id, 'attack_area', own - 5 + (value === 'higher' || value === 'declined' ? -1 : value === 'lower' ? 1 : 0));
    add('runner', 'card.cardb4', runner.id, 'attack_area');
    api.advanceAbilityPhase(s, 'battle');
    s.round.prioritySeat = p.seat;
    act({ type: 'activate_ability', cardInstanceId: np, abilityId: claim });
    const ss = save();
    expect(ss.getPlayerView(opponent.id).pendingDecision).toBeUndefined();
    choose(['magic_workshop'], ss, false);
    choose(value === 'declined' ? [] : ['miyama_town'], ss);
    settle(ss);
    const results = Object.values(ss.state.abilityRuntime!.trustedBattleResultSnapshots ?? {});
    const win = results.find(b => b.battlefieldId === 'miyama_town');
    expect(win?.winners, JSON.stringify({ phase: ss.state.round, results })).toEqual([value === 'higher' ? id : opponent.id]);
    const placement = results.find(b => b.battlefieldId === 'shinto');
    expect(placement?.battleParticipantIds).not.toContain(id);
    expect(ss.state.players.find(q => q.id === id)?.locationId).toBeUndefined();
    if (value === 'higher') expect(ss.state.players.find(q => q.id === id)!.vp).toBeGreaterThan(p.vp);
    const saved = save(ss);
    expect(saved.state.abilityRuntime!.trustedBattleResultSnapshots).toEqual(ss.state.abilityRuntime!.trustedBattleResultSnapshots);
    api.advanceAbilityPhase(saved.state, 'advance', 4);
    expect(saved.state.players.find(q => q.id === id)?.status).toBe('active');
  },
);

it('Ishtar S1 Crown recognizes own Special cards, closes selected one, and plays another once across restore', () => {
  const { m, s, p, opponent, cards, save, act, choose, add } = setup();
  const id = p.id;
  const cr = cards[0]!.instanceId;
  add('to-close', 'basic.luck', id, 'attack_area');
  add('remote-luck', 'basic.luck', opponent.id, 'attack_area');
  add('not-luck', 'card.cardb4', id, 'hand');
  add('pay-luck', 'basic.preparation', id, 'hand');
  api.advanceAbilityPhase(s, 'battle');
  s.round.prioritySeat = p.seat;
  act({ type: 'activate_ability', cardInstanceId: 'to-close', abilityId: 'basic.luck.immune-to-defeat' });
  expect(immuneToEffectDefeat(s, id, 'shinto')).toBe(true);
  act({ type: 'activate_ability', cardInstanceId: cr, abilityId: exchange });
  expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(['to-close']);
  choose(['remote-luck'], m, false);
  choose(['to-close']);
  const ss = save();
  expect(ss.getPlayerView(opponent.id).pendingDecision).toBeUndefined();
  expect(ss.state.abilityRuntime!.pendingDecision!.candidates).toContain('pay-luck');
  const me = () => ss.state.players.find(q => q.id === id)!;
  const mana = me().mana;
  const cost = api.cardManaCost(ss.state, 'pay-luck');
  choose(['not-luck'], ss, false);
  choose(['pay-luck'], ss);
  expect(me().mana).toBe(mana - cost);
  expect(ss.state.abilityRuntime!.cardState['to-close']?.active).toBe(false);
  expect(immuneToEffectDefeat(ss.state, id, 'shinto')).toBe(false);
  expect(ss.state.abilityRuntime!.cardState['remote-luck']?.active).toBe(true);
  expect(ss.state.abilityRuntime!.cardState['pay-luck']?.active).toBe(true);
  expect(ss.state.abilityRuntime!.revealedServants).toContain(id);
  act({ type: 'activate_ability', cardInstanceId: cr, abilityId: exchange }, ss, false);
});

it.each([false, true])('Ishtar S1 executes the paid Special card real Action effect during combat (sealed after restore: %s)', sealed => {
  const { s, p, cards, save, act, choose, add } = setup();
  const id = p.id;
  const cr = cards[0]!.instanceId;
  for (const other of s.players) if (other.id !== id) other.locationId = 'miyama_town';
  add('spent', 'basic.luck', id, 'attack_area');
  add('dash', 'basic.surveil', id, 'hand');
  api.advanceAbilityPhase(s, 'battle');
  s.round.prioritySeat = p.seat;
  act({ type: 'activate_ability', cardInstanceId: cr, abilityId: exchange });
  choose(['spent']);
  choose(['dash']);
  expect(s.abilityRuntime!.pendingDecision?.context.abilityId).toBe('basic.surveil.battle-dash');
  const copy = save();
  if (sealed) addPhaseSeal(copy.state, id);
  const destination = copy.getPlayerView(id).pendingDecision!.candidates[0]!;
  expect(destination).toBeDefined();
  choose([destination], copy);
  expect(copy.state.players.find(q => q.id === id)?.locationId).toBe(destination);
  expect(immuneToEffectDefeat(copy.state, id, destination)).toBe(false);
  if (!sealed) {
    act({ type: 'activate_ability', cardInstanceId: 'dash', abilityId: 'basic.luck.immune-to-defeat' }, copy);
    expect(immuneToEffectDefeat(copy.state, id, destination)).toBe(true);
  }
});


it('absent Ishtar cannot borrow an origin field attack bonus to overtake the real winner', () => {
  const { m, s, p, opponent, cards, act, choose, add, settle } = setup();
  const np=cards[1]!.instanceId;
  add('companion','card.cardb4',p.id,'hand');
  act({type:'skip_normal_move'});
  for(const cardInstanceId of [np,'companion'])act({type:'stage_attack_card',cardInstanceId});
  act({type:'confirm_staged_attack'});
  const own=api.calculateCardPower(s,np).value+api.calculateCardPower(s,'companion').value;
  add('rival','card.cardb4',opponent.id,'attack_area',own-5);
  s.eventPlacements=[{locationId:'shinto',eventCardId:'event.fgo.mirror',visibility:{scope:'public'},
    battleModifiers:[{sourceId:'event.fgo.mirror',targetTag:'力量',condition:'has_attribute',value:9}]}];
  api.advanceAbilityPhase(s,'battle');s.round.prioritySeat=p.seat;
  act({type:'activate_ability',cardInstanceId:np,abilityId:claim});
  const ss=m;choose(['miyama_town'],ss);settle(ss);
  const result=Object.values(ss.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(r=>r.battlefieldId==='miyama_town');
  expect(result?.winners).toEqual([opponent.id]);
});

it.each(['izou','lishuwen'] as const)('settles %s from the actual merged battle participants, including the secondary battlefield',kind=>{
  const {s,p,opponent,runner,add}=setup();
  s.round.activePhase='battle';
  for(const q of s.players)q.locationId='magic_workshop';
  p.locationId='moon_holy_grail';opponent.locationId='shinto';runner.locationId='moon_holy_grail';
  const mode={moonMerge:{round:3,other:'shinto',source:'test-moon'},izouSwords:{blade:{actor:p.id,last:'rival',round:3,target:'rival',next:undefined as number|undefined}}};
  s.modeState=mode;
  const sword=kind==='izou'?'servant.izou.skill.sc-izou-1':'servant.lishuwen.skill.sc-lishuwen-3';
  add('blade',sword,p.id,'attack_area');
  s.abilityRuntime!.abilityUsage['spear:blade:'+p.id]=3;
  add('rival','card.cardb4',runner.id,'attack_area');
  const participants=[{playerId:p.id,totalPower:5,attackCards:[]},{playerId:runner.id,totalPower:10,
    attackCards:[{instanceId:'rival',tags:[],power:10}]},{playerId:opponent.id,totalPower:10,attackCards:[]}];
  const out=resolveBattlefield(s,{battlefieldId:'shinto',participants,preparePowerFor:()=>{}}).nextState;
  if(kind==='izou')expect((out.modeState as typeof mode).izouSwords.blade.next).toBe(10);
  else expect(out.abilityRuntime!.effectDefeats?.find(f=>f.sourceCardId==='blade')?.targetPlayerIds?.sort()).toEqual([runner.id,opponent.id].sort());
});

import { addPhaseSeal } from './phase-gate-fixture';

it('shared gate blocks an unpaid Crown choice but preserves cancellation', () => {
  const { m, s, p, cards, add, act } = setup();
  add('to-close', 'basic.luck', p.id, 'attack_area');
  add('pay-luck', 'basic.preparation', p.id, 'hand');
  api.advanceAbilityPhase(s, 'battle');
  s.round.prioritySeat = p.seat;
  const command = { type: 'activate_ability' as const, cardInstanceId: cards[0]!.instanceId, abilityId: exchange };
  act(command);
  const decisionId = m.getPlayerView(p.id).pendingDecision!.id;
  addPhaseSeal(m.state, p.id);
  const before = structuredClone(m.state);
  const choice = { type: 'choose_target' as const, decisionId, selectedIds: ['to-close'] };
  expect(m.dispatchPlayerAction(p.id, choice).ok).toBe(false);
  expect(m.state).toEqual(before);
  expect(m.getPlayerView(p.id).pendingDecision!.candidates).toEqual([]);
  expect(m.dispatchPlayerAction(p.id, { ...choice, selectedIds: [] }).ok).toBe(true);
  expect(m.dispatchPlayerAction(p.id, command).ok).toBe(false);
});
