import {describe,expect,it} from 'vitest';
import type {GameState} from '../../src/schema/game';
import {doumanTerrainActivated} from '../../src/ability/uolga-apostle-terrain';
const card='master.u-olga-marie.skill.apostle-douman', ability='uolga.douman.terrain';
function state(){return {round:{roundNumber:3},cards:[{definitionId:card,instanceId:'a',controllerPlayerId:'p1'}],abilityRuntime:{usedAbilities:{['a:'+ability]:3}},modeState:{terrainMultipliers:[{sourceCardId:'a',playerId:'p1',abilityId:ability,multiplier:3,expiresAtRound:4}]}}}
describe('Douman requires successful same-round source action',()=>{
 it('uses the source-specific action receipt, including after a state round trip',()=>{const s=state();for(const copy of [s,structuredClone(s)])expect(doumanTerrainActivated(copy as unknown as GameState,'a','p1')).toBe(true)});
 it.each(['sourceCardId','playerId','abilityId','expiresAtRound','multiplier'] as const)('rejects foreign or expired evidence: %s',key=>{const s=state();Object.assign(s.modeState.terrainMultipliers[0]!,{[key]:0});expect(doumanTerrainActivated(s as unknown as GameState,'a','p1')).toBe(false)});
 it('does not accept face-up presence, or last round use',()=>{const s=state();s.abilityRuntime.usedAbilities['a:'+ability]=2;expect(doumanTerrainActivated(s as unknown as GameState,'a','p1')).toBe(false);s.modeState.terrainMultipliers=[];s.abilityRuntime.usedAbilities['a:'+ability]=3;expect(doumanTerrainActivated(s as unknown as GameState,'a','p1')).toBe(false)});
});
