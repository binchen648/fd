import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {arrowScene} from './amor-arrow-scene';
// Copy to .test.ts once the shared seal command supports two existing option IDs.
// Use move + free-play (NOT move + lock): this does not impose a move/lock precedence.
it('active Golden Arrow: one spent seal, both effects, only Amor’s current battlefield',()=>{
 const {s,choose,history}=arrowScene(true);
 expect(choose('move','free_play_reward').ok).toBe(true);
 expect(choose('p2').ok).toBe(true);
 let freeChoice=false;
 for(let i=0;i<3 && s.abilityRuntime!.pendingDecision;i++){
   const p=s.abilityRuntime!.pendingDecision!;
   if(p.interaction?.kind==='ruler_seal_free_play_v1'){
     expect(freeChoice).toBe(false);freeChoice=true;
     expect(p.controllerId).toBe('p2');
     expect(rules.dispatchAbilityCommand(s,'p2',{type:'choose_target',decisionId:p.id,selectedIds:[]}).ok).toBe(true);
   }else{
     expect(p.interaction?.kind).toBe('ruler_seal_move_v1');expect(p.candidates).toEqual(['shinto']);
     expect(choose('miyama_town').ok).toBe(false);expect(choose('shinto').ok).toBe(true);
   }
 }
 expect(s.abilityRuntime!.pendingDecision).toBeFalsy();expect(freeChoice).toBe(true);
 expect(s.players[1]!.locationId).toBe('shinto');
 expect(s.abilityRuntime!.pendingRulerSealRewards).toHaveLength(1);
 expect(s.abilityRuntime!.rulerSealBindings.filter(b=>b.spent)).toHaveLength(1);
 expect(history('p2')).toBe(s.round.roundNumber);expect(history('p3')).toBeUndefined();
});
