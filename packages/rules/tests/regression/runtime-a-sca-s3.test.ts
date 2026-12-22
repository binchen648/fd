import { hasEffectDefeat } from '../../src/ability/effect-defeat';
import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const scaS3Id = 'servant.scathach.skill.sc-scathach-3';

function makeScaS3Archive() {
  const common = {
    cost: [],
    creates: [],
    lifecycle: {},
    responseWindow: {},
    limit: {},
    visibility: {},
    execution: { mode: 'automatic' },
  };
  return {
    schemaVersion: 'fd-card-authoring-v1',
    id: 'servant.scathach.s3.fixture',
    name: 'Scathach S3 Gate of Skye Fixture',
    class: 'Lancer',
    cards: [
      {
        id: scaS3Id,
        name: '死亡满溢的魔境之门',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.scathach' },
        printedText: '【真名解放】 <每局游戏限一次>\n影之国-战斗阶段：将所有交战对手的魔力值降为0，使所有魔力损失少于8点的玩家【败北】。',
        cardFace: { typeLabel: '宝具', attributes: ['宝具'], cost: 8, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${scaS3Id}.land-of-shadows`,
            kind: 'phase_action',
            printedClause: '影之国-战斗阶段：将所有交战对手的魔力值降为0，使所有魔力损失少于8点的玩家【败北】。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'drain_engaged_opponents_mana_or_defeat', manaLossThreshold: 8 }],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: 'fixture.luck.immune',
        name: '幸运免疫',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '幸运', attributes: ['幸运'], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: 'fixture.luck.immune.passive',
            kind: 'passive',
            printedClause: '免疫败北',
            activation: { trigger: 'while_active', requiresSourceState: 'active' },
            lifecycle: { duration: 'while_card_active' },
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [{ rule: 'immune_to_defeat', operation: 'add', value: true, scope: { subject: 'controller' } }],
          },
        ],
      },
    ],
  };
}

function setup() {
  const session = rules.createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261127,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2', 'p3'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeScaS3Archive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;
  state.players.forEach((p, idx) => {
    p.locationId = idx < 4 ? 'miyama_town' : 'shinto';
    p.vp = 3;
  });
  state.players[0]!.mana = 4; // p1 controller -> untouched
  state.players[1]!.mana = 8; // p2 loses 8 -> NOT defeated
  state.players[2]!.mana = 7; // p3 loses 7 (< 8) -> DEFEATED
  state.players[3]!.mana = 3; // p4 loses 3 (< 8), has immune_to_defeat -> NOT defeated
  state.players[4]!.mana = 2; // p5 at shinto -> untouched

  const prevRev = state.abilityRuntime!.revision;
  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  state.abilityRuntime!.revision = prevRev;
  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  state.cards = [
    { instanceId: 'c-sca-s3', definitionId: scaS3Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'c-p4-luck', definitionId: 'fixture.luck.immune', ownerPlayerId: 'p4', controllerPlayerId: 'p4', zone: 'attack_area', visibility: { scope: 'public' } },
  ];
  state.abilityRuntime!.cardState['c-sca-s3'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
  state.abilityRuntime!.cardState['c-p4-luck'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
  return { session, state };
}

describe('A-SCA-S3-01: Scathach S3 drain engaged opponents mana to 0 and defeat those losing < 8', () => {
  it('drains all engaged opponents to 0, defeats only those losing < 8 (respecting immune_to_defeat), leaves controller and other battlefields untouched, and survives restore', () => {
    const { session, state } = setup();
    const res = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'c-sca-s3',
      abilityId: `${scaS3Id}.land-of-shadows`,
    });
    expect(res.ok, JSON.stringify(res.rejection)).toBe(true);

    expect(state.players[0]!.mana).toBe(4); // controller untouched
    expect(state.players[1]!.mana).toBe(0); // p2 lost 8 -> not defeated
    expect(state.players[2]!.mana).toBe(0); // p3 lost 7 -> defeated
    expect(state.players[3]!.mana).toBe(0); // p4 lost 3, immune_to_defeat -> not defeated
    expect(state.players[4]!.mana).toBe(2); // p5 other battlefield untouched

    const defeatedIds = (state.abilityRuntime!.effectDefeats ?? []).flatMap(d => d.targetPlayerIds);
    expect(defeatedIds).toEqual(['p3','p4']);
    expect(defeatedIds.filter(id=>hasEffectDefeat(state,id))).toEqual(['p3']);

    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    const restoredIds=(restored.state.abilityRuntime!.effectDefeats ?? []).flatMap(d => d.targetPlayerIds);
    expect(restoredIds).toEqual(['p3','p4']);
    expect(restoredIds.filter(id=>hasEffectDefeat(restored.state,id))).toEqual(['p3']);
  });

  it('rejects malformed manaLossThreshold in loader', () => {
    const bad = makeScaS3Archive();
    (bad.cards[0]!.abilities[0]!.effects[0] as Record<string, unknown>).manaLossThreshold = 0;
    expect(rules.loadAuthoringJson(bad).report.length).toBeGreaterThan(0);
  });
});
it('projects each actual Gate drain once, in order, with the public source and actor',()=>{
  const {session,state}=setup();
  state.players[4]!.locationId='miyama_town'; state.players[4]!.mana=0;
  expect(session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'c-sca-s3',abilityId:scaS3Id+'.land-of-shadows'}).ok).toBe(true);
  for(const who of ['p2','p3','p4','p5','spectator:gate']){
    const deltas=session.projectToClientState(who).logs.flatMap(log=>Array.isArray(log.payload?.tableJournal)?log.payload.tableJournal:[])
      .filter(row=>row.source==='c-sca-s3'&&row.actor==='p1').flatMap(row=>row.deltas??[]);
    expect(deltas).toEqual([['p2',-8],['p3',-7],['p4',-3]].map(([player,amount])=>({player,amount,resource:'mana'})));
  }
});
it('deduplicates a replayed attributed receipt by identity, not equal signed amounts',async()=>{
  const {publicTableJournal}=await import('../../src/projection/table-journal');
  const {session}=setup();
  const command={type:'activate_ability' as const,cardInstanceId:'c-sca-s3',abilityId:scaS3Id+'.land-of-shadows'};
  expect(session.dispatchPlayerAction('p1',command).ok).toBe(true);
  const e=session.state.abilityRuntime!.events.find(e=>e.type==='affected_mana_committed'&&e.playerId==='p2')!;
  expect(e.details?.receiptId).toBeTruthy();
  const next={...e,before:16,after:8,details:{receiptId:'distinct-commit'}};
  const facts=publicTableJournal(session.state,'p1',command,[next,e,{...e}],{attacks:0,sequence:0,beforePublicCardIds:new Set(['c-sca-s3'])},[],false);
  const changes=facts.flatMap(f=>'deltas' in f?f.deltas??[]:[]);
  expect(changes.map(d=>d.amount)).toEqual([-8,-8]);
});
