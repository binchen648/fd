import { expect, it } from 'vitest';
import { cardManaCost, initializeAbilityRuntime } from '../packages/rules/src/ability/interpreter';
import { loadAuthoringJson } from '../packages/rules/src/ability/loader';
import { createMatchSession } from '../packages/rules/src/match-session';

const hero = 'servant.bradamante', ring = hero + '.skill.sc-bradamante-2';
const abilityId = 'sc-bradamante-2.ring-close-contract-probe';
const timing = { phase: 'action', window: 'controller_play_card_window' };
const attack = (id: string, cost: number, attribute = '魔术') =>
  ({ id, name: id, cardType: 'basic_attack', cardFace: { cost, basePower: 2, attributes: [attribute] },
     playTiming: timing, abilities: [] });

// Proof fixture only. The accepted fixed-cost version is NOT the published skill.
function archive(amount: unknown = 3, controller = 'engaged_opponents_same_battlefield', min = 0) {
  return {
    schemaVersion: 'fd-card-authoring-v1', id: hero, name: '布拉达曼特', class: 'Lancer',
    cards: [{
      id: ring, name: '秀美公主的戒指', cardType: 'servant_skill', owner: { type: 'servant', id: hero },
      cardFace: { typeLabel: '宝具', attributes: ['宝具'], cost: 0, basePower: 5 },
      playTiming: timing,
      abilities: [{
        id: abilityId, kind: 'phase_action', printedClause: '战斗阶段：支付X点魔力，关闭一张你战斗中魔力消耗为X的魔术攻击（X不可为0）。',
        activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
        conditions: [], targets: [{
          id: 'spell', type: 'card_instance', scope: { zone: 'attack_area', controller, owner: 'any' },
          constraints: [{ type: 'has_attribute', attribute: '魔术' }], count: { min, max: 1 },
        }],
        cost: [{ type: 'pay_mana', amount }], effects: [{ type: 'close_cards', target: 'spell' }],
        execution: { mode: 'automatic' },
      }],
    }, attack('test.ring.spell-one', 1), attack('test.ring.spell-four', 4),
       attack('test.ring.spell-zero', 0), attack('test.ring.not-spell', 2, '力量')],
  };
}

function board() {
  const m = createMatchSession({ seed: 20261206, humanPlayerIds: ['p1','p2','p3','p4','p5','p6','p7'] });
  const s = m.state, base = s.abilityRuntime!.pack, loaded = loadAuthoringJson(archive());
  expect(loaded.report).toEqual([]);
  s.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  s.modeState = {}; s.eventPlacements = []; s.currentSituationModifiers = [];
  s.players.forEach((p,i) => { p.locationId = i < 2 ? 'shinto' : 'miyama_town'; });
  s.players[0]!.mana = 6; s.players[0]!.servantCardId = hero;
  const row = (instanceId: string, definitionId: string, ownerPlayerId: string) => ({
    instanceId, definitionId, ownerPlayerId, controllerPlayerId: ownerPlayerId,
    zone: 'attack_area' as const, visibility: { scope: 'public' as const },
  });
  s.cards = [row('ring', ring, 'p1'), row('one', 'test.ring.spell-one', 'p2'),
    row('four', 'test.ring.spell-four', 'p2'), row('zero', 'test.ring.spell-zero', 'p2'),
    row('not-spell', 'test.ring.not-spell','p2'),row('own','test.ring.spell-one','p1'),
    row('different-field','test.ring.spell-one','p3'),row('inactive','test.ring.spell-one','p2')];
  delete s.abilityRuntime;
  initializeAbilityRuntime(s,{ ...base, cards: { ...base.cards, ...loaded.cards } });
  for (const c of s.cards) s.abilityRuntime!.cardState[c.instanceId] =
    { active: c.instanceId !== 'inactive', faceDown: false, playedRound: 1 };
  return m;
}

it('the existing current-cost reference validates only the source, so it cannot quote the selected Magecraft', () => {
  expect(loadAuthoringJson(archive({ formulaRef:'card.currentManaCost' })).report).toEqual([]);
  expect(loadAuthoringJson(archive({ formulaRef:'target.currentManaCost', targetRef:'spell' })).report)
    .toEqual(expect.arrayContaining([expect.objectContaining({ reason:'Unmapped formula reference outside current-target mana close' })]));
  const s = board().state;
  expect(['ring','one','four','zero'].map(id => cardManaCost(s,id))).toEqual([0,1,4,0]);
});

it('an existing engaged-opponent close works but fixed payment is not selected-card payment', () => {
  const m=board();
  const begin=m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'ring',abilityId});
  expect(begin.ok,JSON.stringify(begin.rejection)).toBe(true);
  const pending=m.state.abilityRuntime!.pendingDecision!;
  expect(pending.candidates.slice().sort()).toEqual(['four','one','zero']);
  expect(m.dispatchPlayerAction('p2',{type:'choose_target',decisionId:pending.id,selectedIds:['four']}).ok).toBe(false);
  const chosen=m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:['four']});
  expect(chosen.ok,JSON.stringify(chosen.rejection)).toBe(true);
  expect(m.state.players[0]!.mana).toBe(3); // Fixed 3, not the selected card's 4.
  expect(m.state.abilityRuntime!.cardState.four?.active).toBe(false);
  expect(m.state.abilityRuntime!.cardState.one?.active).toBe(true);
});

it('the current close allowlist cannot change the optional opponent selector to exactly one including self', () => {
  for(const [controller,min] of [['engaged_opponents_same_battlefield',1],['any',1]] as const){
    expect(loadAuthoringJson(archive(3,controller,min)).report).toEqual(expect.arrayContaining([
      expect.objectContaining({reason:'Close requires a declared card target and an accepted selector/envelope'}),
    ]));
  }
});
