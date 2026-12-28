import {createMatchRoom,restoreMatchRoom} from '../match-room';
import {HeuristicPolicy} from '../ai/index';
import {expect,it,vi} from 'vitest';
import {createMatchSession,restoreMatchSession,type MatchSession} from '../match-session';

const config={
 seed:73,
 preserveRosterOrder:true,
 startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
 startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
 humanPlayerId:'p7',
 humanPlayerIds:['p7'],
 persistenceSecret:'fd-solo-smoke-local-secret',
 persistenceScope:'fd-solo-smoke-local-scope',
};

function arrangeAdvance(session:MatchSession) {
 const s=session.state;
 for(let i=0;i<12;i++){
  const r=s.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
  if(!d&&!w)break;
  const result=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 s.round.activePhase='advance';s.round.prioritySeat=1;
 for(const p of s.players)delete p.locationId;
}

it('one AI step consumes one projected legal decision; never exposes another seat hand or advances a human',()=>{
 const observed: string[]=[];
 const handPairs: string[][]=[];
 const session=createMatchSession({...config,aiSeatConfigs:{p1:{difficulty:'advanced',archetype:'control'}},aiPolicy:{
  decide(input) {
   observed.push(input.playerId);
   handPairs.push(input.view.cards.filter(c=>c.zone==='hand').map(c=>c.ownerPlayerId));
   expect(input.config.difficulty).toBe('advanced');
   expect(input.matchView.view).toBe(input.view);
   const deploy=input.view.legalActions.find(a=>a.type==='deploy_player')!;
   expect(deploy).toBeDefined();
   return {command:deploy,reasonCode:'test_deploy'};
  }
 }});
 arrangeAdvance(session);
 const initial=session.state.abilityRuntime!.revision;
 expect(session.stepAiOnce()).toMatchObject({acted:true,playerId:'p1',actionType:'deploy_player'});
 expect(observed).toEqual(['p1']);
 expect(handPairs[0]?.every(id=>id==='p1')).toBe(true);
 expect(session.state.abilityRuntime!.revision).toBeGreaterThan(initial);
 expect(session.state.players.find(p=>p.id==='p1')?.locationId).toBeDefined();
 expect(session.state.players.filter(p=>p.id!=='p1').every(p=>p.locationId===undefined)).toBe(true);
 session.state.round.prioritySeat=7;
 expect(session.stepAiOnce()).toMatchObject({acted:false,pauseReason:'human_input'});
 expect(observed).toEqual(['p1']);
});

it('restores opted-in stock AI difficulty without allowing unsigned configuration changes',()=>{
 const session=createMatchSession({...config,aiSeatConfigs:{p1:{difficulty:'advanced',archetype:'control'}}});
 const snapshot=session.serializeSession();
 const saved=restoreMatchSession(snapshot,config);
 expect(saved.getAiSeatConfig('p1')).toEqual({difficulty:'advanced',archetype:'control'});
 expect(saved.getAiSeatConfig('p2')).toEqual({difficulty:'standard'});
 const altered=structuredClone(snapshot);
 const opening=altered.logs.find(entry=>entry.type==='session_start')!;
 (opening.payload!.soloAiSeatConfigs as Record<string,{difficulty:string}>).p1!.difficulty='novice';
 expect(()=>restoreMatchSession(altered,config)).toThrow(/authority/);
});

it('drives real deployment, action and battle to a completed first round with the stock policy',()=>{
 const session=createMatchSession({...config,aiSeatConfigs:{p1:{difficulty:'standard'},p2:{difficulty:'novice'},p3:{difficulty:'advanced'}}});
 const result=session.runFullMatch({maxRounds:1});
 expect(result,JSON.stringify(session.logs.slice(-10))).toBe('round_end');
 expect(session.logs.some(e=>e.type==='battle_resolved')).toBe(true);
 expect(session.logs.some(e=>e.type==='ai_decision')).toBe(true);
},45000);

it.runIf(process.env.FD_SOLO_AI_FULL_MATCH==='1')('plays a full seven-seat, eleven-round solo policy game',async()=>{
 const session=createMatchSession({...config,aiSeatConfigs:{p1:{difficulty:'standard'},p2:{difficulty:'novice'},p3:{difficulty:'advanced'}},autoSkipAiHostDirectives:true});
 for(let round=1;round<=11;round++){
  const result=session.runFullMatch({maxRounds:round});
  expect(result,JSON.stringify({round:session.state.round,rejection:session.rejection,log:session.logs.slice(-12)})).toBe(round===11?'match_complete':'round_end');
  // Yield between rounds so Vitest's worker can report progress.
  await new Promise<void>(resolve=>setTimeout(resolve,0));
 }
 expect(session.logs.filter(e=>e.type==='standard_round_end_resolved').map(e=>e.round)).toEqual([1,2,3,4,5,6,7,8,9,10,11]);
 expect(session.projectToClientState('p7').outcome).toBeDefined();
},240000);

it('applies only host-selected lobby AI seats and preserves the manual local room across signed restore',()=>{
 const room=createMatchRoom({roomId:'solo-manual-test',seed:73,emptySeats:true,manualAiSteps:true,hostClientId:'host',soloDefaultAiConfig:{difficulty:'novice'}});
 room.manageBotSeat('host','fill_all');
 room.joinRoom({clientId:'watcher',displayName:'Watcher',role:'spectator'});
 expect(()=>room.setAiSeatConfig('watcher',2,{difficulty:'advanced'})).toThrow(/Host/);
 expect(()=>room.setAiSeatConfig('host',1,{difficulty:'advanced'})).toThrow(/AI seat/);
 room.setAiSeatConfig('host',2,{difficulty:'advanced',archetype:'control'});
 const before=room.serializeRoom();
 expect(()=>room.setAllAiDifficulty('watcher','standard')).toThrow(/Host/);
 expect(()=>room.setAllAiDifficulty('host','wrong')).toThrow();
 expect(room.serializeRoom().seats).toEqual(before.seats);
 const changed=restoreMatchRoom(before,room.getPersistenceContext());
 changed.setAllAiDifficulty('host','standard');
 const copy=restoreMatchRoom(changed.serializeRoom(),changed.getPersistenceContext());
 copy.manageBotSeat('host','remove',3);
 copy.manageBotSeat('host','add',3);
 expect(copy.getProjection('host').seats.filter(s=>s.controller==='ai').map(s=>s.aiConfig?.difficulty)).toEqual(Array(6).fill('standard'));
 expect(copy.getProjection('host').seats[1]?.aiConfig?.archetype).toBe('control');
 copy.setAllAiDifficulty('host','advanced');
 expect(copy.getProjection('host').aiDifficulty).toBe('advanced');
 room.startMatch('host');
 expect(room.session!.getAiSeatConfig('p2')).toEqual({difficulty:'advanced',archetype:'control'});
 expect(room.session!.getAiSeatConfig('p3')).toEqual({difficulty:'novice'});
 expect(()=>room.setAllAiDifficulty('host','standard')).toThrow(/locked/);
 expect(()=>room.setAiSeatConfig('host',2,{difficulty:'novice'})).toThrow(/locked/);
 expect(()=>room.stepSoloAi('watcher')).toThrow(/Host/);
 room.setSoloAiHostSkip('host',true);
 const snapshot=room.serializeRoom(),saved=restoreMatchRoom(snapshot,room.getPersistenceContext());
 expect(saved.manualAiSteps).toBe(true);
 expect(saved.session?.getAutoSkipAiHostDirectives()).toBe(true);
 expect(()=>restoreMatchRoom({...snapshot,manualAiSteps:false},room.getPersistenceContext())).toThrow(/stepping mode/);
});

it('clears a bot profile when the seat is vacated or claimed by a human',()=>{
 const room=createMatchRoom({roomId:'solo-ai-seat-reset',emptySeats:true,hostClientId:'host'});
 const seat=(n:number)=>room.getProjection('host').seats.find(s=>s.seat===n)!;
 room.manageBotSeat('host','fill_all');
 room.setAiSeatConfig('host',2,{difficulty:'advanced',archetype:'control'});
 room.manageBotSeat('host','remove',2);
 expect(seat(2)).toMatchObject({controller:'empty'});
 expect(seat(2).aiConfig).toBeUndefined();
 room.manageBotSeat('host','add',2);
 expect(seat(2).aiConfig).toEqual({difficulty:'standard'});
 room.setAiSeatConfig('host',3,{difficulty:'novice'});
 room.joinRoom({clientId:'guest',displayName:'Guest'});
 room.selectSeat('guest',3);
 expect(seat(3)).toMatchObject({controller:'human'});
 expect(seat(3).aiConfig).toBeUndefined();
 room.leaveSeat('guest');
 room.manageBotSeat('host','add',3);
 expect(seat(3).aiConfig).toEqual({difficulty:'standard'});
});

it('starts managed remote bots on the heuristic policy with independent seat settings',()=>{
 const room=createMatchRoom({roomId:'managed-bots',emptySeats:true,seed:73,hostClientId:'host'});
 room.manageBotSeat('host','add',2);
 room.setAiSeatConfig('host',2,{difficulty:'advanced',archetype:'control'});
 room.manageBotSeat('host','fill_all');
 room.setAiSeatConfig('host',3,{difficulty:'novice'});
 room.startMatch('host');
 expect(room.session?.usesSoloAiPolicy()).toBe(true);
 expect(room.session?.getAiSeatConfig('p2')).toEqual({difficulty:'advanced',archetype:'control'});
 expect(room.session?.getAiSeatConfig('p3')).toEqual({difficulty:'novice'});
 expect(room.session?.getAiSeatConfig('p4')).toEqual({difficulty:'standard'});
 expect(()=>room.setAiSeatConfig('host',2,{difficulty:'novice'})).toThrow(/locked/);
});

function astolfoBattle() {
 const session=createMatchSession({...config,manualAiSteps:true,humanPlayerId:'p1',humanPlayerIds:['p1'],
  aiSeatConfigs:{p2:{difficulty:'standard'}},
  startingMasterIds:config.startingMasterIds.map((id,i)=>i===1?'master.amakusa':id),
  startingServantIds:config.startingServantIds.map((id,i)=>i===1?'servant.astolfo':id)});
 arrangeAdvance(session);
 const s=session.state;
 Object.assign(s.round,{roundNumber:2,activePhase:'battle',prioritySeat:2});
 for(const p of s.players)p.locationId='miyama_town';
 s.players[1]!.mana=6;
 const source=s.cards.find(c=>c.definitionId==='servant.astolfo.skill.sc-astolfo-3')!;
 Object.assign(source,{zone:'attack_area',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState[source.instanceId]={active:true,faceDown:false,playedRound:2,revealedByFaceUpPlay:true};
 return {session,s,source};
}

it('R2 Amakusa closes Casseur de Logistille and passes battle priority without an unplayed flute',()=>{
 const {session,s,source}=astolfoBattle();
 for(const actionType of ['activate_ability','choose_target','choose_target']){
  expect(session.stepAiOnce(true)).toMatchObject({acted:true,playerId:'p2',actionType});
 }
 expect(s.players[1]!.mana).toBe(3);
 expect(s.abilityRuntime!.cardState[source.instanceId]?.active).toBe(false);
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(session.projectToClientState('p2').view.legalActions).not.toContainEqual(expect.objectContaining({abilityId:'panic-flute-close-to-one'}));
 expect(session.stepAiOnce(true)).toMatchObject({acted:true,actionType:'pass_turn'});
 expect(s.round.prioritySeat).toBe(3);
 for(let i=0;i<12 && s.round.activePhase==='battle';i++)expect(session.stepAiOnce(true).acted).toBe(true);
 expect(s.round.activePhase).toBe('round_end');
});

it.each(['throw','empty','reject'])('AI recovers from %s during a mandatory target choice',fault=>{
 const {session,s}=astolfoBattle();
 expect(session.stepAiOnce(true).actionType).toBe('activate_ability');
 const id=s.abilityRuntime!.pendingDecision!.id;
 const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
 const spy=vi.spyOn(HeuristicPolicy.prototype,'decide').mockImplementationOnce(()=>{
  if(fault==='throw')throw new Error('policy');
  if(fault==='empty')return undefined as never;
  return {command:{type:'choose_target',decisionId:id,selectedIds:['invalid']},reasonCode:'target.select'};
 });
 try {
  expect(session.stepAiOnce(true)).toMatchObject({acted:true,playerId:'p2',actionType:'choose_target'});
  expect(warn).toHaveBeenCalled();
  expect(s.abilityRuntime!.pendingDecision?.id).not.toBe(id);
  expect(session.stepAiOnce(true).acted).toBe(true);
  expect(s.players[1]!.mana).toBe(3);
 } finally {spy.mockRestore();warn.mockRestore();}
});

it('tries another projected payment when the first fallback is refused',()=>{
 const {session,s}=astolfoBattle();
 expect(session.stepAiOnce(true).actionType).toBe('activate_ability');
 expect(session.stepAiOnce(true).actionType).toBe('choose_target');
 const decision=s.abilityRuntime!.pendingDecision!;
 expect(decision.candidates).toEqual(['pay_alone','ask_volunteers']);
 const dispatch=session.dispatchPlayerAction.bind(session);
 const refuse=vi.spyOn(session,'dispatchPlayerAction').mockImplementationOnce(playerId=>
  dispatch(playerId,{type:'choose_target',decisionId:decision.id,selectedIds:['invalid']}));
 const policy=vi.spyOn(HeuristicPolicy.prototype,'decide').mockImplementationOnce(()=>{throw new Error('policy');});
 const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
 try {
  expect(session.stepAiOnce(true)).toMatchObject({acted:true,playerId:'p2',actionType:'choose_target'});
  expect(refuse).toHaveBeenLastCalledWith('p2',expect.objectContaining({selectedIds:['ask_volunteers']}));
  expect(s.abilityRuntime!.pendingDecision?.id).not.toBe(decision.id);
 } finally {warn.mockRestore();policy.mockRestore();refuse.mockRestore();}
});
