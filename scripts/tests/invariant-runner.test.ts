import { describe, expect, it } from 'vitest';
import { parseInvariantArgs, runInvariantPool } from '../testing/run-invariants.mjs';

describe('invariant stress process scheduling', () => {
  it('accepts a fixed seed list, worker count, and fail-fast without mixing old range flags', () => {
    expect(parseInvariantArgs(['--seeds=20260904,20260905,20260916','--workers=3','--fail-fast'])).toMatchObject({
      seeds:[20260904,20260905,20260916],workers:3,failFast:true,
    });
    expect(parseInvariantArgs(['--seed-from','10','--seed-to','12']).seeds).toEqual([10,11,12]);
    expect(()=>parseInvariantArgs(['--seeds=2,2'])).toThrow();
    expect(()=>parseInvariantArgs(['--seeds=2','--games=3'])).toThrow();
    expect(()=>parseInvariantArgs(['--workers=0'])).toThrow();
  });

  it('bounds concurrent work and keeps configured result order', async () => {
    let active=0, peak=0;
    const {results}=await runInvariantPool([3,2,1],2,false,async(seed:number)=>{
      active++;peak=Math.max(peak,active);
      await new Promise<void>(resolve=>setTimeout(resolve,seed));
      active--;
      return {row:{seed,complete:true,violationCount:0}};
    });
    expect(peak).toBe(2);
    expect(results.map((x:{row:{seed:number}})=>x.row.seed)).toEqual([3,2,1]);
  });

  it('fail-fast preserves running evidence and does not launch further seeds', async () => {
    const starts:number[]=[];
    const {results,stopped}=await runInvariantPool([1,2,3,4],2,true,async(seed:number)=>{
      starts.push(seed);
      await new Promise<void>(resolve=>setTimeout(resolve,seed===1?0:10));
      return {row:{seed,complete:true,violationCount:seed===1?1:0}};
    });
    expect(stopped).toBe(true);
    expect(starts).toEqual([1,2]);
    expect(results).toHaveLength(2);
  });
});
