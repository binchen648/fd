export type LayoutStrategyId =
  | 'symmetrical'
  | 'orbital'
  | 'lanes'
  | 'focal-domain';

export type LocationCategory = 'sanctuary' | 'battleground' | 'recon' | 'special';

export type ZoneCombatStatus =
  | 'calm'
  | 'engaged'
  | 'resolving'
  | 'resolved_victory';

export type ParticipantRoleStatus =
  | 'resident'
  | 'participant'
  | 'defeated_in_round'
  | 'victor'
  | 'eliminated_spectator';

export interface PrototypeOccupant {
  playerId: string;
  seat: number;
  playerName: string;
  masterName: string;
  servantName: string;
  portraitUrl: string;
  vp: number;
  mana: number;
  commandSpells: number;
  totalPower?: number;
  status: ParticipantRoleStatus;
  isSelf?: boolean;
  isPriority?: boolean;
}

export interface PrototypeSlotBonus {
  bonusLabel: string;
  occupantPlayerId: string | null;
}

export interface PrototypeEventItem {
  id: string;
  name: string;
  rewardVp: number;
  faceDown: boolean;
  imageUrl: string;
  summaryZh: string;
}

export interface PrototypeLocationNode {
  id: string;
  code: string;
  name: string;
  subtitle: string;
  category: LocationCategory;
  isBattlefield: boolean;
  capacityLabel: string;
  occupancyLimit: number | null;
  contestVp?: number;
  reconVp?: number;
  slotGroupLabel?: string;
  slots?: PrototypeSlotBonus[];
  imageUrl?: string;
  movementLinks: Array<{ targetId: string; manaCost: number }>;
  combatStatus: ZoneCombatStatus;
  events: PrototypeEventItem[];
  occupantIds: string[];
  playedCards: PrototypeCardItem[];
  isMockExtension?: boolean;
  spawnedAt?: number;
}

export interface PrototypeCardItem {
  id: string;
  name: string;
  cardType: string;
  attribute: '力量' | '敏捷' | '魔术' | '特殊' | '技能' | '令咒';
  cost?: number;
  power?: number | string;
  timing: string;
  keywords: string[];
  rulesTextZh: string;
  imageUrl: string;
  playableTargetCategories: LocationCategory[];
  requiresBattlefield?: boolean;
}

export interface BattlefieldTemplateConfig {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  layoutStrategy: LayoutStrategyId;
  themeClass: string;
  opponentPlacement: 'top-frieze' | 'split-shoulders' | 'left-roster' | 'lunar-pillars';
  coreVisualLabel: string;
  designPhilosophy: string;
  bestForScenario: string;
}

export interface CardFlightEffect {
  flightId: string;
  card: PrototypeCardItem;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  targetLocationId: string;
}
