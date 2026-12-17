import contentLibrary from '../../../../../data/generated/fd-playtest-v1.content-library.json';
import { fdRealAssetManifest } from '../../state/fd-asset-manifest';
import { resolvePrintedAttackFace } from '../../state/fd-asset-registry';
import type {
  V3LocationView,
  V3ProjectedCard,
  V3ScenarioId,
  V3SeatView,
  V3SkillCardView,
  V3TableViewModel,
  V3TimelineEntry,
} from './v3-contracts';

const VIEWER_ID = 'p1';

type MainlineRuleCard = {
  id: string;
  name: string;
  printedText?: string;
  cardFace?: {
    cost?: unknown;
    basePower?: unknown;
    typeLabel?: string;
    attributes?: string[];
  };
  abilities?: Array<{ printedClause?: string }>;
};

const MAINLINE_CARDS = (
  contentLibrary as unknown as { rules: { cards: Record<string, MainlineRuleCard> } }
).rules.cards;

function readPrintedScalar(value: unknown): number | string | undefined {
  if (typeof value === 'number' || typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    const expr = (value as { printedExpression?: unknown }).printedExpression;
    if (typeof expr === 'number' || typeof expr === 'string') return expr;
  }
  return undefined;
}

function readMainlineCardMeta(definitionId: string, fallback: {
  name: string;
  cost?: number | string;
  power?: number | string;
  attribute?: string;
  rulesSummaryZh: string;
}) {
  const card = MAINLINE_CARDS[definitionId];
  if (!card) return fallback;
  const clauses = (card.abilities ?? [])
    .map((a) => a.printedClause)
    .filter((s): s is string => Boolean(s))
    .join('\n');
  return {
    name: card.name,
    cost: readPrintedScalar(card.cardFace?.cost) ?? fallback.cost,
    power: readPrintedScalar(card.cardFace?.basePower) ?? fallback.power,
    attribute: card.cardFace?.typeLabel ?? card.cardFace?.attributes?.[0] ?? fallback.attribute,
    rulesSummaryZh: clauses || card.printedText || fallback.rulesSummaryZh,
  };
}

function basicCard(
  instanceId: string,
  definitionId: string,
  ownerPlayerId: string,
  zone: V3ProjectedCard['zone'],
  opts: {
    boardLocationId?: string;
    publiclyVisible?: boolean;
    faceDown?: boolean;
  } = {},
): V3ProjectedCard {
  const face = resolvePrintedAttackFace(definitionId);
  const faceDown = Boolean(opts.faceDown);
  const isOpponentHidden = faceDown && ownerPlayerId !== VIEWER_ID;
  if (isOpponentHidden) {
    return {
      instanceId,
      ownerPlayerId,
      controllerPlayerId: ownerPlayerId,
      zone,
      boardLocationId: opts.boardLocationId,
      publiclyVisible: false,
      faceDown: true,
      dataSource: 'PROTOTYPE_FIXTURE',
    };
  }
  return {
    instanceId,
    definitionId,
    ownerPlayerId,
    controllerPlayerId: ownerPlayerId,
    zone,
    boardLocationId: opts.boardLocationId,
    publiclyVisible: opts.publiclyVisible ?? zone === 'attack_area',
    faceDown,
    name: face?.name ?? definitionId,
    imageUrl: face?.imageUrl,
    cost: face?.cost ?? 0,
    power: face?.power,
    attribute: face?.attribute,
    rulesSummaryZh: face ? `${face.isBasic ? '基础攻击' : '攻击牌'} · ${face.attribute}属性 · 基本威力 ${face.power}` : '基础攻击牌。',
    dataSource: 'PROTOTYPE_FIXTURE',
  };
}

function namedCard(
  instanceId: string,
  definitionId: string,
  ownerPlayerId: string,
  zone: V3ProjectedCard['zone'],
  meta: {
    name: string;
    imageUrl: string;
    cost?: number | string;
    power?: number | string;
    attribute?: string;
    rulesSummaryZh: string;
    boardLocationId?: string;
    publiclyVisible?: boolean;
    faceDown?: boolean;
  },
): V3ProjectedCard {
  const faceDown = Boolean(meta.faceDown);
  if (faceDown && ownerPlayerId !== VIEWER_ID) {
    return {
      instanceId,
      ownerPlayerId,
      controllerPlayerId: ownerPlayerId,
      zone,
      boardLocationId: meta.boardLocationId,
      publiclyVisible: false,
      faceDown: true,
      dataSource: 'PROTOTYPE_FIXTURE',
    };
  }
  return {
    instanceId,
    definitionId,
    ownerPlayerId,
    controllerPlayerId: ownerPlayerId,
    zone,
    boardLocationId: meta.boardLocationId,
    publiclyVisible: meta.publiclyVisible ?? zone === 'attack_area',
    faceDown,
    name: meta.name,
    imageUrl: meta.imageUrl,
    cost: meta.cost,
    power: meta.power,
    attribute: meta.attribute,
    rulesSummaryZh: meta.rulesSummaryZh,
    dataSource: 'PROTOTYPE_FIXTURE',
  };
}

const ACTIVE_SITUATION_CARD: V3ProjectedCard = {
  instanceId: 'sit-perfect-flow',
  definitionId: 'situation.perfect_flow',
  ownerPlayerId: 'system',
  controllerPlayerId: 'system',
  zone: 'situation',
  publiclyVisible: true,
  faceDown: false,
  name: '魔力涌流 · 灵脉扭曲',
  imageUrl: '/assets/fd/cards/perfect-flow.png',
  rulesSummaryZh: '本回合所有玩家获得 +4 魔力。战场上每名玩家激活的魔术攻击额外 +1 威力。',
  dataSource: 'PROTOTYPE_FIXTURE',
};

const SELF_HAND: V3ProjectedCard[] = [
  {
    ...basicCard('hand-p1-str4', 'basic.strength.4', VIEWER_ID, 'hand', { publiclyVisible: false }),
    abilityMeta: {
      kind: 'none',
      label: '无阶段能力',
      effectSummary: '基础力量攻击，无额外阶段能力。',
    },
  },
  {
    ...basicCard('hand-p1-mag5', 'basic.magecraft.5', VIEWER_ID, 'hand', { publiclyVisible: false }),
    abilityMeta: {
      kind: 'optional_no_target',
      label: '魔力共振（+2 威）',
      effectSummary: '可选阶段能力：顺应本回合「魔力涌流」局势，为本张魔术攻击追加 +2 预计威力。',
      knownPowerDelta: 2,
    },
  },
  {
    ...namedCard('hand-p1-luck', 'basic.luck', VIEWER_ID, 'hand', {
      ...readMainlineCardMeta('basic.luck', {
        name: '幸运',
        cost: 0,
        power: 4,
        attribute: '特殊',
        rulesSummaryZh: '战斗阶段：无视本次败北效果。',
      }),
      imageUrl: '/assets/fd/real/basic-attacks/basic-luck.png',
      publiclyVisible: false,
    }),
    abilityMeta: {
      kind: 'auto_trigger',
      label: '无视本次败北效果（残留）',
      effectSummary: '主线规则：战斗阶段无视本次败北效果，无需手动弹窗确认。',
      hasPendingEffect: true,
    },
  },
];

const SELF_SKILLS: V3SkillCardView[] = [
  {
    card: {
      ...namedCard('skill-p1-1', 'servant.drake.skill.sc-drake-1', VIEWER_ID, 'skill', {
        ...readMainlineCardMeta('servant.drake.skill.sc-drake-1', {
          name: '骑乘',
          cost: 3,
          power: 0,
          attribute: '特殊',
          rulesSummaryZh: '打出时：若此牌与一张基础攻击一同打出，抽一张牌。\n坐骑召唤-行动阶段：打出至多3张基本威力为3或更低的手牌。',
        }),
        imageUrl: fdRealAssetManifest.cards['servant.drake.skill.sc-drake-1'],
        publiclyVisible: false,
      }),
      abilityMeta: {
        kind: 'optional_no_target',
        label: '坐骑召唤（行动阶段）',
        effectSummary: '主线模板：行动阶段打出至多3张基本威力为3或更低的手牌；与基础攻击同打时抽1张牌。',
        hasPendingEffect: true,
      },
    },
    actionState: 'playable_full',
    canPlayAsCard: true,
    canTriggerPhaseAbility: true,
    phaseAbilityLabel: '坐骑召唤',
  },
  {
    card: {
      ...namedCard('skill-p1-2', 'servant.drake.skill.sc-drake-2', VIEWER_ID, 'skill', {
        ...readMainlineCardMeta('servant.drake.skill.sc-drake-2', {
          name: '黄金鹿与暴风夜',
          cost: 7,
          power: 13,
          attribute: '宝具',
          rulesSummaryZh: '【真名解放】\n战斗阶段：如果无人与你对战，获得你所处战场上的所有事件牌的战果并弃置它们。如果你在侦察，立刻获得2点战果。无视花费移动至任一地点。',
        }),
        imageUrl: fdRealAssetManifest.cards['servant.drake.skill.sc-drake-2'],
        publiclyVisible: false,
      }),
      abilityMeta: {
        kind: 'optional_targeted',
        label: '无视花费移动至任一地点',
        effectSummary: '主线模板：战斗阶段无人对战时夺取当前战场事件战果（侦察+2战果），并无视花费移动至指定地点。',
        knownPowerDelta: 2,
        hasPendingEffect: true,
        legalTargetLocationIds: ['miyama_town', 'shinto', 'moon_holy_grail'],
      },
    },
    actionState: 'playable_full',
    canPlayAsCard: true,
    canTriggerPhaseAbility: true,
    phaseAbilityLabel: '黄金鹿与暴风夜',
  },
  {
    card: {
      ...namedCard('skill-p1-3', 'servant.drake.skill.sc-drake-3', VIEWER_ID, 'skill', {
        ...readMainlineCardMeta('servant.drake.skill.sc-drake-3', {
          name: '暴风雨的航海家',
          cost: 2,
          power: 'X',
          attribute: '特殊',
          rulesSummaryZh: '【真名解放】\nX为你本回合移动距离的4倍。\n被动：你的【急行】可以反向移动。\n劫掠-战斗阶段：本回合每经过或停留一个战场获得1战果。',
        }),
        imageUrl: fdRealAssetManifest.cards['servant.drake.skill.sc-drake-3'],
        publiclyVisible: false,
      }),
      abilityMeta: {
        kind: 'optional_no_target',
        label: '劫掠（战斗阶段）',
        effectSummary: '主线模板：X为本回合移动距离×4；战斗阶段本回合每经过或停留一个战场获得1战果。',
        hasPendingEffect: true,
      },
    },
    actionState: 'playable_full',
    canPlayAsCard: true,
    canTriggerPhaseAbility: true,
    phaseAbilityLabel: '劫掠',
  },
];

const EVENT_BLOODY_SUNSET: V3ProjectedCard = {
  instanceId: 'ev-bloody-sunset',
  definitionId: 'event.waxing_moon_ritual.bloody_sunset',
  ownerPlayerId: 'system',
  controllerPlayerId: 'system',
  zone: 'event',
  boardLocationId: 'miyama_town',
  publiclyVisible: true,
  faceDown: false,
  name: '血色残阳',
  imageUrl: fdRealAssetManifest.cards['event.waxing_moon_ritual.bloody_sunset'],
  rulesSummaryZh: '明置事件 · 战果 +2 战果。本战场合计威力结算时，所有力量攻击额外 +1 威力。',
  dataSource: 'PROTOTYPE_FIXTURE',
};

const EVENT_DARK_CURRENT: V3ProjectedCard = {
  instanceId: 'ev-dark-current',
  definitionId: 'event.waxing_moon_ritual.dark_current',
  ownerPlayerId: 'system',
  controllerPlayerId: 'system',
  zone: 'event',
  boardLocationId: 'shinto',
  publiclyVisible: true,
  faceDown: false,
  name: '暗流',
  imageUrl: fdRealAssetManifest.cards['event.waxing_moon_ritual.dark_current'],
  rulesSummaryZh: '新都事件 · 战果 +2 战果。行动阶段开始时展示，魔术攻击消耗 -1。',
  dataSource: 'PROTOTYPE_FIXTURE',
};

const EVENT_WAXING_RITUAL: V3ProjectedCard = {
  instanceId: 'ev-waxing-ritual',
  definitionId: 'event.waxing_moon_ritual.ritual',
  ownerPlayerId: 'system',
  controllerPlayerId: 'system',
  zone: 'event',
  boardLocationId: 'shinto',
  publiclyVisible: true,
  faceDown: false,
  name: '盈月之仪',
  imageUrl: fdRealAssetManifest.cards['event.waxing_moon_ritual.ritual'],
  rulesSummaryZh: '局势追加事件 · 战果 +1 战果。本战场存在 3 名及以上参战者时，胜者额外回复 2 魔力。',
  dataSource: 'PROTOTYPE_FIXTURE',
};

const EVENT_CORE_INTRUSION: V3ProjectedCard = {
  instanceId: 'ev-core-intrusion',
  definitionId: 'event.moon_holy_grail.core_intrusion',
  ownerPlayerId: 'system',
  controllerPlayerId: 'system',
  zone: 'event',
  boardLocationId: 'moon_holy_grail',
  publiclyVisible: true,
  faceDown: false,
  name: '核心骇入',
  imageUrl: '/assets/fd/cards/moon-cancer.png',
  rulesSummaryZh: '月之圣杯专属事件 · 战果 +2 战果。无常规移动连线，仅可通过部署、令咒或直接移动效果进出。',
  dataSource: 'PROTOTYPE_FIXTURE',
};

export function buildV3PrototypeViewModel(scenarioId: V3ScenarioId): V3TableViewModel {
  const isMoonActive = scenarioId === 'moon-cell-5';
  const isSevenMelee = scenarioId === 'seven-melee-shinto';

  const locationsByPlayer: Record<string, string> = isSevenMelee
    ? {
        p1: 'shinto',
        p2: 'shinto',
        p3: 'shinto',
        p4: 'shinto',
        p5: 'shinto',
        p6: 'shinto',
        p7: 'shinto',
      }
    : isMoonActive
      ? {
          p1: 'shinto',
          p2: 'shinto',
          p3: 'shinto',
          p4: 'moon_holy_grail',
          p5: 'moon_holy_grail',
          p6: 'shinto',
          p7: 'recon',
        }
      : {
          p1: 'shinto',
          p2: 'shinto',
          p3: 'shinto',
          p4: 'magic_workshop',
          p5: 'miyama_town',
          p6: 'magic_workshop',
          p7: 'recon',
        };

  const seats: V3SeatView[] = [
    {
      id: 'p1',
      seat: 1,
      displayName: '你',
      isSelf: true,
      isPriority: true,
      masterName: '奥尔加玛丽',
      masterImageUrl: fdRealAssetManifest.entities['master.olga-marie'],
      servantRevealed: true,
      servantName: '弗朗西斯·德雷克',
      servantImageUrl: fdRealAssetManifest.entities['servant.drake'],
      vp: 6,
      mana: 8,
      maxMana: 12,
      commandSpellsRemaining: 3,
      commandSpellsMax: 3,
      handCount: SELF_HAND.length,
      deckCount: 7,
      discardCount: 2,
      locationId: locationsByPlayer.p1,
      eliminated: false,
      battleState: {
        playerId: 'p1',
        isBattleParticipant: true,
        totalPower: 14,
        battleDefeated: false,
        eligibleForWin: true,
        terrainBonus: 3,
      },
      dataSource: 'PROTOTYPE_FIXTURE',
    },
    {
      id: 'p2',
      seat: 2,
      displayName: '肯尼斯',
      isSelf: false,
      isPriority: false,
      masterName: '肯尼斯',
      masterImageUrl: fdRealAssetManifest.entities['master.kayneth'],
      servantRevealed: false,
      vp: 5,
      mana: 6,
      maxMana: 12,
      commandSpellsRemaining: 3,
      commandSpellsMax: 3,
      handCount: 2,
      deckCount: 8,
      discardCount: 2,
      locationId: locationsByPlayer.p2,
      eliminated: false,
      battleState: {
        playerId: 'p2',
        isBattleParticipant: true,
        totalPower: 12,
        battleDefeated: false,
        eligibleForWin: true,
        terrainBonus: 1,
      },
      dataSource: 'PROTOTYPE_FIXTURE',
    },
    {
      id: 'p3',
      seat: 3,
      displayName: '卫宫切嗣',
      isSelf: false,
      isPriority: false,
      masterName: '卫宫切嗣',
      masterImageUrl: fdRealAssetManifest.entities['master.kiritsugu'],
      servantRevealed: true,
      servantName: '黑化阿尔托莉雅',
      servantImageUrl: fdRealAssetManifest.entities['servant.artoria-alt'],
      vp: 7,
      mana: 4,
      maxMana: 12,
      commandSpellsRemaining: 2,
      commandSpellsMax: 3,
      handCount: 1,
      deckCount: 7,
      discardCount: 4,
      locationId: locationsByPlayer.p3,
      eliminated: false,
      battleState: {
        playerId: 'p3',
        isBattleParticipant: true,
        // V3.1.1 FIX-01: Defeated player STILL calculates full power (15) and remains a participant.
        totalPower: 15,
        battleDefeated: true,
        eligibleForWin: false,
      },
      dataSource: 'PROTOTYPE_FIXTURE',
    },
    {
      id: 'p4',
      seat: 4,
      displayName: '爱丽丝菲尔',
      isSelf: false,
      isPriority: false,
      masterName: '爱丽丝菲尔',
      masterImageUrl: fdRealAssetManifest.entities['master.irisviel'],
      servantRevealed: false,
      vp: 4,
      mana: 9,
      maxMana: 12,
      commandSpellsRemaining: 3,
      commandSpellsMax: 3,
      handCount: 3,
      deckCount: 8,
      discardCount: 1,
      locationId: locationsByPlayer.p4,
      eliminated: false,
      battleState:
        locationsByPlayer.p4 === 'shinto' || locationsByPlayer.p4 === 'moon_holy_grail'
          ? {
              playerId: 'p4',
              isBattleParticipant: true,
              totalPower: 10,
              battleDefeated: false,
              eligibleForWin: true,
            }
          : undefined,
      dataSource: 'PROTOTYPE_FIXTURE',
    },
    {
      id: 'p5',
      seat: 5,
      displayName: '久宇舞弥',
      isSelf: false,
      isPriority: false,
      masterName: '久宇舞弥',
      masterImageUrl: fdRealAssetManifest.entities['master.maiya'],
      servantRevealed: true,
      servantName: '巴御前',
      servantImageUrl: fdRealAssetManifest.entities['servant.tomoe'],
      vp: 5,
      mana: 5,
      maxMana: 12,
      commandSpellsRemaining: 2,
      commandSpellsMax: 3,
      handCount: 2,
      deckCount: 7,
      discardCount: 3,
      locationId: locationsByPlayer.p5,
      eliminated: false,
      battleState:
        locationsByPlayer.p5 === 'shinto' || locationsByPlayer.p5 === 'moon_holy_grail'
          ? {
              playerId: 'p5',
              isBattleParticipant: true,
              totalPower: 11,
              battleDefeated: false,
              eligibleForWin: true,
            }
          : {
              playerId: 'p5',
              isBattleParticipant: false,
              totalPower: 7,
              battleDefeated: false,
              eligibleForWin: true,
            },
      dataSource: 'PROTOTYPE_FIXTURE',
    },
    {
      id: 'p6',
      seat: 6,
      displayName: '间桐慎二',
      isSelf: false,
      isPriority: false,
      masterName: '间桐慎二',
      masterImageUrl: fdRealAssetManifest.entities['master.shinji'],
      servantRevealed: false,
      vp: 3,
      mana: 6,
      maxMana: 12,
      commandSpellsRemaining: 3,
      commandSpellsMax: 3,
      handCount: 2,
      deckCount: 9,
      discardCount: 1,
      locationId: locationsByPlayer.p6,
      eliminated: false,
      battleState:
        locationsByPlayer.p6 === 'shinto'
          ? {
              playerId: 'p6',
              isBattleParticipant: true,
              totalPower: 8,
              battleDefeated: false,
              eligibleForWin: true,
            }
          : undefined,
      dataSource: 'PROTOTYPE_FIXTURE',
    },
    {
      id: 'p7',
      seat: 7,
      displayName: '卧颜门司',
      isSelf: false,
      isPriority: false,
      masterName: '卧颜门司',
      masterImageUrl: fdRealAssetManifest.entities['master.gatou'],
      servantRevealed: false,
      vp: 4,
      mana: 3,
      maxMana: 12,
      commandSpellsRemaining: 1,
      commandSpellsMax: 3,
      handCount: 2,
      deckCount: 8,
      discardCount: 2,
      locationId: locationsByPlayer.p7,
      eliminated: false,
      battleState:
        locationsByPlayer.p7 === 'shinto'
          ? {
              playerId: 'p7',
              isBattleParticipant: true,
              totalPower: 9,
              battleDefeated: false,
              eligibleForWin: true,
            }
          : undefined,
      dataSource: 'PROTOTYPE_FIXTURE',
    },
  ];

  // Unified PublicCardDisplay dataset covering ALL players including current viewer (p1)
  const publicCardsByPlayer: Record<string, V3ProjectedCard[]> = {
    p1: [
      namedCard('atk-p1-1', 'servant.drake.skill.sc-drake-1', 'p1', 'attack_area', {
        name: '黄金鹿与暴风夜',
        imageUrl: fdRealAssetManifest.cards['servant.drake.skill.sc-drake-1'],
        cost: 7,
        power: 13,
        attribute: '宝具',
        rulesSummaryZh: '已公开激活 · 从者宝具攻击，基本威力 13。',
        boardLocationId: locationsByPlayer.p1,
        publiclyVisible: true,
      }),
      basicCard('atk-p1-2', 'basic.agility.2', 'p1', 'attack_area', {
        boardLocationId: locationsByPlayer.p1,
        publiclyVisible: false,
        // Self face-down card: viewer sees own face + "暗置·仅己见", opponents would see card back
        faceDown: true,
      }),
    ],
    p2: [
      namedCard('atk-p2-1', 'master.kayneth.deck.volumen-hydrargyrum', 'p2', 'attack_area', {
        name: '月灵髓液',
        imageUrl: fdRealAssetManifest.cards['master.kayneth.deck.volumen-hydrargyrum'],
        cost: 2,
        power: 5,
        attribute: '魔术',
        rulesSummaryZh: '肯尼斯专属礼装攻击 · 已明置公开。',
        boardLocationId: locationsByPlayer.p2,
        publiclyVisible: true,
      }),
      // V3.1.1 FIX-02: Opponent face-down card has opaque id and NO definitionId/name/art
      basicCard('hidden-field-202', 'basic.strength.3', 'p2', 'attack_area', {
        boardLocationId: locationsByPlayer.p2,
        publiclyVisible: false,
        faceDown: true,
      }),
    ],
    p3: [
      namedCard('atk-p3-1', 'master.kiritsugu.deck.origin-bullet', 'p3', 'attack_area', {
        name: '起源弹',
        imageUrl: fdRealAssetManifest.cards['master.kiritsugu.deck.origin-bullet'],
        cost: 2,
        power: 6,
        attribute: '特殊',
        rulesSummaryZh: '卫宫切嗣专属攻击 · 对魔术攻击造成反制压力。',
        boardLocationId: locationsByPlayer.p3,
        publiclyVisible: true,
      }),
      namedCard('atk-p3-2', 'servant.artoria-alt.skill.sc-artoria-alt-1', 'p3', 'attack_area', {
        name: '誓约胜利之剑（黑）',
        imageUrl: fdRealAssetManifest.cards['servant.artoria-alt.skill.sc-artoria-alt-1'],
        cost: 6,
        power: 9,
        attribute: '宝具',
        rulesSummaryZh: '已激活宝具攻击 · 虽处于本回合败北态，威力仍正常计入合计威力 15。',
        boardLocationId: locationsByPlayer.p3,
        publiclyVisible: true,
      }),
    ],
    p4: [
      basicCard('atk-p4-1', 'basic.magecraft.5', 'p4', 'attack_area', {
        boardLocationId: locationsByPlayer.p4,
        publiclyVisible: true,
      }),
      basicCard('atk-p4-2', 'basic.magecraft.4', 'p4', 'attack_area', {
        boardLocationId: locationsByPlayer.p4,
        publiclyVisible: true,
      }),
    ],
    p5: [
      namedCard('atk-p5-1', 'master.maiya.deck.support-shot', 'p5', 'attack_area', {
        name: '援护射击',
        imageUrl: fdRealAssetManifest.cards['master.maiya.deck.support-shot'],
        cost: 1,
        power: 4,
        attribute: '敏捷',
        rulesSummaryZh: '久宇舞弥专属支援攻击 · 已公开。',
        boardLocationId: locationsByPlayer.p5,
        publiclyVisible: true,
      }),
      basicCard('hidden-field-502', 'basic.agility.4', 'p5', 'attack_area', {
        boardLocationId: locationsByPlayer.p5,
        publiclyVisible: false,
        faceDown: true,
      }),
    ],
    p6: [
      namedCard('atk-p6-1', 'master.shinji.skill.false-attendant-book', 'p6', 'attack_area', {
        name: '伪臣之书',
        imageUrl: fdRealAssetManifest.cards['master.shinji.skill.false-attendant-book'],
        cost: 1,
        power: 3,
        attribute: '魔术',
        rulesSummaryZh: '间桐慎二专属攻击 · 已公开。',
        boardLocationId: locationsByPlayer.p6,
        publiclyVisible: true,
      }),
      basicCard('atk-p6-2', 'basic.strength.5', 'p6', 'attack_area', {
        boardLocationId: locationsByPlayer.p6,
        publiclyVisible: true,
      }),
    ],
    p7: [
      namedCard('atk-p7-1', 'servant.kintoki.skill.sc-kintoki-1', 'p7', 'attack_area', {
        name: '黄金冲击',
        imageUrl: fdRealAssetManifest.cards['servant.kintoki.skill.sc-kintoki-1'],
        cost: 3,
        power: 5,
        attribute: '力量',
        rulesSummaryZh: '坂田金时高爆发力量攻击 · 已公开。',
        boardLocationId: locationsByPlayer.p7,
        publiclyVisible: true,
      }),
      basicCard('atk-p7-2', 'basic.strength.4', 'p7', 'attack_area', {
        boardLocationId: locationsByPlayer.p7,
        publiclyVisible: true,
      }),
    ],
  };

  const residentsOf = (locId: string) =>
    seats.filter((seat) => seat.locationId === locId).map((seat) => seat.id);

  const groundLocations: V3LocationView[] = [
    {
      id: 'magic_workshop',
      name: '魔术工房',
      subtitleEn: 'WORKSHOP',
      isBattlefield: false,
      isSatelliteDomain: false,
      // Non-battlefield NEVER lights up as an engaged battle even with multiple residents (§9.2)
      isEngagedBattle: false,
      imageUrl: '/assets/fd/locations/workshop.png',
      capacityMax: 4,
      workshopManaSlots: [
        { bonus: 2, occupantId: residentsOf('magic_workshop')[0] ?? null },
        { bonus: 1, occupantId: residentsOf('magic_workshop')[1] ?? null },
        { bonus: 1, occupantId: null },
        { bonus: 1, occupantId: null },
      ],
      moveCostToNext: 1,
      residentIds: residentsOf('magic_workshop'),
      events: [],
      dataSource: 'PROTOTYPE_FIXTURE',
    },
    {
      id: 'miyama_town',
      name: '深山町',
      subtitleEn: 'MIYAMA TOWN',
      isBattlefield: true,
      isSatelliteDomain: false,
      isEngagedBattle: residentsOf('miyama_town').length >= 2,
      imageUrl: '/assets/fd/locations/miyama.png',
      capacityMax: null,
      terrainSlots: [
        { bonus: 3, occupantId: residentsOf('miyama_town')[0] ?? null },
        { bonus: 1, occupantId: null },
      ],
      contestVp: 2,
      moveCostToNext: 2,
      residentIds: residentsOf('miyama_town'),
      events: [
        {
          id: 'ev-slot-miyama-1',
          locationId: 'miyama_town',
          vpReward: 2,
          faceDown: false,
          card: EVENT_BLOODY_SUNSET,
        },
      ],
      dataSource: 'PROTOTYPE_FIXTURE',
    },
    {
      id: 'shinto',
      name: '新都',
      subtitleEn: 'SHINTO',
      isBattlefield: true,
      isSatelliteDomain: false,
      isEngagedBattle: residentsOf('shinto').length >= 2,
      imageUrl: '/assets/fd/locations/shinto.png',
      capacityMax: null,
      terrainSlots: [
        { bonus: 3, occupantId: 'p1' },
        { bonus: 1, occupantId: 'p2' },
      ],
      contestVp: 3,
      moveCostToNext: 2,
      residentIds: residentsOf('shinto'),
      events: [
        {
          id: 'ev-slot-shinto-1',
          locationId: 'shinto',
          vpReward: 2,
          faceDown: false,
          card: EVENT_DARK_CURRENT,
        },
        {
          id: 'ev-slot-shinto-2',
          locationId: 'shinto',
          vpReward: 1,
          faceDown: false,
          card: EVENT_WAXING_RITUAL,
        },
      ],
      dataSource: 'PROTOTYPE_FIXTURE',
    },
    {
      id: 'recon',
      name: '侦查',
      subtitleEn: 'RECON',
      isBattlefield: false,
      isSatelliteDomain: false,
      isEngagedBattle: false,
      imageUrl: '/assets/fd/locations/recon.png',
      capacityMax: 1,
      reconVp: 2,
      residentIds: residentsOf('recon'),
      events: [],
      dataSource: 'PROTOTYPE_FIXTURE',
    },
  ];

  const satelliteLocation: V3LocationView | null = isMoonActive
    ? {
        id: 'moon_holy_grail',
        name: '月之圣杯',
        subtitleEn: 'MOON CELL',
        isBattlefield: true,
        isSatelliteDomain: true,
        isEngagedBattle: residentsOf('moon_holy_grail').length >= 2,
        imageUrl: '/assets/fd/cards/moon-cancer.png',
        capacityMax: null,
        contestVp: 3,
        residentIds: residentsOf('moon_holy_grail'),
        events: [
          {
            id: 'ev-slot-moon-1',
            locationId: 'moon_holy_grail',
            vpReward: 2,
            faceDown: false,
            card: EVENT_CORE_INTRUSION,
          },
        ],
        dataSource: 'PROTOTYPE_FIXTURE',
      }
    : null;

  const timeline: V3TimelineEntry[] = [
    {
      stableEventId: 'evt-r4-01',
      round: 4,
      phaseLabel: '行动阶段',
      actorPlayerId: 'p1',
      actorName: '你（奥尔加玛丽）',
      actorAvatarUrl: fdRealAssetManifest.entities['master.olga-marie'],
      locationName: '新都',
      summary: '明置打出「黄金鹿与暴风夜」（威 13）并暗置 1 张牌',
      kind: 'play_public',
      card: publicCardsByPlayer.p1[0],
      dataSource: 'PROTOTYPE_FIXTURE',
    },
    {
      stableEventId: 'evt-r4-02',
      round: 4,
      phaseLabel: '行动阶段',
      actorPlayerId: 'p2',
      actorName: '肯尼斯',
      actorAvatarUrl: fdRealAssetManifest.entities['master.kayneth'],
      locationName: '新都',
      summary: '明置打出「月灵髓液」，并暗置打出 1 张攻击牌',
      kind: 'play_public',
      card: publicCardsByPlayer.p2[0],
      dataSource: 'PROTOTYPE_FIXTURE',
    },
    {
      stableEventId: 'evt-r4-03',
      round: 4,
      phaseLabel: '行动阶段',
      actorPlayerId: 'p2',
      actorName: '肯尼斯',
      actorAvatarUrl: fdRealAssetManifest.entities['master.kayneth'],
      locationName: '新都',
      summary: '暗置打出 1 张牌（受服务端投影隐藏保护）',
      kind: 'play_hidden',
      card: publicCardsByPlayer.p2[1],
      dataSource: 'PROTOTYPE_FIXTURE',
    },
    {
      stableEventId: 'evt-r4-04',
      round: 4,
      phaseLabel: '战斗阶段',
      actorPlayerId: 'p3',
      actorName: '卫宫切嗣',
      actorAvatarUrl: fdRealAssetManifest.entities['master.kiritsugu'],
      locationName: '新都',
      summary: '获得本回合【败北】（无胜者资格；仍参战，当前合计威力 15）',
      kind: 'battle_status',
      card: publicCardsByPlayer.p3[0],
      dataSource: 'PROTOTYPE_FIXTURE',
    },
    ...(isMoonActive
      ? [
          {
            stableEventId: 'evt-r4-05',
            round: 4,
            phaseLabel: '准备阶段',
            actorPlayerId: 'p4',
            actorName: '爱丽丝菲尔',
            actorAvatarUrl: fdRealAssetManifest.entities['master.irisviel'],
            locationName: '月之圣杯',
            summary: '异界卫星战区「月之圣杯」展开，专属事件「核心骇入」入场',
            kind: 'event' as const,
            card: EVENT_CORE_INTRUSION,
            dataSource: 'PROTOTYPE_FIXTURE' as const,
          },
        ]
      : []),
  ];

  const scenarioLabels: Record<V3ScenarioId, string> = {
    'standard-4': '常规四地',
    'moon-cell-5': '月杯激活 (4+1)',
    'seven-melee-shinto': '七人同地 · 新都混战',
  };

  return {
    scenarioId,
    scenarioLabel: scenarioLabels[scenarioId],
    viewerId: VIEWER_ID,
    round: 4,
    maxRounds: 11,
    phaseLabel: '战斗阶段',
    situationDeckCount: 6,
    activeSituation: {
      card: ACTIVE_SITUATION_CARD,
      manaRecovery: 4,
      shortTag: '全员 +4 魔力',
    },
    seats,
    groundLocations,
    satelliteLocation,
    publicCardsByPlayer,
    selfHand: SELF_HAND,
    selfSkills: SELF_SKILLS,
    timeline,
  };
}
