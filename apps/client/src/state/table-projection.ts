import type { MatchClientState } from '@fd/rules/match-session';

export function attackIds(cards: MatchClientState['view']['cards'], controller: string | undefined) {
  const group = cards.filter(card => card.zone === 'attack_area' && (card.controllerPlayerId ?? card.ownerPlayerId) === controller);
  // A partial order cannot safely reposition the other, possibly face-down, cards.
  if (group.every(card => Number.isFinite(card.attackOrder))) group.sort((a,b) => a.attackOrder! - b.attackOrder!);
  return group.map(card => card.instanceId);
}

export function cardKeywords(keys: readonly string[] | undefined, noble?: boolean, hidden?: boolean) {
  return [...new Set([...(keys ?? []), ...(noble ? ['宝具'] : [])])].filter(k => !hidden || k !== '宝具');
}
