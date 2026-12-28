import type { AbilityCommand, AbilityPlayerView } from '../ability/types';
import type { MatchClientState } from '../match-session';
import type { PlayerHabitProfileV1 } from './telemetry-types';

export type AiDifficulty = 'novice' | 'standard' | 'advanced';
export type AiArchetype = 'aggressive' | 'builder' | 'control' | 'balanced';
export interface AiSeatConfig {
  difficulty: AiDifficulty;
  archetype?: AiArchetype;
  personaId?: string;
  playbookId?: string;
  habitProfile?: PlayerHabitProfileV1;
  styleOverrides?: Partial<StrategyProfile>;
}
export interface StrategyProfile {
  aggression: number;
  manaConservation: number;
  vpGreed: number;
  leaderTargeting: number;
  responseReadiness: number;
  bluffFaceDown: number;
  riskTolerance: number;
  noiseLevel: number;
}
export interface StrategicIntent {
  round: number;
  preferredLocations?: string[];
  priorityTargetPlayerId?: string;
  weightDeltas?: Partial<StrategyProfile>;
  dialogue?: string;
}
export interface AiPublicMemory {
  readonly knownThreats: Readonly<Record<string, number>>;
}

/** Rebuild from the viewer's public events, never from unredacted session logs. */
export function createAiPublicMemory(match?: Pick<MatchClientState, 'recentVisualEvents'>): AiPublicMemory {
  const knownThreats: Record<string, number> = Object.create(null);
  for (const event of match?.recentVisualEvents?.slice(-40) ?? []) {
    if (event.visibility !== 'public' || !event.actorPlayerId || event.kind !== 'card_played') continue;
    const actor = event.actorPlayerId;
    knownThreats[actor] = (knownThreats[actor] ?? 0) + 1;
  }
  return { knownThreats };
}

export interface AiOwnCardFact {
  readonly name?: string;
  readonly attributes: readonly string[];
  readonly basic: boolean;
  readonly printedBasePower?: number;
}

export interface AiRulerSealOffer {
  readonly bindingId: string;
  /** The other player affected by this actor's legal binding, including native reverse bindings. */
  readonly targetPlayerId: string;
  readonly options: readonly string[];
  readonly moveDestinations: readonly string[];
  readonly moveAddsCard: boolean;
  readonly canStillMove: boolean;
  readonly powerRecipientId?: string;
  readonly max: number;
}

export interface AiRulerSealFacts {
  readonly offers: readonly AiRulerSealOffer[];
  readonly alternateUse: readonly {cardInstanceId:string;abilityId:string}[];
  readonly pending?:
    | { kind:'grant-pair'; decisionId:string; pairs:ReadonlyArray<readonly [string,string]> }
    | { kind:'reverse-grant'|'temporary-grant'; decisionId:string }
    | { kind:'options'; decisionId:string; offer:AiRulerSealOffer }
    | { kind:'destination'; decisionId:string; targetPlayerId:string }
    | { kind:'free-play'; decisionId:string; issuerPlayerId:string };
}

export interface AiDecisionInput {
  /** Private seat-local facts, never attached to the network view. */
  readonly ownServant?: import('./tactical-profile').TacticalProfile;
  readonly ownMaster?: import('./tactical-profile').TacticalProfile;
  readonly playerId: string;
  readonly seat: number;
  readonly seed: number;
  readonly view: AbilityPlayerView;
  readonly matchView: MatchClientState;
  readonly memory: AiPublicMemory;
  /** Effective face metadata only for visible hand/skill cards controlled by this seat. */
  readonly ownCardFacts?: Readonly<Record<string, AiOwnCardFact>>;
  readonly config: AiSeatConfig;
  /** Remaining optional commands this seat can issue in the current phase. */
  readonly optionalActionsRemaining?: number;
  /** Session controller identities only. Omitted by older callers and empty in bot matches. */
  readonly humanOpponentIds?: readonly string[];
  /** Public active seat order after this actor at deployment and during normal actions. */
  readonly laterActionPlayerIds?: readonly string[];
  /** Verified public placement, not a private location or a card instance. */
  readonly publicDriveLocation?: string;
  /** Active, announced same-field Howl and only already-visible affected attacks. */
  readonly publicHowl?: {readonly locationId:string;readonly doubled:readonly string[]};
  /** The matched own response is open, but its current battlefield already settled. */
  readonly settledResponseWindowId?: string;
  /** Native menus only, for the deciding seat; never contains another seat's card choices. */
  readonly rulerSeals?: AiRulerSealFacts;
  /** Count of this seat's active, verified Territory Creation sources. */
  readonly workshopTerritorySources?: number;
  readonly intent?: StrategicIntent;
}
export interface AiDecisionResult {
  command: AbilityCommand | { type: 'pass_turn' };
  reasonCode: string;
  score?: number;
  dialogue?: string;
}
export interface StrategicIntentProvider {
  prepareRoundIntent(input: AiDecisionInput): Promise<StrategicIntent | undefined>;
}
export interface AiPolicy extends Partial<StrategicIntentProvider> {
  decide(input: AiDecisionInput): AiDecisionResult;
}
