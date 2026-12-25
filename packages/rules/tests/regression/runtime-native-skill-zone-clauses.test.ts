import {expect,it} from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import type {AbilityCommand} from '../../src/ability/types';
import {advanceAbilityPhase,getLegalActions,hasActiveRuleModifier} from '../../src/ability/interpreter';
import {isArthurServantRevealForbidden} from '../../src/ability/resolution-dataflow';
import {MatchSession,restoreMatchSession} from '../../src/match-session';

const masters=['master.alice','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
const auth={persistenceSecret:'native-skill-boundary-proof',persistenceScope:'native-skill-boundary'};
function setup(servant:string,phase:'action'|'battle') {
 const core=[servant,'servant.ozymandias','servant.leonidas'];
 const others=Object.entries(pack.rules.decks).filter(([id,deck])=>deck.length===12&&!core.includes(id)).slice(0,4).map(([id])=>id);
 const session=new MatchSession({...auth,seed:17,preserveRosterOrder:true,startingMasterIds:masters,
   startingServantIds:[...core,...others],humanPlayerIds:masters.map((_,i)=>'p'+(i+1))});
 const s=session.state;
 const run=(playerId:string,c:AbilityCommand)=>{
   const out=session.dispatchPlayerAction(playerId,c);
   expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
 };
 for(let i=0;i<24;i++){
   const r=s.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
   if(!d&&!w)break;
   if(d)run(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
   else run(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
 }
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.modeState={...s.modeState,closedLocations:[],cardPlayForbids:[]};
 for(const p of s.players){p.locationId='miyama_town';p.mana=12;p.vp=20;}
 advanceAbilityPhase(s,phase,s.round.roundNumber);
 s.round.prioritySeat=1;
 return {session,s,run};
}
function action(session:MatchSession,abilityId:string) {
 return getLegalActions(session.state,'p1').find(a=>a.type==='activate_ability'&&a.abilityId===abilityId);
}
it('Arthur blocks a committed true-name play from the native skill zone without leaking at query time',()=>{
 const {session,s,run}=setup('servant.arthur','action');
 const barrier='p1-servant.arthur.skill.sc-arthur-2';
 const hint=()=>session.projectToClientState('spectator:arthur').view.cards.some(c=>c.instanceId===barrier&&c.definitionId==='servant.arthur.skill.sc-arthur-2');
 expect(hint()).toBe(false);
 expect(isArthurServantRevealForbidden(s,'p1')).toBe(true);
 expect(hint()).toBe(false);
 run('p1',{type:'skip_normal_move'});
 run('p1',{type:'stage_attack_card',cardInstanceId:'p1-servant.arthur.skill.sc-arthur-1'});
 const filler=getLegalActions(s,'p1').find(a=>a.type==='stage_attack_card'&&a.faceDown)!;
 run('p1',filler);
 expect(hint()).toBe(false);
 run('p1',{type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 expect(hint()).toBe(true);
 expect(s.abilityRuntime!.events.filter(e=>e.sourceCardId===barrier&&e.abilityId==='sc-arthur-2.hidden-name')).toHaveLength(1);
 expect(s.cards.find(c=>c.instanceId===barrier)?.zone).toBe('skill');
 advanceAbilityPhase(s,'battle',s.round.roundNumber);
 s.round.prioritySeat=1;
 expect(action(session,'sc-arthur-2.invisible-air')).toBeUndefined();
});
it.each([
 ['servant.ereshkigal','sc-ereshkigal-2.self-exempt','action'],
 ['servant.kotarou','sc-kotarou-3.offer-stratagem','action'],
 ['servant.bradamante','sc-bradamante-3.prevent-positive-environment','battle'],
 ['servant.danzou','sc-danzou-2.overclock','action'],
] as const)('%s commits only the printed mixed clause from the native skill zone', (servant,abilityId,phase)=>{
 const {session,s,run}=setup(servant,phase);
 const cmd=action(session,abilityId);
 expect(cmd?.type).toBe('activate_ability');
 if(cmd?.type!=='activate_ability')throw new Error('Missing native skill action');
 const source=s.cards.find(c=>c.instanceId===cmd.cardInstanceId)!;
 expect(source.zone).toBe('skill');
 expect(s.abilityRuntime!.cardState[source.instanceId]?.active).not.toBe(true);
 const mana=s.players[0]!.mana;
 run('p1',cmd);
 expect(source.zone).toBe('skill');
 expect(s.players[0]!.mana).toBe(mana);
 if(servant==='servant.ereshkigal') {
   expect(hasActiveRuleModifier(s,'p1','netherworld_protection','ignore',{requireActivation:true})).toBe(true);
 } else if(servant==='servant.kotarou') {
   let live=restoreMatchSession(session.serializeSession(),auth);
   const d=live.state.abilityRuntime!.pendingDecision!;
   expect(d.interaction?.kind).toBe('battlefield_attack_offer_choice_v1');
   expect(d.candidates.length).toBeGreaterThan(0);
   expect(live.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:[d.candidates[0]!]}).ok).toBe(true);
   expect(live.state.abilityRuntime!.cardState[d.candidates[0]!]?.faceDown).toBe(true);
 } else if(servant==='servant.bradamante') {
   expect(action(session,'sc-bradamante-3.activate-reveal-basic')).toBeUndefined();
   expect(Object.entries(s.abilityRuntime!.abilityUsage).some(([k,v])=>k.includes(source.instanceId)&&v===s.round.roundNumber)).toBe(true);
 } else {
   expect(s.abilityRuntime!.revealedServants).toContain('p1');
   expect(s.abilityRuntime!.pendingDecision?.context.abilityId).toBe(abilityId);
 }
});
it.each([
 ['servant.ereshkigal','sc-ereshkigal-2.self-exempt','action'],
 ['servant.kotarou','sc-kotarou-3.offer-stratagem','action'],
 ['servant.bradamante','sc-bradamante-3.prevent-positive-environment','battle'],
 ['servant.danzou','sc-danzou-2.overclock','action'],
] as const)('%s does not expose that mixed clause from hand or another phase', (servant,id,phase)=>{
 const {session,s}=setup(servant,phase);
 const cmd=action(session,id);
 if(cmd?.type!=='activate_ability')throw new Error('Missing control action');
 const source=s.cards.find(c=>c.instanceId===cmd.cardInstanceId)!;
 source.zone='hand';
 expect(action(session,id)).toBeUndefined();
 source.zone='skill';s.round.activePhase=phase==='action'?'battle':'action';
 expect(action(session,id)).toBeUndefined();
});

it.each([
 ['servant.ereshkigal','sc-ereshkigal-2.self-exempt','action'],
 ['servant.kotarou','sc-kotarou-3.offer-stratagem','action'],
 ['servant.bradamante','sc-bradamante-3.prevent-positive-environment','battle'],
 ['servant.danzou','sc-danzou-2.overclock','action'],
] as const)('%s may still declare its exact native mixed clause when physically flipped but not prohibited', (servant,id,phase)=>{
 const {session,s,run}=setup(servant,phase);
 const command=action(session,id);
 if(command?.type!=='activate_ability')throw new Error('Missing control action');
 const source=s.cards.find(c=>c.instanceId===command.cardInstanceId)!;
 // Bounded outcome of the real Olcott operation tested independently: the
 // original physical slot has been turned dark, without Helena's prohibition.
 source.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 s.abilityRuntime!.cardState[source.instanceId]={active:false,faceDown:true,playedRound:0};
 expect(action(session,id)).toEqual(command);
 run('p1',command);
 expect(source.zone).toBe('skill');
 expect(s.abilityRuntime!.usedAbilities[`${source.instanceId}:${id}`]).toBe(s.round.roundNumber);
});
