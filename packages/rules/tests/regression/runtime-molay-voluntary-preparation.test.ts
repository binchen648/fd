import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, cardManaCost, playAbilityCardBatch } from '../../src/ability/interpreter';

const auth={persistenceSecret:'stage-choice-v1',persistenceScope:'stage-choice-v1'};
const seats=['p1','p2','p3','p4','p5','p6','p7'];
const availableServants=Object.entries(pack.rules.decks).filter(([,deck])=>deck.length===12).map(([id])=>id);
const otherMasters=['master.kayneth','master.olga-marie','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
const restore=(m:MatchSession)=>restoreMatchSession(m.serializeSession(),auth);
const Molay='servant.molay';
const Friday=Molay+'.skill.sc-molay-2';
const Life=Molay+'.skill.sc-molay-4';
const runtime=(m:MatchSession)=>m.state.abilityRuntime!;
function clean(m:MatchSession){
 for(let i=0;i<30;i++){
   const r=runtime(m),d=r.pendingDecision,w=r.responseWindows[0];
   if(!d&&!w)return;
   const result=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      m.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
   expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 throw new Error('No open initial prompts expected');
}
function newSession(master:string, servant?:string){
 const startingMasterIds=[master,...otherMasters.filter(id=>id!==master)].slice(0,7);
 const startingServantIds=servant?[servant,...availableServants.filter(id=>id!==servant).slice(0,6)]:availableServants.slice(0,7);
 const m=new MatchSession({...auth,seed:72,startingMasterIds,startingServantIds,humanPlayerIds:seats});
 clean(m);return m;
}

it('retains Molay residual on pass, and generates exactly one temporary Outer Life per first two seats on declaration',()=>{
 for(const choice of ['decline','activate']){
   const m=newSession('master.irisviel',Molay);
   const owner=m.state.players.find(p=>p.servantCardId===Molay)!;
   const other=m.state.players.find(p=>p.id!==owner.id)!;
   const friday=m.state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId===Friday)!;
   const basic=m.state.cards.find(c=>c.ownerPlayerId===owner.id&&pack.rules.cards[c.definitionId]?.cardType==='basic_attack')!;
   const oldCost=cardManaCost(m.state,basic.instanceId);
   owner.locationId='shinto';owner.mana=30;
   for(const c of m.state.cards.filter(c=>c.ownerPlayerId===owner.id&&c.zone==='hand'))c.zone='deck';
   for(const c of m.state.cards.filter(c=>c.ownerPlayerId===owner.id&&c.zone==='skill'&&c.instanceId!==friday.instanceId&&pack.rules.cards[c.definitionId]?.playKind==='attack'))c.zone='removed_from_game';
   m.state.round.prioritySeat=owner.seat;
   advanceAbilityPhase(m.state,'action',m.state.round.roundNumber);
   clean(m);
   expect(m.dispatchPlayerAction(owner.id,{type:'skip_normal_move'}).ok).toBe(true);
   playAbilityCardBatch(m.state,owner.id,[{cardInstanceId:friday.instanceId,faceDown:false}]);
   clean(m);
   expect(cardManaCost(m.state,basic.instanceId)).toBe(oldCost+3);
   advanceAbilityPhase(m.state,'preparation',m.state.round.roundNumber+1);
   m.state.round.prioritySeat=owner.seat; clean(m);
   const created=(session:MatchSession)=>session.state.cards.filter(c=>c.definitionId===Life&&c.generatedBy===friday.instanceId);
   expect(created(m)).toHaveLength(0);
   const after=restore(m);
   const command={type:'activate_ability' as const,cardInstanceId:friday.instanceId,abilityId:'sc-molay-2.preparation'};
   expect(after.getPlayerView(owner.id).legalActions).toContainEqual(command);
   expect(after.dispatchPlayerAction(other.id,command).ok).toBe(false);
   if(choice==='activate'){
     const checked=after.dispatchPlayerAction(owner.id,command);expect(checked.ok,JSON.stringify(checked.rejection)).toBe(true);
     const start=after.state.round.startingSeat??1;
     const expected=after.state.players.filter(p=>p.status==='active').sort((a,b)=>Number(a.seat<start)-Number(b.seat<start)||a.seat-b.seat).slice(0,2).map(p=>p.id);
     expect(created(after).map(c=>c.ownerPlayerId)).toEqual(expected);
     expect(created(after).every(c=>c.zone==='attack_area'&&runtime(after).cardState[c.instanceId]?.active===true)).toBe(true);
     expect(after.dispatchPlayerAction(owner.id,command).ok).toBe(false);
   }else{
     expect(after.passPriority(owner.id).ok).toBe(true);
     expect(created(after)).toHaveLength(0);
   }
   const final=restore(after);
   expect(final.state.cards.find(c=>c.instanceId===friday.instanceId)?.zone).toBe('attack_area');
   expect(cardManaCost(final.state,basic.instanceId)).toBe(oldCost+3);
   expect(created(final)).toHaveLength(choice==='activate'?2:0);
 }
});
