import { describe, expect, it } from 'vitest';
import { resolveStandardRoundEnd } from '../../src/core/elimination-resolver';
const players=(vp:number[])=>vp.map((value,i)=>({id:'p'+(i+1),vp:value,status:'active' as const}));
describe('formal VP elimination replaces the removed military threshold rule',()=>{
 it('does not eliminate before round8 even after a low battle power result',()=>{expect(resolveStandardRoundEnd(players([9,7,5,3,1]),7).eliminatedPlayerIds).toEqual([]);});
 it('keeps all ties at the round8 cutoff regardless of seat order',()=>{const p=players([9,8,7,6,6,1]);expect(resolveStandardRoundEnd(p,8).eliminatedPlayerIds).toEqual(['p6']);expect(resolveStandardRoundEnd([...p].reverse(),8).eliminatedPlayerIds).toEqual(['p6']);});
 it('uses VP to keep three and two players at rounds9 and10',()=>{const p=players([9,8,7,6,1]);expect(resolveStandardRoundEnd(p,9).eliminatedPlayerIds).toEqual(['p4','p5']);expect(resolveStandardRoundEnd(p,10).eliminatedPlayerIds).toEqual(['p3','p4','p5']);});
 it('resolves round11 highest VP and Miyama tie-break without military',()=>{expect(resolveStandardRoundEnd(players([9,8]),11).outcome).toMatchObject({winnerPlayerId:'p1'});expect(resolveStandardRoundEnd(players([9,9]),11,['p2']).outcome).toMatchObject({winnerPlayerId:'p2'});expect(resolveStandardRoundEnd(players([9,9]),11).outcome).toMatchObject({kind:'grail_overflow'});});
});
