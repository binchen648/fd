import {it,expect} from 'vitest';
import {arrowScene} from './amor-arrow-scene';
import {BISHAMONTEN_SEAL_GRANT} from '../packages/rules/src/ability/ruler-seal';
import {getTotalPowerBreakdowns} from '../packages/rules/src/core/combat-resolver';
import {projectAbilityState} from '../packages/rules/src/index';

it('S3 primitives: public held count includes reverse grants, excludes spent; a scoped total-set leaves other participants alone',()=>{
 const {s}=arrowScene(true),r=s.abilityRuntime!;
 const normal=r.rulerSealBindings.find(b=>b.boundPlayerId==='p2')!;
 const reverse={...normal,id:'king-grant',issuerPlayerId:'p2',boundPlayerId:'p4',abilityId:BISHAMONTEN_SEAL_GRANT};
 r.rulerSealBindings.push(reverse,{...normal,id:'another',issuerPlayerId:'p3'},{...normal,id:'spent',spent:true,spentRound:s.round.roundNumber});
 const count=(id:string)=>projectAbilityState(s,'p1').players.find(p=>p.id===id)?.tokens?.find(t=>t.id==='ruler.seal')?.stacks??0;
 expect([count('p2'),count('p3'),count('p4')]).toEqual([3,1,0]);
 // Explicit subject is a precomputed input, not a claim the card's selector exists.
 r.ongoingEffects.push({id:'fixture-zero',sourceCardId:'arrow',abilityId:'fixture',controllerId:'p1',
 starts:'immediate',duration:'this_round',startRound:s.round.roundNumber,cleanup:'',publicZones:[],
 ruleModifiers:[{sourceCardId:'arrow',controllerId:'p1',definition:{rule:'battle.totalPower',operation:'set',value:0,scope:{subject:'explicit_ids',playerIds:['p2']}}}]});
 const total=(id:string)=>getTotalPowerBreakdowns(s,{playerId:id,totalPower:7}).reduce((n,m)=>n+m.value,7);
 expect([total('p2'),total('p3')]).toEqual([0,7]);
});
