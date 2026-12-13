import type { CombatModifierRule, EffectDescriptor } from "./effect";
import type { VisibilityState } from "./visibility";

export const cardTypes = [
  "master_identity",
  "master_skill",
  "command_spell",
  "servant_attack",
  "servant_skill",
  "situation",
  "event",
  "status",
  "generated",
] as const;

export type CardType = (typeof cardTypes)[number];

export interface CardDefinition {
  id: string;
  name: string;
  type: CardType;
  subtype?: string;
  cost?: number;
  basePower?: number;
  tags: string[];
  effects: EffectDescriptor[];
  combatModifiers?: CombatModifierRule[];
}

/** Cards placed outside the game without showing their faces are not inspectable, even by their owner. */
export function isFaceDownRemovedCard(card: CardInstance): boolean {
  return card.zone === 'removed_from_game' && card.visibility.scope === 'hidden_until_trigger';
}

export interface CardInstance {
  instanceId: string;
  definitionId: string;
  ownerPlayerId: string;
  controllerPlayerId: string;
  zone: string;
  visibility: VisibilityState;
  generatedBy?: string;
}
