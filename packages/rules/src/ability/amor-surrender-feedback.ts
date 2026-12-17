import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { groupLocation } from './moon-merge';
import type { EffectContext } from './types';
import { projectAbilityFieldPower } from '../core/combat-resolver';

const sourceDefinition='servant.amor.skill.sc-amor-3';
const ability='sc-amor-3.total-surrender';
type Before={field:LocationId;values:Map<string,number>};

export function beforeAmorSurrenderPower(state:GameState,ctx:EffectContext,targets:readonly string[]):Before|undefined {
  if (state.round.activePhase!=='battle' || ctx.abilityId!==ability || targets.length===0) return;
  const source=state.cards.find(c=>c.instanceId===ctx.sourceCardId);
  if (source?.definitionId!==sourceDefinition || source.controllerPlayerId!==ctx.controllerId ||
      source.zone!=='attack_area' || source.visibility.scope!=='public') return;
  const origin=ctx.aliceLocationId??state.players.find(p=>p.id===ctx.controllerId)?.locationId;
  if (!origin) return;
  const field=groupLocation(state,origin);
  const values=projectAbilityFieldPower(state,field,targets);
  return {field,values};
}

export function commitAmorSurrenderPower(state:GameState,ctx:EffectContext,before:Before|undefined):void {
  if (!before) return;
  const after=projectAbilityFieldPower(state,before.field,[...before.values.keys()]);
  for (const [playerId,power] of before.values) {
    // The prior total can include private attacks; only expose the proven public zeroing.
    if (!Number.isSafeInteger(power) || power<=0 || after.get(playerId)!==0) continue;
    state.abilityRuntime?.events.push({type:'amor_surrender_power_zeroed',playerId,controllerId:ctx.controllerId,
      sourceCardId:ctx.sourceCardId,abilityId:ability,battlefieldId:before.field});
  }
}

