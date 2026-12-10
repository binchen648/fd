import type { CardInstance } from '../schema/card';
import type { GameState } from '../schema/game';

/** Resolve the printed person only for a live, authoritative Melt copy. */
export function namedServantForMeltCopy(s: GameState, source: CardInstance, printedId: string): string {
  const row = s.abilityRuntime?.pendingSkillInfections?.find(e=>e.copiedCardId===source.instanceId &&
    e.dueRound===s.round.roundNumber && e.reversedAtDeclaration && e.processed &&
    e.controllerId===source.controllerPlayerId && source.ownerPlayerId===e.controllerId &&
    source.generatedBy===e.sourceCardId);
  return row && s.players.find(p=>p.id===row.controllerId)?.servantCardId==='servant.meltryllis' ? 'servant.meltryllis' : printedId;
}
