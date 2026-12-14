export type FdLocationId =
  | 'magic_workshop'
  | 'miyama_town'
  | 'shinto'
  | 'recon'
  | 'moon_holy_grail';

export type FdResourceKind = 'MANA' | 'VP' | 'POWER';

export type AnimationSpeed = 0 | 0.5 | 1 | 1.5;

export interface AnimationSettings {
  speed: AnimationSpeed;
  reduceMotion: boolean;
  enableHighlightCutIns: boolean;
}

export type CausalLinkScope = 'SINGLE' | 'AOE_LOCATION' | 'GLOBAL';
export type CausalLinkTone = 'BUFF' | 'DEBUFF' | 'SITUATION';

export interface RevealedDiscardCardVfxEntry {
  cardInstanceId: string;
  definitionId: string;
  cardName: string;
  basePower?: number;
  matched?: boolean;
}

export type GameVisualEvent =
  | {
      id: string;
      type: 'RESOURCE_DELTA';
      playerId: string;
      playerName?: string;
      resource: FdResourceKind;
      delta: number;
      reason?: string;
    }
  | {
      id: string;
      type: 'TRUE_NAME_REVEAL';
      playerId: string;
      playerName?: string;
      servantId: string;
      servantName: string;
      servantClass?: string;
      noblePhantasmName?: string;
    }
  | {
      id: string;
      type: 'COMMAND_SPELL_USED';
      playerId: string;
      playerName?: string;
      sealIndex: 0 | 1 | 2;
      effectLabel: string;
    }
  | {
      id: string;
      type: 'SHINTO_EVENTS_REVEAL';
      eventIds: string[];
    }
  | {
      id: string;
      type: 'MOON_CELL_STATE';
      active: boolean;
      side: 'FRONT' | 'BACK';
    }
  | {
      id: string;
      type: 'CAUSAL_LINK';
      sourcePlayerId?: string;
      sourceLocationId?: FdLocationId;
      scope: CausalLinkScope;
      targetPlayerIds: string[];
      targetLocationId?: FdLocationId;
      tone: CausalLinkTone;
      label?: string;
    }
  | {
      id: string;
      type: 'SKILL_EFFECT_FEEDBACK';
      playerId?: string;
      playerName?: string;
      cardName?: string;
      revealedDiscardCards?: RevealedDiscardCardVfxEntry[];
      costDelta?: number;
      newCost?: number;
      powerDelta?: number;
      matched?: boolean;
      summaryZh?: string;
    }
  | {
      id: string;
      type: 'CARD_FLIGHT';
      kind: 'stage' | 'return' | 'confirm' | 'cancel_preview' | 'route' | 'draw' | 'special_draw' | 'shuffle';
      isFaceDown: boolean;
      label?: string;
      delayMs?: number;
      fromRect: CardFlightRect;
      toRect: CardFlightRect;
    };

export interface CardFlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CardFlightVfxItem {
  id: string;
  kind: 'stage' | 'return' | 'confirm' | 'cancel_preview' | 'route' | 'draw' | 'special_draw' | 'shuffle';
  isFaceDown: boolean;
  label?: string;
  delayMs?: number;
  fromRect: CardFlightRect;
  toRect: CardFlightRect;
}

export interface MergedResourceFloater {
  id: string;
  playerId: string;
  playerName?: string;
  resource: FdResourceKind;
  totalDelta: number;
  hitCount: number;
}

export interface TrueNameCutInItem {
  id: string;
  playerId: string;
  playerName?: string;
  servantName: string;
  servantClass: string;
  noblePhantasmName?: string;
}

export interface CommandSpellBurstItem {
  id: string;
  playerId: string;
  playerName?: string;
  sealIndex: 0 | 1 | 2;
  effectLabel: string;
}

export interface ShintoEventsRevealItem {
  id: string;
  eventIds: string[];
}

export interface MoonCellVfxItem {
  id: string;
  active: boolean;
  side: 'FRONT' | 'BACK';
}

export interface CausalLinkVfxItem {
  id: string;
  sourcePlayerId?: string;
  sourceLocationId?: FdLocationId;
  scope: CausalLinkScope;
  targetPlayerIds: string[];
  targetLocationId?: FdLocationId;
  tone: CausalLinkTone;
  label?: string;
}

export interface SkillEffectFeedbackItem {
  id: string;
  playerId?: string;
  playerName?: string;
  cardName?: string;
  revealedDiscardCards?: RevealedDiscardCardVfxEntry[];
  costDelta?: number;
  newCost?: number;
  powerDelta?: number;
  matched?: boolean;
  summaryZh?: string;
}
