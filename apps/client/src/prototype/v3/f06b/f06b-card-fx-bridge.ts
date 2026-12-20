import { isHiddenSecretCard } from '../f05d/f05d-card-meta';
import type {
  InspectableCard,
  PlaytestClientFixture,
} from '../../../state/playtest-fixture-loader';
import type { FxCardFront } from '../../fx/FdFxCard';

export type AttackCardVisibility = 'hidden' | 'owner_face_down' | 'public';
export type AttackVisibilitySnapshot = ReadonlyMap<string, AttackCardVisibility>;

/**
 * Classifies an authoritative viewer-projected card into its visual face state.
 * Strictly observational: never inspects private server GameState.
 */
export function classifyAttackCardVisibility(
  card: InspectableCard | undefined,
): AttackCardVisibility {
  if (!card || isHiddenSecretCard(card)) {
    return 'hidden';
  }
  if (card.visibility === '仅本人') {
    return 'owner_face_down';
  }
  return 'public';
}

/**
 * Builds a viewer-safe visibility snapshot for all cards currently in players' attack areas.
 */
export function buildAttackVisibilitySnapshot(
  players: ReadonlyArray<Pick<PlaytestClientFixture['players'][number], 'attackAreaCardIds'>>,
  cardsById: ReadonlyMap<string, InspectableCard>,
): AttackVisibilitySnapshot {
  const map = new Map<string, AttackCardVisibility>();
  for (const p of players) {
    for (const cid of p.attackAreaCardIds ?? []) {
      map.set(cid, classifyAttackCardVisibility(cardsById.get(cid)));
    }
  }
  return map;
}

/**
 * Detects cards that legitimately transitioned from face-down (`hidden` or `owner_face_down`)
 * to `public`. Returns `[]` when `prev` is null (initial mount, viewer switch, reconnect, or undo)
 * so historical reveals NEVER replay.
 */
export function detectCardRevealFlips(
  prev: AttackVisibilitySnapshot | null,
  next: AttackVisibilitySnapshot,
): string[] {
  if (!prev) return [];
  const revealed: string[] = [];
  for (const [cardId, nextVis] of next.entries()) {
    if (nextVis !== 'public') continue;
    const prevVis = prev.get(cardId);
    if (prevVis === 'hidden' || prevVis === 'owner_face_down') {
      revealed.push(cardId);
    }
  }
  return revealed;
}

/**
 * Converts a viewer-permitted InspectableCard into `FxCardFront | null`.
 * Returns `null` for hidden cards so `FdFxCard` / `V3FlippableAttackCard`
 * never renders private text, art URL, or aria labels in the DOM.
 */
export function toFxCardFront(card: InspectableCard | undefined): FxCardFront | null {
  if (!card || isHiddenSecretCard(card)) {
    return null;
  }
  const numericPower =
    typeof card.currentPower === 'number'
      ? card.currentPower
      : typeof card.power === 'number'
        ? card.power
        : undefined;
  const numericCost = typeof card.cost === 'number' ? card.cost : undefined;
  return {
    name: card.name,
    typeLabel: card.cardType,
    cost: numericCost,
    power: numericPower,
    artUrl: card.imageUrl,
    text: card.rulesSummaryZh,
  };
}
