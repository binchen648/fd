import type { ClientRoomMessage } from '@fd/rules/match-room-protocol';
import type { MatchRoomProjection } from '@fd/rules/match-room';
import {
  TUTORIAL_EXCALIBUR_DEF_ID,
  TUTORIAL_HUMAN_PLAYER_ID,
  TUTORIAL_STRENGTH_DEF_IDS,
} from './tutorial-scenarios';

export type TutorialStepId =
  | '1.1_welcome'
  | '1.2_non_climax_situation'
  | '1.3_outpost_deploy'
  | '1.4_action_play_strength'
  | '1.5_action_end_turn'
  | '1.6_battle_power_and_vp'
  | 'intermission'
  | '2.1_climax_heavens_cup'
  | '2.2_climax_workshop_limit'
  | '2.3_climax_closed_locations'
  | '2.4_climax_miyama_events_deploy'
  | '2.5_climax_play_excalibur'
  | '2.6_victory_celebration';

export type TutorialSceneKind = 'scene1' | 'intermission' | 'scene2';

export interface TutorialStepDefinition {
  readonly id: TutorialStepId;
  readonly scene: TutorialSceneKind;
  readonly badge: string;
  readonly title: string;
  readonly desktopBody: string;
  readonly mobileBody: string;
  /** CSS selector(s) tried in order to anchor the spotlight cutout. Null = centered modal / compact dock. */
  readonly targetSelectors: readonly string[];
  /** Scroll target into view before measuring spotlight (useful for horizontal mobile hand/skill strips). */
  readonly scrollTargetIntoView?: boolean;
  /** True when the player advances this step by clicking the bubble's primary CTA (info/explanation step). */
  readonly manualNextLabel?: string;
  /** True when the spotlight should stay compact at the bottom (e.g. Step 2.6 Victory card). */
  readonly compactDock?: boolean;
}

export const TUTORIAL_STORAGE_BANNER_DISMISSED_KEY = 'fd.tutorial.banner.dismissed.v1';
export const TUTORIAL_STORAGE_COMPLETED_KEY = 'fd.tutorial.completed.v1';

export const TUTORIAL_STEPS: readonly TutorialStepDefinition[] = [
  {
    id: '1.1_welcome',
    scene: 'scene1',
    badge: '第一幕 · 第 1 天 (1/6)',
    title: '欢迎参加圣杯战争',
    desktopBody:
      '7 位御主将在 11 天内争夺战果，战果最高者捧杯（后期会有淘汰赛）。你现在操控【卫宫士郎 + 阿尔托莉雅（Saber）】。全程随时可以自由点击卡牌检视、查看情报与战报。',
    mobileBody:
      '7 位御主将在 11 天内争夺战果，战果最高者捧杯。你现在操控【卫宫士郎 + Saber】。全程随时可长按或点按钮检视卡牌、查看公开情报与战报。',
    targetSelectors: ['.v3-top-bar'],
    manualNextLabel: '开始第 1 天 →',
  },
  {
    id: '1.2_non_climax_situation',
    scene: 'scene1',
    badge: '第一幕 · 准备阶段 (2/6)',
    title: '认识非高潮局势牌：《怒不可遏》',
    desktopBody:
      '每回合都会翻开一张局势牌。第 1 天是非高潮局势【怒不可遏】：全员回复 +2 魔力（士郎初始 2 → 4 魔力），且「力量攻击」在深山町/新都获得威力 +2。你可以点击高亮的局势牌自由检视，准备就绪后进入前哨阶段。',
    mobileBody:
      '每回合都会翻开一张局势牌。第 1 天是非高潮局势【怒不可遏】：全员 +2 魔力，且「力量攻击」在深山町/新都威力 +2。点高亮局势牌可全屏检视印文，看清后点下方按钮进入前哨阶段。',
    targetSelectors: ['.v3-situation-card-btn'],
    manualNextLabel: '进入前哨阶段 →',
  },
  {
    id: '1.3_outpost_deploy',
    scene: 'scene1',
    badge: '第一幕 · 前哨阶段 (3/6)',
    title: '认识地点、事件牌与抢占地利',
    desktopBody:
      '通常开放四个地点（后期高潮会封锁或增开事件）：深山町翻开【正面事件牌】、新都放【暗置事件牌】（战斗翻开）。看深山町的正面事件【好似飞鸟】：本回合打出的力量攻击威力 +3（红放）且提供额外战果奖池！点击部署到「深山町」抢下【地利 +3】头座！',
    mobileBody:
      '深山町翻开【正面事件牌】、新都放【暗置事件牌】。本回合深山町的事件【好似飞鸟】让力量攻击威力 +3（红放）并附带战果奖池！点击「深山町」部署抢下【地利 +3】！',
    targetSelectors: [
      '[aria-label="真实地点 深山町"] .v3-wb-btn.is-primary',
      '[aria-label="真实地点 深山町"]',
    ],
    scrollTargetIntoView: true,
  },
  {
    id: '1.4_action_play_strength',
    scene: 'scene1',
    badge: '第一幕 · 行动阶段 (4/6)',
    title: '明置力量攻击，吃满局势 + 红放事件加成',
    desktopBody:
      '行动阶段先点「跳过移动/留在原地」，再凑齐双牌打出：点击手牌【力量攻击】选「明置」加入暂存槽（同时吃满局势《怒不可遏》+2 与事件《好似飞鸟》+3 红放加成），再任选一张手牌「暗置」补齐槽位 B（0 费），点击「确认出牌」。',
    mobileBody:
      '先点「留在原地」，切到「手牌」轻点【力量攻击】选「明置加入」（吃满《怒不可遏》+2 与《好似飞鸟》+3 红放），再暗置一张 0 费牌补齐双牌，点击「确认出牌」！（长按 450ms 可随时检视）',
    targetSelectors: ['[aria-label="真实手牌区"]', '.v3-bottom-dock'],
    scrollTargetIntoView: true,
  },
  {
    id: '1.5_action_end_turn',
    scene: 'scene1',
    badge: '第一幕 · 行动阶段 (5/6)',
    title: '技能与令咒速览 · 结束行动',
    desktopBody:
      '底部还展示你的从者/御主技能与 3 划令咒（可在关键战局扭转胜负）。本回合我们的威力已经足够取胜，点击「结束行动」进入战斗阶段！',
    mobileBody:
      '底部「技能 / 御主」页签可查看从者技能与 3 划令咒。本回合我们的威力已经足够取胜，点击底部快捷「结束行动」进入战斗阶段！',
    targetSelectors: ['[data-testid="mobile-dock-quick-action"]', '.v3-wb-btn.is-primary', '.v3-bottom-dock'],
    scrollTargetIntoView: true,
  },
  {
    id: '1.6_battle_power_and_vp',
    scene: 'scene1',
    badge: '第一幕 · 战斗结算 (6/6)',
    title: '查看威力构成与获得战果',
    desktopBody:
      '战斗已结算！你赢下了深山町争夺战并拿下了事件【好似飞鸟】的战果奖池。点击深山町威力数字可查看「六分类威力明细」（基础 + 地利 +3 + 局势《怒不可遏》+2 + 事件《好似飞鸟》+3），看清后点击下方按钮进入终局高潮！',
    mobileBody:
      '战斗已结算！你赢下了深山町与事件【好似飞鸟】奖池。点开威力可看「六分类威力明细」（基础 + 地利 +3 + 局势 +2 + 事件红放 +3），看清后进入终局高潮！',
    targetSelectors: ['[aria-label="真实地点 深山町"]', '.v3-battlefield-stage'],
    manualNextLabel: '进入终局高潮（第 11 天）→',
  },
  {
    id: 'intermission',
    scene: 'intermission',
    badge: '幕间转场 · 第 2 天 ～ 第 10 天',
    title: '时光快进：进入第 11 天终局高潮',
    desktopBody:
      '经过 9 天激战，多位御主已被淘汰，第 11 天终局决战即将打响！高潮局势牌【天之杯】降临——地图规则将发生剧变，而你的宝具【誓约胜利之剑】将决定圣杯归属。',
    mobileBody:
      '经过 9 天激战，多位御主已被淘汰，第 11 天终局决战即将打响！高潮局势牌【天之杯】降临——地图规则将发生剧变，用【誓约胜利之剑】拿下终局胜利吧！',
    targetSelectors: [],
    manualNextLabel: '进入第 11 天 · 天之杯决战 →',
  },
  {
    id: '2.1_climax_heavens_cup',
    scene: 'scene2',
    badge: '第二幕 · 高潮局势 (1/6)',
    title: '高潮局势降临：《天之杯》+6 魔力',
    desktopBody:
      '注意左上角的高潮局势牌【天之杯】！与常规局势（+2 魔力）不同，高潮局势会彻底改写战场并直接回复【+6 魔力】，让你有充足魔力释放高费宝具决战。',
    mobileBody:
      '注意左上角高潮局势牌【天之杯】！它直接回复【+6 魔力】（远高于常规 +2），让你能立刻释放高费宝具。接下来依次看清地图的 3 处高潮剧变。',
    targetSelectors: ['.v3-situation-card-btn'],
    manualNextLabel: '查看地图变化 (1/3) →',
  },
  {
    id: '2.2_climax_workshop_limit',
    scene: 'scene2',
    badge: '第二幕 · 高潮剧变 (2/6)',
    title: '剧变一：魔术工房仅限 1 人部署',
    desktopBody:
      '看「魔术工房」：常规回合可容纳 4 人回蓝，但在【天之杯】高潮下仅限 1 人部署！一旦被对手抢先占满，其他人便无法再进入。',
    mobileBody:
      '看「魔术工房」：常规可进 4 人，但在【天之杯】高潮下仅限 1 人部署！被占满后其他人无法再进入。',
    targetSelectors: ['[aria-label="真实地点 魔术工房"]'],
    scrollTargetIntoView: true,
    manualNextLabel: '查看地图变化 (2/3) →',
  },
  {
    id: '2.3_climax_closed_locations',
    scene: 'scene2',
    badge: '第二幕 · 高潮剧变 (3/6)',
    title: '剧变二：新都与侦察全部关闭',
    desktopBody:
      '看「新都」与「侦察」：受【天之杯】影响，这两个地点已完全关闭，无法部署也无法移动进入！所有幸存御主被迫汇集到唯一的主战场。',
    mobileBody:
      '看「新都」与「侦察」：受【天之杯】影响已全部关闭，无法部署或移动进入！所有人被迫汇集到唯一战场。',
    targetSelectors: ['[aria-label="真实地点 新都"]', '[aria-label="真实地点 侦察"]'],
    scrollTargetIntoView: true,
    manualNextLabel: '查看地图变化 (3/3) →',
  },
  {
    id: '2.4_climax_miyama_events_deploy',
    scene: 'scene2',
    badge: '第二幕 · 高潮决战 (4/6)',
    title: '剧变三：深山町多翻 2 张正面事件',
    desktopBody:
      '看「深山町」：【天之杯】在此额外翻开了 2 张正面事件牌（共 3+ 张正面事件），汇集了全场海量战果！现在请部署到深山町迎接最终决战。',
    mobileBody:
      '看「深山町」：【天之杯】在此额外翻开 2 张正面事件牌！现在请点击部署到「深山町」迎接最终决战。',
    targetSelectors: [
      '[aria-label="真实地点 深山町"] .v3-wb-btn.is-primary',
      '[aria-label="真实地点 深山町"]',
    ],
    scrollTargetIntoView: true,
  },
  {
    id: '2.5_climax_play_excalibur',
    scene: 'scene2',
    badge: '第二幕 · 宝具真名解放 (5/6)',
    title: '打出并发动《誓约胜利之剑》捧杯！',
    desktopBody:
      '跳过移动后，在技能区将宝具【誓约胜利之剑】明置加入暂存（配 1 张 0 费暗置牌确认打出），随后结束行动，并在战斗阶段点击发动【誓约胜利之剑】（高潮 +4 威力，赢下第 11 回合直接获胜）！',
    mobileBody:
      '先跳过移动，切到「技能」页签轻点【誓约胜利之剑】选「明置加入」，再暗置一张手牌确认打出并结束行动；进入战斗阶段后在操作抽屉点击发动【誓约胜利之剑】直接夺冠！',
    targetSelectors: ['[data-testid="mobile-tab-skills"]', '.v3-f05d-skill-fan', '.v3-bottom-dock'],
    scrollTargetIntoView: true,
  },
  {
    id: '2.6_victory_celebration',
    scene: 'scene2',
    badge: '教学通关 · 捧起圣杯',
    title: '恭喜捧起圣杯！',
    desktopBody:
      '你已完整体验了 FD 的常规回合、威力六分类来源与高潮《天之杯》地图剧变。现在可以进入实战大厅开启真正的 7 人圣杯战争！',
    mobileBody:
      '你已掌握 FD 的完整回合与高潮《天之杯》决战机制。随时进入实战大厅开启 7 人圣杯战争！',
    targetSelectors: [],
    compactDock: true,
  },
];

export function getTutorialStepDef(stepId: TutorialStepId): TutorialStepDefinition {
  return TUTORIAL_STEPS.find((s) => s.id === stepId) ?? TUTORIAL_STEPS[0]!;
}

export function getTutorialStepBody(step: TutorialStepDefinition, isMobile: boolean): string {
  return isMobile ? step.mobileBody : step.desktopBody;
}

export interface TutorialGuardResult {
  readonly allowed: boolean;
  readonly reasonZh?: string;
}

/**
 * "检视自由 + 关键操作护栏":
 * Read-only UI actions (V3CardInspector, public intel drawer, 6-category breakdown, logs) never pass
 * through this command gate and stay 100% free. Only off-script game-mutating commands that would
 * derail the tutorial beat are gently intercepted with a tutorial-owned hint (never touching commandRejectionNotice).
 */
export function evaluateTutorialCommandGuard(
  stepId: TutorialStepId,
  message: ClientRoomMessage,
  projection: MatchRoomProjection | null,
): TutorialGuardResult {
  if (message.type !== 'client:dispatch_command' && message.type !== 'client:end_turn') {
    return { allowed: true };
  }
  const match = projection?.match;

  // Steps 1.1, 1.2, 2.1, 2.2, 2.3 are explanation steps where the player reads the board/inspector first
  if (
    stepId === '1.1_welcome' ||
    stepId === '1.2_non_climax_situation' ||
    stepId === '2.1_climax_heavens_cup' ||
    stepId === '2.2_climax_workshop_limit' ||
    stepId === '2.3_climax_closed_locations'
  ) {
    return {
      allowed: false,
      reasonZh: '请先阅读当前教学提示（可随时点开卡牌检视），准备好后点击提示卡上的「下一步」按钮。',
    };
  }

  // Handle top-level client:end_turn
  if (message.type === 'client:end_turn') {
    if (stepId === '1.4_action_play_strength') {
      return {
        allowed: false,
        reasonZh: '请先明置打出一张【力量攻击】（并补齐双牌确认打出），感受《怒不可遏》+2 威力后再结束行动！',
      };
    }
    if (stepId === '2.5_climax_play_excalibur' && match?.phase === 'action') {
      const hasExcalibur = hasPlayerStagedOrPlayedDefinition(
        match ?? null,
        new Set([TUTORIAL_EXCALIBUR_DEF_ID]),
        true,
      );
      if (!hasExcalibur) {
        return {
          allowed: false,
          reasonZh: '请先从技能区明置打出宝具【誓约胜利之剑】（再确认打出），不要错过终局决胜一击！',
        };
      }
    }
    return { allowed: true };
  }

  const cmd = message.command;

  // Step 1.3 & 2.4: guide player to deploy specifically to Miyama Town
  if (stepId === '1.3_outpost_deploy' || stepId === '2.4_climax_miyama_events_deploy') {
    if (cmd.type === 'deploy_player' && cmd.locationId !== 'miyama_town') {
      return {
        allowed: false,
        reasonZh: '本步教学请优先部署到「深山町」，抢占地利并体验主战场争夺！',
      };
    }
    return { allowed: true };
  }

  // Step 1.4: guide player to stage & commit a face-up Strength attack card (prevents soft-lock!)
  if (stepId === '1.4_action_play_strength') {
    if (cmd.type === 'stage_attack_card' && cmd.faceDown) {
      const hasStrengthStagedOrPlayed = hasPlayerStagedOrPlayedDefinition(
        match ?? null,
        TUTORIAL_STRENGTH_DEF_IDS,
        true,
      );
      const cardDef = findCardDefinitionId(match ?? null, cmd.cardInstanceId);
      if (!hasStrengthStagedOrPlayed && cardDef && TUTORIAL_STRENGTH_DEF_IDS.has(cardDef)) {
        return {
          allowed: false,
          reasonZh: '教学建议将【力量攻击】「明置」打出，才能触发《怒不可遏》的 +2 威力加成（第二张牌可暗置）。',
        };
      }
    }
    if (cmd.type === 'confirm_staged_attack') {
      const hasFaceUpStrength = hasPlayerStagedOrPlayedDefinition(
        match ?? null,
        TUTORIAL_STRENGTH_DEF_IDS,
        true,
      );
      if (!hasFaceUpStrength) {
        return {
          allowed: false,
          reasonZh: '暂存区中还没有明置的【力量攻击】，请先取消暂存并明置加入一张【力量攻击】（再配 1 张暗置牌）！',
        };
      }
    }
    return { allowed: true };
  }

  return { allowed: true };
}

function findCardDefinitionId(
  match: MatchRoomProjection['match'] | undefined,
  instanceId: string,
): string | undefined {
  const card = match?.view.cards.find((c) => c.instanceId === instanceId);
  return card?.definitionId;
}

function hasPlayerStagedOrPlayedDefinition(
  match: MatchRoomProjection['match'] | undefined,
  defIds: ReadonlySet<string>,
  requireFaceUp = false,
): boolean {
  if (!match) return false;
  const inAttackArea = match.view.cards.some(
    (c) =>
      c.ownerPlayerId === TUTORIAL_HUMAN_PLAYER_ID &&
      c.definitionId !== undefined &&
      defIds.has(c.definitionId) &&
      c.zone === 'attack_area' &&
      (!requireFaceUp || !c.faceDown),
  );
  if (inAttackArea) return true;

  const staged =
    match.view.stagedAttacks?.find((entry) => entry.playerId === TUTORIAL_HUMAN_PLAYER_ID)?.cards ??
    [];
  return staged.some((entry) => {
    if (requireFaceUp && entry.faceDown) return false;
    const defId = findCardDefinitionId(match, entry.cardInstanceId);
    return defId !== undefined && defIds.has(defId);
  });
}
