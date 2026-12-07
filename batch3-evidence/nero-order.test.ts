
import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {orderedRoundPlayers} from '../packages/rules/src/ability/interpreter';
const abilityId='sc-nero-3.emperor-privilege';
async function setup(mana?:number) {
 const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
 vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
 const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.arthur','servant.tristan','servant.nero','servant.iskandar','servant.cu','servant.chiron','servant.sitonai'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const player=m.state.players.find(p=>p.servantCardId==='servant.nero')!;
 const source=m.state.cards.find(c=>c.ownerPlayerId===player.id&&c.definitionId.endsWith('sc-nero-3'))!;
 for(let n=0;n<20&&m.state.round.activePhase==='round_start';n++){
  const w=m.state.abilityRuntime!.responseWindows[0];
  if(w)expect(m.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
  else m.runUntilHumanInputOrRoundEnd();
 }
 expect(m.state.round.activePhase).toBe('preparation');
 for(let n=0;n<7&&m.state.round.prioritySeat!==player.seat;n++)m.advanceToNextDecision();
 expect(m.state.round.prioritySeat).toBe(player.seat);
 if(mana!==undefined)m.state.players.find(p=>p.id===player.id)!.mana=mana;
 return {m,player,source,restoreMatchSession};
}
it.each(['first','last'] as const)('moves Nero to %s only after preparation and spends exactly two',async position=>{
 const {m,player,source,restoreMatchSession}=await setup();
 const before=orderedRoundPlayers(m.state).map(p=>p.id);
 const mana=m.state.players.find(p=>p.id===player.id)!.mana;
 const a={type:'activate_ability',cardInstanceId:source.instanceId,abilityId} as const;
 expect(m.getPlayerView(player.id).legalActions).toContainEqual(a);
 let r=m.dispatchPlayerAction(player.id,a);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 expect(m.state.players.find(p=>p.id===player.id)!.mana).toBe(mana);
 const pendingRestore=restoreMatchSession(m.serializeSession());
 const d=m.getPlayerView(player.id).pendingDecision!;
 expect(pendingRestore.getPlayerView(player.id).pendingDecision?.id).toBe(d.id);
 expect(d.candidates).toEqual(['first','last']);
 expect(m.getPlayerView(before.find(id=>id!==player.id)!).pendingDecision).toBeUndefined();
 expect(m.dispatchPlayerAction(player.id,{type:'choose_target',decisionId:d.id,selectedIds:['other']}).ok).toBe(false);
 r=m.dispatchPlayerAction(player.id,{type:'choose_target',decisionId:d.id,selectedIds:[position]});
 expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 expect(m.state.players.find(p=>p.id===player.id)!.mana).toBe(mana-2);
 expect(orderedRoundPlayers(m.state).map(p=>p.id)).toEqual(before);
 expect(m.dispatchPlayerAction(player.id,a).ok).toBe(false);
 const signed=restoreMatchSession(m.serializeSession());
 expect(orderedRoundPlayers(signed.state).map(p=>p.id)).toEqual(before);
 const rest=before.filter(id=>id!==player.id);

 for(let n=0;n<7&&m.state.round.activePhase==='preparation';n++)m.advanceToNextDecision();
 expect(m.state.round.activePhase).toBe('advance');
 expect(restoreMatchSession(m.serializeSession()).state.round.prioritySeat).toBe(m.state.round.prioritySeat);

 const expected=position==='first'?[player.id,...rest]:[...rest,player.id];
 expect(orderedRoundPlayers(m.state).map(p=>p.id)).toEqual(expected);
 for(const id of expected){
   expect(m.state.players.find(p=>p.seat===m.state.round.prioritySeat)?.id).toBe(id);
   if(id!==expected.at(-1))m.advanceToNextDecision();
 }
 m.state.round.roundNumber++;
 expect(orderedRoundPlayers(m.state).map(p=>p.id)).toEqual(before);
});
it('does not offer the order change with only one mana',async()=>{
 const {m,player,source}=await setup(1);
 const a={type:'activate_ability',cardInstanceId:source.instanceId,abilityId} as const;
 expect(m.getPlayerView(player.id).legalActions).not.toContainEqual(a);
 expect(m.dispatchPlayerAction(player.id,a).ok).toBe(false);
});
