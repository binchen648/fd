import { createPostOpeningSession, humans, dispatch, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const ozyS1Id = 'servant.ozymandias.skill.sc-ozymandias-1';
const ozyS3Id = 'servant.ozymandias.skill.sc-ozymandias-3';
const placeAbilityId = `${ozyS1Id}.place-temple`;

function makeOzyArchive() {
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
    id: 'servant.ozymandias',
    name: 'Ozymandias Fixture',
    class: 'Rider',
    cards: [
      {
        id: ozyS1Id,
        name: '光辉大复合神殿',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.ozymandias' },
        printedText: '被动/行动阶段：花费4点魔力，将此牌放置于你所在的地点。此牌被放置后的地点若为战场，你对手的特殊或宝具牌于此处+3魔力消耗（最大为12）。你位于此处时，对手无法以移动进入或离开此地点。',
        cardFace: { typeLabel: '被动', attributes: [], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: placeAbilityId,
            sourceEligibility: { kind: 'native_skill_or_active' },
            kind: 'phase_action',
            printedClause: '行动阶段：花费4点魔力，将此牌放置于你所在的地点。',
            activation: { phase: 'action', opens: 'controller_action_window' },
            conditions: [],
            targets: [],
            cost: [{ type: 'pay_mana', amount: 4 }],
            effects: [
              {
                type: 'move_card',
                target: 'this_card',
                to: { zone: 'field', owner: 'controller' },
                placement: {
                  kind: 'battlefield_effect',
                  location: 'controller.location',
                  effectsFrom: 'card_definition',
                  emitPlayEvents: false,
                },
              },
            ],
            ruleModifiers: [],
          },
          {
            ...common,
            id: `${ozyS1Id}.mana-tax`,
            kind: 'passive',
            printedClause: '此牌被放置后的地点若为战场，你对手的特殊或宝具牌于此处+3魔力消耗（最大为12）。',
            activation: { trigger: 'while_active', requiresSourceState: 'active' },
            lifecycle: { duration: 'while_active' },
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [
              {
                id: `${ozyS1Id}.mana-tax.mod`,
                operation: 'add',
                rule: 'card.manaCost',
                value: 3,
                max: 12,
                lifecycle: { duration: 'while_active' },
                scope: {
                  subject: 'opponents_at_same_battlefield',
                  location: 'source_location',
                  zone: ['hand', 'skill'],
                  constraints: [
                    {
                      type: 'or',
                      conditions: [
                        { type: 'has_attribute', attribute: '特殊' },
                        { type: 'has_attribute', attribute: '宝具' },
                      ],
                    },
                  ],
                },
              },
            ],
          },
          {
            ...common,
            id: `${ozyS1Id}.movement-lock`,
            kind: 'passive',
            printedClause: '你位于此处时，对手无法以移动进入或离开此地点。',
            activation: { trigger: 'while_active', requiresSourceState: 'active' },
            lifecycle: { duration: 'while_active' },
            conditions: [],
            targets: [],
            effects: [],
            ruleModifiers: [
              {
                id: `${ozyS1Id}.movement-lock.mod`,
                operation: 'forbid',
                rule: 'enter_or_leave_current_battlefield',
                lifecycle: { duration: 'while_active' },
                scope: { subject: 'opponents_at_placed_location' },
              },
            ],
          },
        ],
      },
      {
        id: ozyS3Id,
        name: '丹德拉大电球',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.ozymandias' },
        additionalPlay: true,
        printedText: '【真名解放】魔力炮击-若你没在另外一处地点设置【光辉大复合神殿】，则关闭此牌。战斗之后将【光辉大复合神殿】放回技能区。此牌可以追加打出。',
        cardFace: { typeLabel: '特殊/宝具', attributes: ['特殊', '宝具'], cost: 2, basePower: 10 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${ozyS3Id}.require-other-location-temple`,
            kind: 'forced_trigger',
            printedClause: '若你没在另外一处地点设置【光辉大复合神殿】，则关闭此牌。',
            activation: { trigger: 'on_card_played', requiresSourceState: 'active' },
            conditions: [{ type: 'not', condition: { type: 'card_placed_at_other_location', cardId: ozyS1Id } }],
            targets: [],
            effects: [{ type: 'close_source_card' }],
            ruleModifiers: [],
          },
          {
            ...common,
            id: `${ozyS3Id}.return-temple-after-battle`,
            kind: 'forced_trigger',
            printedClause: '战斗之后将【光辉大复合神殿】放回技能区。',
            activation: { phase: 'combat', trigger: 'after_battle_ended', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'placed_temple',
                type: 'card_instance',
                selection: 'all',
                scope: { zone: 'field', owner: 'controller', controller: 'self' },
                count: { min: 0, max: 1 },
                constraints: [{ type: 'has_card_id', cardId: ozyS1Id }],
              },
            ],
            effects: [
              {
                type: 'move_card',
                target: 'placed_temple',
                to: { zone: 'skill', owner: 'controller' },
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: 'fixture.special.cost4',
        name: '特殊4费',
        cardType: 'basic_attack',
        cardFace: { cost: 4, basePower: 4, attributes: ['特殊'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.np.cost10',
        name: '宝具10费',
        cardType: 'servant_skill',
        cardFace: { cost: 10, basePower: 10, attributes: ['宝具'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.special.cost13',
        name: '特殊13费',
        cardType: 'servant_skill',
        cardFace: { cost: 13, basePower: 13, attributes: ['特殊'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.strength.cost4',
        name: '力量4费',
        cardType: 'basic_attack',
        cardFace: { cost: 4, basePower: 4, attributes: ['力量'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.basic.free',
        name: '0费基础攻击',
        cardType: 'basic_attack',
        cardFace: { cost: 0, basePower: 2, attributes: ['力量'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.append.only',
        name: '仅追加测试卡',
        cardType: 'servant_skill',
        cardFace: { cost: 0, basePower: 3, attributes: ['力量'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: 'fixture.append.only.marker',
            kind: 'passive',
            printedClause: '此牌只能追加打出。',
            activation: { trigger: 'while_active' },
            responseWindow: { order: 'turn_order', passBehavior: 'decline_this_window' },
            conditions: [],
            targets: [],
            effects: [{ type: 'append_only_rule' }],
            ruleModifiers: [],
          },
        ],
      },
    ],
  };
}

function setup(p1Location: 'miyama_town' | 'shinto' | 'magic_workshop' = 'miyama_town') {
  const session = rules.createMatchSession({
    startingMasterIds: ['master.darnic', 'master.iliya', 'master.shirou-emiya', 'master.akasha', 'master.caules-yggdmillennia', 'master.kiritsugu', 'master.caren'],
    startingServantIds: ['servant.achilles', 'servant.tomoe', 'servant.ereshkigal', 'servant.drake', 'servant.kintoki', 'servant.artoriac', 'servant.artoria-alt'],
    preserveRosterOrder: true,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261126,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2', 'p3'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeOzyArchive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;

  const originToMiyama = state.map.locations.find(l => l.movementLinks.includes('miyama_town'))!.id;
  state.players.forEach(player => { player.locationId = 'magic_workshop'; });
  state.players[0]!.mana = 12;
  state.players[0]!.locationId = p1Location;
  state.players[1]!.mana = 20;
  state.players[1]!.locationId = 'miyama_town';
  state.players[2]!.mana = 20;
  state.players[2]!.locationId = originToMiyama;

  state.cards = [
    { instanceId: 'p1-servant.ozymandias.skill.sc-ozymandias-1', definitionId: ozyS1Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'public' } },
    { instanceId: 'ozy-s3', definitionId: ozyS3Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'p1-atk-1', definitionId: 'fixture.basic.free', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'p1-atk-2', definitionId: 'fixture.basic.free', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'p2-spec4', definitionId: 'fixture.special.cost4', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p2' } },
    { instanceId: 'p2-np10', definitionId: 'fixture.np.cost10', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p2' } },
    { instanceId: 'p2-spec13', definitionId: 'fixture.special.cost13', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p2' } },
    { instanceId: 'p2-str4', definitionId: 'fixture.strength.cost4', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p2' } },
  ];

  state.players[0]!.servantCardId = 'servant.ozymandias';
  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, {
    ...basePack,
    cards: {
      ...basePack.cards,
      ...loaded.cards,
      [ozyS1Id]: {
        ...basePack.cards[ozyS1Id],
        ...loaded.cards[ozyS1Id],
        initialZone: 'skill' as const,
        ownerId: 'servant.ozymandias',
      },
    },
  });
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
  state.modeState = {};
  return { session, state };
}

describe('A-OZY-S1-S3: Ozymandias S1 placement/aura/lock & S3 other-location/return/additionalPlay', () => {
  it('places S1 at battlefield, caps opponent 特殊/宝具 +3 mana tax at 12, locks opponent entry/exit only while controller is present, and keeps aura anchored after controller leaves', () => {
    const { session, state } = setup('miyama_town');
    const place = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'p1-servant.ozymandias.skill.sc-ozymandias-1',
      abilityId: placeAbilityId,
    });
    expect(place.ok, JSON.stringify(place.rejection)).toBe(true);
    expect(state.players[0]!.mana).toBe(8);
    expect(state.cards.find(c => c.instanceId === 'p1-servant.ozymandias.skill.sc-ozymandias-1')?.zone).toBe('field');
    expect(state.abilityRuntime!.cardState['p1-servant.ozymandias.skill.sc-ozymandias-1']).toMatchObject({ active: true, boardLocationId: 'miyama_town' });

    // Mana tax at battlefield: 4+3=7, 10+3->12 cap, 13 stays 13, 力量 stays 4
    expect(rules.cardManaCost(state, 'p2-spec4')).toBe(7);
    expect(rules.cardManaCost(state, 'p2-np10')).toBe(12);
    expect(rules.cardManaCost(state, 'p2-spec13')).toBe(13);
    expect(rules.cardManaCost(state, 'p2-str4')).toBe(4);

    // Movement lock while p1 is at miyama_town: p3 cannot enter miyama_town
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: {} } };
    state.round.prioritySeat = 3;
    expect(rules.getLegalActions(state, 'p3').some(a => a.type === 'normal_move' && a.locationId === 'miyama_town')).toBe(false);

    // Restore roundtrip while S1 is actively placed on field -> boardLocationId, mana tax, and movement lock all survive
    const restoredPlaced = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    expect(restoredPlaced.state.abilityRuntime!.cardState['p1-servant.ozymandias.skill.sc-ozymandias-1']).toMatchObject({ active: true, boardLocationId: 'miyama_town' });
    expect(rules.cardManaCost(restoredPlaced.state, 'p2-spec4')).toBe(7);
    expect(rules.cardManaCost(restoredPlaced.state, 'p2-np10')).toBe(12);
    expect(rules.getLegalActions(restoredPlaced.state, 'p3').some(a => a.type === 'normal_move' && a.locationId === 'miyama_town')).toBe(false);

    // Controller moves to recon -> movement lock lifts (p3 can enter miyama_town), while aura stays anchored at miyama_town
    state.players[0]!.locationId = 'recon';
    state.round.prioritySeat = 3;
    expect(rules.getLegalActions(state, 'p3').some(a => a.type === 'normal_move' && a.locationId === 'miyama_town')).toBe(true);
    expect(rules.cardManaCost(state, 'p2-spec4')).toBe(7);
    expect(rules.cardManaCost(state, 'p2-np10')).toBe(12);
  });

  it('allows placing S1 at non-battlefield (magic_workshop) without applying battlefield mana tax, locking opponent exit while allowing controller exit', () => {
    const { session, state } = setup('magic_workshop');
    state.players[1]!.locationId = 'magic_workshop';
    const place = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'p1-servant.ozymandias.skill.sc-ozymandias-1',
      abilityId: placeAbilityId,
    });
    expect(place.ok, JSON.stringify(place.rejection)).toBe(true);
    expect(state.abilityRuntime!.cardState['p1-servant.ozymandias.skill.sc-ozymandias-1']?.boardLocationId).toBe('magic_workshop');
    // Not a battlefield -> opponents_at_same_battlefield tax does not apply
    expect(rules.cardManaCost(state, 'p2-spec4')).toBe(4);
    // Movement lock blocks opponent leaving magic_workshop, but allows controller (p1) to leave!
    state.modeState = { actionTurns: { round: 1, byPlayer: {} } };
    state.round.prioritySeat = 2;
    expect(rules.getLegalActions(state, 'p2').filter(a => a.type === 'normal_move')).toEqual([]);
    state.round.prioritySeat = 1;
    expect(rules.getLegalActions(state, 'p1').some(a => a.type === 'normal_move')).toBe(true);
  });

  it('allows S3 additionalPlay alongside 2 regular attacks when S1 is at another location, returns S1 to skill after battle, and passes restore', () => {
    const session=createPostOpeningSession({seed:20261126,preserveRosterOrder:true,humanPlayerIds:humans,
      startingServantIds:['servant.ozymandias',...referenceSevenServants.slice(1)]});
    const state=session.state;
    Object.assign(state.round,{activePhase:'action',prioritySeat:1,startingSeat:1});
    state.eventPlacements=[];state.currentSituationModifiers=[];
    for(const p of state.players){p.locationId=p.id==='p1'?'miyama_town':'magic_workshop';p.mana=12;p.vp=20;}
    rules.initializeActionTurns(state);
    const templeId=state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===ozyS1Id)!.instanceId;
    const cannonId=state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===ozyS3Id)!.instanceId;
    dispatch(session,'p1',{type:'skip_normal_move'});
    dispatch(session,'p1',{type:'activate_ability',cardInstanceId:templeId,abilityId:placeAbilityId});
    state.players[0]!.locationId='shinto';

    for(let i=0;i<2;i++){
      const basic=session.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand')&&!!a.faceDown===!!i);
      expect(basic).toBeDefined();dispatch(session,'p1',basic!);
    }
    dispatch(session,'p1',{type:'stage_attack_card',cardInstanceId:cannonId});
    dispatch(session,'p1',{type:'confirm_staged_attack'});
    expect(state.cards.find(c => c.instanceId === cannonId)?.zone).toBe('attack_area');
    expect(state.abilityRuntime!.cardState[cannonId]?.active).toBe(true);

    state.round.activePhase='battle';
    (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    expect(state.cards.find(c => c.instanceId === templeId)?.zone).toBe('skill');
    expect(state.abilityRuntime!.cardState[templeId]?.active).toBe(false);
    expect(state.abilityRuntime!.cardState[templeId]?.boardLocationId).toBeUndefined();

    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    expect(restored.state.cards.find(c => c.instanceId === templeId)?.zone).toBe('skill');
  });

  it('closes S3 immediately when played alone without S1 placed at another location (both unplaced and same-location)', () => {
    // Case A: S1 not placed at all (S3 can still be played alone, unlike append_only, then closes itself)
    const unplaced = setup('shinto');
    rules.playAbilityCardBatch(unplaced.state, 'p1', [{ cardInstanceId: 'ozy-s3' }]);
    expect(unplaced.state.cards.find(c => c.instanceId === 'ozy-s3')?.zone).toBe('skill');
    expect(unplaced.state.abilityRuntime!.cardState['ozy-s3']?.active).toBe(false);

    // Case B: S1 placed at the SAME location as p1 -> not "another location" -> closes S3
    const sameLoc = setup('miyama_town');
    expect(sameLoc.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-servant.ozymandias.skill.sc-ozymandias-1', abilityId: placeAbilityId }).ok).toBe(true);
    rules.playAbilityCardBatch(sameLoc.state, 'p1', [{ cardInstanceId: 'ozy-s3' }]);
    expect(sameLoc.state.cards.find(c => c.instanceId === 'ozy-s3')?.zone).toBe('skill');
    expect(sameLoc.state.abilityRuntime!.cardState['ozy-s3']?.active).toBe(false);
  });

  it('supports additionalPlay: true cleanly in real MatchSession action turns (2+S3, 1+S3, 1 alone, 0+S3 solo, and does not unlock append_only)', () => {
    // 1) 2 ordinary attacks + S3 staged & confirmed in a real action turn
    const s2 = setup('miyama_town');
    expect(s2.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-servant.ozymandias.skill.sc-ozymandias-1', abilityId: placeAbilityId }).ok).toBe(true);
    s2.state.players[0]!.locationId = 'shinto';
    s2.state.modeState = { actionTurns: { round: 1, byPlayer: { p1: { movement: 'moved', regularPlay: 'pending' } } } };
    expect(s2.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-atk-1' }).ok).toBe(true);
    expect(s2.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-atk-2' }).ok).toBe(true);
    expect(s2.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'ozy-s3' }).ok).toBe(true);
    const confirm2 = s2.session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' });
    expect(confirm2.ok, JSON.stringify(confirm2.rejection)).toBe(true);
    expect(s2.state.abilityRuntime!.cardState['ozy-s3']?.active).toBe(true);

    // 2) 1 ordinary attack + S3: both [atk1, ozy-s3] staged AND [atk1] alone succeed (no deadlock!)
    const s1a = setup('miyama_town');
    expect(s1a.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-servant.ozymandias.skill.sc-ozymandias-1', abilityId: placeAbilityId }).ok).toBe(true);
    s1a.state.players[0]!.locationId = 'shinto';
    s1a.state.cards = s1a.state.cards.filter(c => c.instanceId !== 'p1-atk-2');
    s1a.state.modeState = { actionTurns: { round: 1, byPlayer: { p1: { movement: 'moved', regularPlay: 'pending' } } } };
    expect(s1a.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-atk-1' }).ok).toBe(true);
    expect(s1a.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'ozy-s3' }).ok).toBe(true);
    expect(s1a.session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).ok).toBe(true);

    const s1b = setup('miyama_town');
    expect(s1b.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-servant.ozymandias.skill.sc-ozymandias-1', abilityId: placeAbilityId }).ok).toBe(true);
    s1b.state.players[0]!.locationId = 'shinto';
    s1b.state.cards = s1b.state.cards.filter(c => c.instanceId !== 'p1-atk-2');
    s1b.state.modeState = { actionTurns: { round: 1, byPlayer: { p1: { movement: 'moved', regularPlay: 'pending' } } } };
    expect(s1b.session.dispatchPlayerAction('p1', { type: 'play_card', cardInstanceId: 'p1-atk-1' }).ok).toBe(true);

    // 3) 0 ordinary attacks + S3 played alone via play_card in a real action turn
    const s0 = setup('miyama_town');
    expect(s0.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-servant.ozymandias.skill.sc-ozymandias-1', abilityId: placeAbilityId }).ok).toBe(true);
    s0.state.players[0]!.locationId = 'shinto';
    s0.state.cards = s0.state.cards.filter(c => c.instanceId !== 'p1-atk-1' && c.instanceId !== 'p1-atk-2');
    s0.state.modeState = { actionTurns: { round: 1, byPlayer: { p1: { movement: 'moved', regularPlay: 'pending' } } } };
    const solo = s0.session.dispatchPlayerAction('p1', { type: 'play_card', cardInstanceId: 'ozy-s3' });
    expect(solo.ok, JSON.stringify(solo.rejection)).toBe(true);
    expect(s0.state.abilityRuntime!.cardState['ozy-s3']?.active).toBe(true);

    // 4) Staging S3 alone does NOT unlock an append_only_rule card
    const sAppend = setup('miyama_town');
    expect(sAppend.session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-servant.ozymandias.skill.sc-ozymandias-1', abilityId: placeAbilityId }).ok).toBe(true);
    sAppend.state.players[0]!.locationId = 'shinto';
    sAppend.state.cards = sAppend.state.cards.filter(c => c.instanceId !== 'p1-atk-1' && c.instanceId !== 'p1-atk-2');
    sAppend.state.cards.push({
      instanceId: 'p1-append-only',
      definitionId: 'fixture.append.only',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'skill',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
    });
    sAppend.state.modeState = { actionTurns: { round: 1, byPlayer: { p1: { movement: 'moved', regularPlay: 'pending' } } } };
    expect(sAppend.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'ozy-s3' }).ok).toBe(true);
    expect(sAppend.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-append-only' }).ok).toBe(false);
  });
});
