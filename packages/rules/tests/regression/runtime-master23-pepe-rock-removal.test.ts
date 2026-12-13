
import { expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, getLegalActions } from '../../src/ability/interpreter';
import { currentIndiaCycle, indiaEventDefinition } from '../../src/ability/peperoncino-era-cycle';

function readyPepe() {
 const s=createMatchSession({seed:4,startingMasterIds:['master.peperoncino','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
  humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 for(let n=0;n<32;n++){
  const r=s.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
  if(!d&&!w)break;
  const ans=d?s.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
    s.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  expect(ans.ok).toBe(true);
 }
 advanceAbilityPhase(s.state,'preparation',1);
 const cycle=currentIndiaCycle(s.state)!;
 expect(cycle).toBeDefined();
 return {s,cycle};
}

it('renders a regular event placed into an Era Cycle slot by God’s Void Rock', () => {
 const {s,cycle}=readyPepe();
 const slot=cycle.cards.find(x=>x.zone==='cycle'&&x.kind!=='rock')!;
 const event=Object.values(s.state.abilityRuntime!.pack.eventCatalog!).find(x=>!indiaEventDefinition(x.id))!;
 expect(event).toBeDefined();
 // Isolate the same post-replacement state created by india_rock replacement, without playing four rounds.
 slot.replacement={eventCardId:event.id,printedVp:0,round:1};
 expect(()=>advanceAbilityPhase(s.state,'round_end',1)).not.toThrow();
 const pending=s.state.abilityRuntime!.pendingDecision!;
 expect(pending.candidates).toContain(event.id);
 expect(pending.target.options).toContainEqual({id:event.id,label:event.name});
});

it('offers Void Theory only in the outpost phase, privately, and settles only after a choice',()=>{
 const {s,cycle}=readyPepe();
 const p=s.state.players.find(p=>p.masterCardId==='master.peperoncino')!;
 // Start from an explicit post-unlock fixture to isolate the phase and decision contract.
 const source=s.state.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='master.peperoncino.skill.s1')!;
 const card={...source,instanceId:'pepe-void-fixture',definitionId:'master.peperoncino.skill.ascension'};
 s.state.cards.push(card);
 s.state.abilityRuntime!.cardState[card.instanceId]={...s.state.abilityRuntime!.cardState[source.instanceId]};
 p.mana=5;
 const before=cycle.cards.filter(c=>c.zone==='cycle').length;
 Object.assign(s.state.round,{activePhase:'preparation',prioritySeat:p.seat});
 const activate={type:'activate_ability',cardInstanceId:card.instanceId,abilityId:'peperoncino.nirvana.void'} as const;
 expect(getLegalActions(s.state,p.id)).not.toContainEqual(expect.objectContaining(activate));
 expect(s.dispatchPlayerAction(p.id,activate).ok).toBe(false);
 expect(p.mana).toBe(5);
 s.state.round.activePhase='advance';
 expect(getLegalActions(s.state,p.id)).toContainEqual(expect.objectContaining(activate));
 expect(s.dispatchPlayerAction(p.id,activate).ok).toBe(true);
 expect(p.mana).toBe(5);
 const d=s.state.abilityRuntime!.pendingDecision!;
 expect(getLegalActions(s.state,s.state.players.find(q=>q.id!==p.id)!.id)).toEqual([]);
 expect(s.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:d.id,selectedIds:[d.candidates[0]!]}).ok).toBe(true);
 expect(s.state.players.find(q=>q.id===p.id)?.mana).toBe(7);
 expect(currentIndiaCycle(s.state)?.cards.filter(c=>c.zone==='cycle').length).toBe(before-1);
 expect(getLegalActions(s.state,p.id)).not.toContainEqual(expect.objectContaining(activate));
});
