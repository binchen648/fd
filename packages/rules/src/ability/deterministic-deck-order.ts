import type { GameState } from '../schema/game';

/**
 * Shared authoritative deck-order seam for ability-runtime cards.
 *
 * Deck order is the physical `state.cards` order among one owner's `deck` cards.
 * This preserves the interpreter's established xorshift32/Fisher-Yates semantics
 * while letting bounded capabilities rebuild and shuffle a deck without creating
 * a second RNG contract.
 */
export function shuffleOwnedDeckDeterministically(
  state: GameState,
  ownerPlayerId: string,
  matches: (card: GameState['cards'][number]) => boolean = card => card.zone === 'deck',
): void {
  const runtime = state.abilityRuntime;
  if (!runtime) throw new Error('ABILITY_RUNTIME_REQUIRED_FOR_DECK_SHUFFLE');
  const indexes = state.cards
    .map((card, index) => card.ownerPlayerId === ownerPlayerId && matches(card) ? index : -1)
    .filter((index) => index >= 0);
  const deck = indexes.map((index) => state.cards[index]!);
  for (let index = deck.length - 1; index > 0; index -= 1) {
    let randomState = runtime.randomState;
    randomState ^= randomState << 13;
    randomState ^= randomState >>> 17;
    randomState ^= randomState << 5;
    runtime.randomState = randomState >>> 0;
    const swapIndex = Math.floor((runtime.randomState / 0x100000000) * (index + 1));
    [deck[index], deck[swapIndex]] = [deck[swapIndex]!, deck[index]!];
  }
  indexes.forEach((physicalIndex, deckIndex) => {
    state.cards[physicalIndex] = deck[deckIndex]!;
  });
}

/** Reorder exactly one current owned/controlled deck prefix without changing
 * other cards, drawing, revealing, or advancing the RNG. The caller supplies
 * the current proven physical prefix and a permutation of those same ids. */
export function reorderOwnedDeckPrefix(state:GameState,ownerPlayerId:string,current:readonly string[],ordered:readonly string[]):boolean {
  if(current.length!==ordered.length||new Set(current).size!==current.length||new Set(ordered).size!==ordered.length||
    ordered.some(id=>!current.includes(id)))return false;
  const indexes=state.cards.flatMap((c,i)=>c.ownerPlayerId===ownerPlayerId&&c.controllerPlayerId===ownerPlayerId&&c.zone==='deck'?[i]:[]).slice(0,current.length);
  if(indexes.length!==current.length||indexes.some((i,j)=>state.cards[i]?.instanceId!==current[j]))return false;
  const byId=new Map(indexes.map(i=>[state.cards[i]!.instanceId,state.cards[i]!]));
  indexes.forEach((i,j)=>{state.cards[i]=byId.get(ordered[j]!)!;});
  return true;
}
