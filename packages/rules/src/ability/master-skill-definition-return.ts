import type {GameState} from '../schema/game';

/** Low-level physical definition return; callers own validated authority and cleanup policy. */
export function commitOwnedMasterSkillDefinitionReturn(s:GameState, controllerId:string, sourceCardId:string,
  abilityId:string,targetDefinitionId:string, cleanup:(state:GameState,cardInstanceId:string)=>void,visibility?:string):string|undefined {
  const r=s.abilityRuntime;
  if(!r)return;
  const physical = s.cards.filter((candidate) => candidate.definitionId === targetDefinitionId && candidate.ownerPlayerId === controllerId);
  if (physical.length > 1) return undefined;
  if (physical.length === 1) {
    const target = physical[0]!;
    const fromZone = target.zone;
    target.ownerPlayerId = controllerId;
    target.controllerPlayerId = controllerId;
    target.zone = 'skill';
    target.visibility = { scope: 'owner_only', ownerPlayerId: controllerId };
    cleanup(s, target.instanceId);
    r.cardState[target.instanceId] = { ...(r.cardState[target.instanceId] ?? { active: false, faceDown: false, playedRound: s.round.roundNumber }), active: false, faceDown: false };
    r.events.push({ ...(visibility?{visibility}:{}), type: 'card_returned_by_definition', playerId: controllerId, sourceCardId: sourceCardId,
      abilityId: abilityId, cardInstanceId: target.instanceId, fromZone, toZone: 'skill', movedCount: fromZone === 'skill' ? 0 : 1,
      details: { round: String(s.round.roundNumber) } });
    return target.instanceId;
  }
  const instanceId = `definition-return-${++r.sequence}`;
  s.cards.push({ instanceId, definitionId: targetDefinitionId, ownerPlayerId: controllerId, controllerPlayerId: controllerId,
    zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: controllerId }, generatedBy: sourceCardId });
  r.cardState[instanceId] = { active: false, faceDown: false, playedRound: s.round.roundNumber };
  r.events.push({ ...(visibility?{visibility}:{}), type: 'card_created', playerId: controllerId, sourceCardId: sourceCardId, abilityId: abilityId,
    cardInstanceId: instanceId, toZone: 'skill', movedCount: 1 });
  return instanceId;
}
