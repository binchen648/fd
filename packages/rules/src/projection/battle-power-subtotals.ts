import type { BattleModifierBreakdown, BattleResultState } from '../schema/game';

/** Group the actual applied rows, never a printed terrain value or a second power calculation. */
export function modifierSubtotals(rows: readonly BattleModifierBreakdown[]) {
  let terrainBonus=0, abilityModifier=0, otherModifier=0;
  for (const row of rows) {
    if (row.source==='location' && row.payload.targetTag==='terrain') terrainBonus+=row.value;
    else if (row.source==='skill') abilityModifier+=row.value;
    else otherModifier+=row.value;
  }
  return {terrainBonus,abilityModifier,otherModifier};
}

/** Read only the already-public recorded rows: never apply today's board to a historical battle.
 * Old/incomplete itemization remains unknown, not zero. Do not modify archived/signed records. */
export function projectPublicBattleSubtotals(battle: BattleResultState): BattleResultState {
  return {...battle,participantBreakdowns:battle.participantBreakdowns.map(p=>{
    if (!Array.isArray(p.modifiers) ||
        p.modifiers.some(m=>!m || !Number.isFinite(m.value) || !['location','skill','situation','event','rule'].includes(m.source) ||
          m.payload?.kind !== 'modifier' || m.payload.sourceType !== m.source || typeof m.payload.targetTag !== 'string') ||
        p.modifiers.reduce((n,m)=>n+m.value,0)!==p.totalModifier || p.basePower+p.totalModifier!==p.effectivePower)
      return p;
    return {...p,...modifierSubtotals(p.modifiers)};
  })};
}
