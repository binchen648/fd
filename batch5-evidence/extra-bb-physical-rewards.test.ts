import {movePlayer} from '../packages/rules/src/core/movement';
import {it,expect} from 'vitest';
import {initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {applyOccupiedLocationRewards} from '../packages/rules/src/core/scoring-resolver';
const fixture=(location:'shinto'|'recon',merge:boolean)=>{
 const s=createSeededGameState({activeSeats:[1,2],enabledLocationIds:['moon_holy_grail']});s.round.activePhase='action';s.round.prioritySeat=1;s.players[0].locationId=location;s.players[0].mana=12;s.players[1].locationId='moon_holy_grail';initializeAbilityRuntime(s,{cards:{},report:[]} as Parameters<typeof initializeAbilityRuntime>[1]);initializeActionTurns(s);if(merge)Object.assign(s.modeState??(s.modeState={}),{moonMerge:{round:s.round.roundNumber,other:location,source:'ccc'}});return s;
};
it('CCC engaged opponents across merged sites prevent normal move; no physical occupancy transfer',()=>{
 for(const merged of [false,true]){const s=fixture('shinto',merged);
 const action={type:'normal_move',locationId:'recon'} as const;
 const result=movePlayer(s,{playerId:'p1',to:action.locationId,movementKind:'normal'});expect(result.moved,JSON.stringify({merged,reason:result.reason})).toBe(!merged);
 if(merged)expect(result.reason).toBe('engaged');if(merged)expect(s.players.slice(0,2).map(p=>p.locationId)).toEqual(['shinto','moon_holy_grail']);}
});
it('CCC does not give the lunar occupant the physical recon reward',()=>{
 const scores=(merged:boolean)=>{const s=fixture('recon',merged),r=applyOccupiedLocationRewards(s);return r.nextState.players.map((p,i)=>p.vp-s.players[i]!.vp)};
 expect(scores(true)).toEqual(scores(false));expect(scores(true)[0]).toBeGreaterThan(0);expect(scores(true)[1]).toBe(0);
});

it('normal movement respects explicit exemptions, forced engagement and round expiry; effect movement still legal',()=>{
 const s=fixture('shinto',true),move=(kind:'normal'|'effect')=>movePlayer(s,{playerId:'p1',to:'recon',movementKind:kind});expect(move('effect').moved).toBe(true);
 s.ruleOverrides={...s.ruleOverrides,ignoreEngagementForMovementPlayerIds:['p1']};expect(move('normal').moved).toBe(true);
 s.round.roundNumber++;s.ruleOverrides={...s.ruleOverrides,ignoreEngagementForMovementPlayerIds:[]};expect(move('normal').moved).toBe(true);s.ruleOverrides.engagedPlayerIds=['p1'];expect(move('normal').reason).toBe('engaged');
});
