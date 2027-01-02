import type { CardInstance } from '../schema/card';
import type { GameState } from '../schema/game';
import { alicePhantom } from './alice-play-and-loss';
import { skillCurrentlyFaceUp, type VisibilityReads } from './visibility';

export const IVAN_BEAST_FORM_CARD = 'servant.ivan.skill.sc-ivan-2';
export const MANDRICARDO_PHANTOM_SWORD_CARD = 'servant.mandricardo.skill.sc-mandricardo-1';
export const MANDRICARDO_WOOD_SWORD_CARD = 'servant.mandricardo.skill.sc-mandricardo-2';

export const MANDRICARDO_DURANDAL_ROUND_FLAG = 'mandricardo_durandal_remove_round';
export const MANDRICARDO_REMOVED_POWER_FLAG = 'mandricardo_wood_sword_removed_power';
export const MANDRICARDO_SETTLED_LOG_TYPE = 'mandricardo_wood_sword_settled';

export interface IvanMandricardoRuntimeHooks {
  isCardTextSuppressed(state: GameState, cardInstanceId: string): boolean;
  recordPublicCardExposure(state: GameState, cardInstanceId: string): void;
}

let runtimeHooks: IvanMandricardoRuntimeHooks | undefined;

export function registerIvanMandricardoRuntimeHooks(hooks: IvanMandricardoRuntimeHooks): void {
  runtimeHooks = hooks;
}

function makeVisibilityReads(): VisibilityReads {
  return {
    runtime: state => state.abilityRuntime!,
    definition: (state, instanceId) => {
      const c = state.cards.find(entry => entry.instanceId === instanceId);
      return c ? state.abilityRuntime?.pack.cards[c.definitionId] : undefined;
    },
    player: (state, playerId) => {
      const p = state.players.find(entry => entry.id === playerId);
      if (!p) throw new Error(`Unknown player: ${playerId}`);
      return p;
    },
  };
}

function isSkillFaceUp(state: GameState, card: CardInstance): boolean {
  if (!state.abilityRuntime) return false;
  return skillCurrentlyFaceUp(state, card, makeVisibilityReads());
}

function isCardSuppressed(state: GameState, card: CardInstance): boolean {
  if (state.abilityRuntime?.preventEffects) return true;
  if (runtimeHooks) return runtimeHooks.isCardTextSuppressed(state, card.instanceId);
  const runtime = state.abilityRuntime;
  if (!runtime) return false;
  return runtime.ongoingEffects.some(o =>
    o.startRound <= state.round.roundNumber &&
    (o.expiresAtRound === undefined || o.expiresAtRound > state.round.roundNumber) &&
    o.ruleModifiers.some(m =>
      m.definition.rule === 'card.textEffects' &&
      m.definition.operation === 'suppress' &&
      (m.definition.scope as Record<string, unknown> | undefined)?.cardInstanceId === card.instanceId,
    ),
  );
}

/**
 * Auto-reveal Ivan's《魔兽外形》(sc-ivan-2) in the skill zone when a passive responds
 * to an opponent movement attempt or a same-battlefield opponent winning VP.
 */
export function revealIvanBeastFormCard(state: GameState, ivanPlayerId: string): boolean {
  const runtime = state.abilityRuntime;
  if (!runtime || runtime.preventEffects) return false;
  const beastCard = state.cards.find(c =>
    c.controllerPlayerId === ivanPlayerId &&
    c.definitionId === IVAN_BEAST_FORM_CARD &&
    c.zone !== 'removed_from_game' &&
    !isCardSuppressed(state, c),
  );
  if (!beastCard) return false;
  if (isSkillFaceUp(state, beastCard)) return false;
  beastCard.visibility = { scope: 'public' };
  const existing = runtime.cardState[beastCard.instanceId];
  runtime.cardState[beastCard.instanceId] = {
    ...(existing ?? { active: false, playedRound: 0 }),
    faceDown: false,
    revealedByFaceUpPlay: true,
  };
  if (runtimeHooks) {
    runtimeHooks.recordPublicCardExposure(state, beastCard.instanceId);
  } else {
    const ledger = runtime.cardExposureLedger ??= [];
    if (!ledger.some(e => e.instanceId === beastCard.instanceId && e.definitionId === beastCard.definitionId && e.ownerPlayerId === beastCard.ownerPlayerId && e.scope === 'public')) {
      ledger.push({
        instanceId: beastCard.instanceId,
        definitionId: beastCard.definitionId,
        ownerPlayerId: beastCard.ownerPlayerId,
        scope: 'public',
        viewerIds: [],
        ownerNotified: true,
        firstExposedRound: state.round.roundNumber,
      });
    }
  }
  runtime.events.push({
    type: 'source_card_revealed',
    playerId: ivanPlayerId,
    sourceCardId: beastCard.instanceId,
  });
  return true;
}

/**
 * Ivan《魔兽外形》Passive 1: "被动：你不能移动也不能被移动。"
 * Active from game start (including while face-down in skill zone) during action & battle phases;
 * does not block outpost deployment in advance phase.
 */
export function ivanBeastFormMovementLocked(state: GameState, playerId: string): boolean {
  if (!['action', 'battle'].includes(state.round.activePhase)) return false;
  if (state.abilityRuntime?.preventEffects) return false;
  return state.cards.some(c =>
    c.controllerPlayerId === playerId &&
    c.definitionId === IVAN_BEAST_FORM_CARD &&
    c.zone !== 'removed_from_game' &&
    !isCardSuppressed(state, c),
  );
}

/** True only when Ivan's《魔兽外形》movement lock is already publicly shown (safe for public token projection). */
export function ivanBeastFormMovementLockedPublicly(state: GameState, playerId: string): boolean {
  if (!['action', 'battle'].includes(state.round.activePhase)) return false;
  if (state.abilityRuntime?.preventEffects) return false;
  return state.cards.some(c =>
    c.controllerPlayerId === playerId &&
    c.definitionId === IVAN_BEAST_FORM_CARD &&
    c.zone !== 'removed_from_game' &&
    isSkillFaceUp(state, c) &&
    !isCardSuppressed(state, c),
  );
}

/**
 * Checks whether an active opponent `playerId` is affected by Ivan's《魔兽外形》VP halving
 * at the exact target location (or current player locations when `battlefieldId` is omitted).
 * When `autoRevealOnBattleWin` is true AND `battlefieldId` is a battlefield (not recon/workshop),
 * an unrevealed sc-ivan-2 at that exact battlefield auto-reveals and takes effect immediately.
 */
export function isAffectedByIvanBeastFormVpHalving(
  state: GameState,
  playerId: string,
  options?: { battlefieldId?: string; autoRevealOnBattleWin?: boolean },
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  const target = state.players.find(p => p.id === playerId && p.status === 'active');
  if (!target) return false;

  const targetLocs = new Set<string>();
  if (options?.battlefieldId) {
    targetLocs.add(options.battlefieldId);
  } else {
    if (target.locationId) targetLocs.add(target.locationId);
    const phantomLoc = alicePhantom(state, playerId)?.location;
    if (phantomLoc) targetLocs.add(phantomLoc);
  }
  if (!targetLocs.size) return false;

  const canAutoReveal = Boolean(
    options?.autoRevealOnBattleWin &&
    options.battlefieldId &&
    options.battlefieldId !== 'recon' &&
    options.battlefieldId !== 'magic_workshop',
  );

  for (const ivan of state.players) {
    if (ivan.status !== 'active' || ivan.id === playerId || !ivan.locationId) continue;
    if (!targetLocs.has(ivan.locationId)) continue;
    const beastCard = state.cards.find(c =>
      c.controllerPlayerId === ivan.id &&
      c.definitionId === IVAN_BEAST_FORM_CARD &&
      c.zone !== 'removed_from_game' &&
      !isCardSuppressed(state, c),
    );
    if (!beastCard) continue;
    if (isSkillFaceUp(state, beastCard)) return true;
    if (canAutoReveal) {
      revealIvanBeastFormCard(state, ivan.id);
      return true;
    }
  }
  return false;
}

/**
 * Ivan《魔兽外形》Passive 2: "被动：此牌展示后，与你位于同一地点的对手获得的战果减半（向上取整）。"
 */
export function ivanBeastFormVictoryPointGain(
  state: GameState,
  playerId: string,
  amount: number,
  options?: { battlefieldId?: string; autoRevealOnBattleWin?: boolean },
): number {
  if (amount <= 0) return amount;
  return isAffectedByIvanBeastFormVpHalving(state, playerId, options) ? Math.ceil(amount / 2) : amount;
}

export function isMandricardoWoodSwordPlayableAsHand(state: GameState, c: CardInstance): boolean {
  return c.definitionId === MANDRICARDO_WOOD_SWORD_CARD &&
    c.zone === 'skill' &&
    !isCardSuppressed(state, c);
}

export function readMandricardoRemovedWoodSwordPower(state: GameState, playerId: string): number {
  const val = state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[playerId]?.[MANDRICARDO_REMOVED_POWER_FLAG];
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : 0;
}
