import { initializeActionTurns } from '../../src/index';
import { cardTextSuppressionSource } from '../../src/ability/interpreter';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {expect,it} from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import packManifest from '../../../../data/packs/fd-playtest-v1/pack.json';
import {createMatchSession,restoreMatchSession,type MatchSession} from '../../src/match-session';
it('naturally draws Sion from the current official local pack, with no Black Barrel before Mash is admitted',()=>{
 expect(new Set(pack.masters.map(master=>master.id)).size).toBe(pack.masters.length);
 expect(pack.masters.length).toBeGreaterThanOrEqual(30);
 const approvedServantIds=[...packManifest.servantFiles,...(packManifest.authoringServantFiles??[])]
  .map((file:string)=>JSON.parse(readFileSync(resolve(process.cwd(),file),'utf8')).id as string);
 expect(new Set(pack.servants.map(servant=>servant.id)).size).toBe(pack.servants.length);
 expect(pack.servants.map(servant=>servant.id).sort()).toEqual([...approvedServantIds].sort());
 expect(pack.servants.length).toBeGreaterThanOrEqual(108);
 expect(pack.masters.some(m=>m.id==='master.sion')).toBe(true);
 expect(pack.servants.some(x=>x.id==='servant.mash')).toBe(false);
 const auth={persistenceSecret:'sion-admission-fixture',persistenceScope:'sion-admission-fixture'};
 let s:MatchSession|undefined;
 for(let seed=1;seed<22;seed++){
  const g=createMatchSession({eventPoolId:'event-set.witch_on_the_holy_night',seed,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],...auth});
  if(g.state.players.some(p=>p.masterCardId==='master.sion')){s=g;break;}
 }
 if(!s) throw new Error('Sion absent from default selection');
 const p=s.state.players.find(p=>p.masterCardId==='master.sion')!;
 expect(s.state.players).toHaveLength(7);
 expect(s.state.cards.some(c=>c.definitionId==='master.sion.skill.s17')).toBe(false);
 for(let i=1;i<=3;i++){
  for(let n=0;n<50;n++){
   const r=s.state.abilityRuntime!;
   const d=r.pendingDecision;
   if(d?.controllerId===p.id && d.context.abilityId==='sion.s1.training')break;
   const w=r.responseWindows[0];
   if(!d&&!w)break;
   const result=d
    ? s.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)})
    : s.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
   expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  const d=s.getPlayerView(p.id).legalActions.find(a=>a.type==='choose_target');
  expect(d?.candidates.length,JSON.stringify({p,others:s.state.players.map(p=>p.masterCardId),phase:s.state.round,pending:s.state.abilityRuntime?.pendingDecision?.context,events:s.state.abilityRuntime?.events.slice(0,12),skills:s.state.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='skill').map(c=>c.definitionId)})).toBe(4-i);
  if(!d)throw new Error('No setup decision');
  const reply=s.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:d.decisionId,selectedIds:d.candidates.slice(0,d.min)});
  expect(reply.ok,JSON.stringify(reply.rejection)).toBe(true);
  s=restoreMatchSession(s.serializeSession(),auth);
 }
 expect(s.state.cards.filter(c=>c.ownerPlayerId===p.id&&s!.state.abilityRuntime?.cardState[c.instanceId]?.trainingCover)).toHaveLength(3);
});


function sionXpFacts(room:MatchSession,viewer:string) {
 return room.getClientProjection(viewer).logs.flatMap(log=>{
   const facts=log.payload?.automaticFacts;
   return Array.isArray(facts)?facts.filter(f=>f.change?.kind==='sion_experience'):[];
 });
}
const sionCoverAuth={persistenceSecret:'native-sion-cover-test',persistenceScope:'native-sion-cover-test'};
function createSionCovers(choose: (s: MatchSession, owner: string, index: number)=>void = ()=>{}) {
 const masters=['master.sion','master.alice','master.akiha','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
 const humanPlayerIds=masters.map((_,i)=>'p'+(i+1));
 const startingServantIds=Object.entries(pack.rules.decks).filter(([,d])=>d.length===12).slice(0,7).map(([id])=>id);
 const room=createMatchSession({seed:17,startingMasterIds:masters,startingServantIds,humanPlayerIds,...sionCoverAuth});
 const owner=room.state.players.find(p=>p.masterCardId==='master.sion')!;
 let index=0;
 for(let i=0;i<50;i++){
  const {pendingDecision:d,responseWindows:[w]}=room.state.abilityRuntime!;
  if(!d&&!w)break;
  if(d?.context.abilityId==='sion.s1.training') choose(room,owner.id,index++);
  const result=d ? room.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(-d.min)})
    : room.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 expect(index).toBe(3);
 return {room,owner,covers:room.state.cards.filter(c=>room.state.abilityRuntime!.cardState[c.instanceId]?.trainingCover)};
}
it('labels each owner-only choice and projects three distinct covers with independent experience',()=>{
 const names=['迦勒底·图书馆','迦勒底·食堂','迦勒底·体育馆'];
 const {room,owner,covers}=createSionCovers((s,p,i)=>{
  const d=s.getClientProjection(p).view.pendingDecision;
  expect(d?.trainingCoverName).toBe(names[i]);
  expect(s.getClientProjection('spectator').view.pendingDecision).toBeUndefined();
 });
 const own=room.getClientProjection(owner.id).view.cards.filter(c=>c.trainingCover);
 expect(own).toHaveLength(3);
 expect(new Set(own.map(c=>c.trainingCover?.coveredInstanceId)).size).toBe(3);
 expect(own.map(c=>c.trainingCover?.experience)).toEqual([0,0,0]);
 expect(covers).toHaveLength(3);
 expect(room.getClientProjection('spectator').view.cards.every(c=>!c.trainingCover)).toBe(true);
},20_000);
it('never offers or accepts direct/staged plays of a school or its covered original',()=>{
 const fixture=createSionCovers();
 const {owner,covers}=fixture;
 const room=restoreMatchSession(fixture.room.serializeSession(),sionCoverAuth);
 const s=room.state;
 for(const p of s.players) p.locationId='shinto';
 Object.assign(s.round,{activePhase:'action',prioritySeat:owner.seat,startingSeat:owner.seat});
 s.players.find(p=>p.id===owner.id)!.mana=12;
 initializeActionTurns(s);
 expect(room.dispatchPlayerAction(owner.id,{type:'skip_normal_move'}).ok).toBe(true);
 const originals=covers.map(c=>s.abilityRuntime!.cardState[c.instanceId]!.trainingCover!.coveredInstanceId);
 for(const id of [...covers.map(c=>c.instanceId),...originals]) {
  expect(room.getPlayerView(owner.id).legalActions.filter(a=>'cardInstanceId' in a && a.cardInstanceId===id &&
     ['play_card','stage_attack_card','activate_ability'].includes(a.type)),id).toEqual([]);
  expect(room.dispatchPlayerAction(owner.id,{type:'play_card',cardInstanceId:id}).ok,id).toBe(false);
  expect(room.dispatchPlayerAction(owner.id,{type:'stage_attack_card',cardInstanceId:id,faceDown:false}).ok,id).toBe(false);
 }
},20_000);

it.each([[2,1],[3,1],[4,2]])('uses each complete pair of Library and Gym experience (%i XP grants %i rewards)',(xp,count)=>{
 const {room,owner,covers}=createSionCovers();
 const s=room.state, pid=owner.id;
 const p=s.players.find(p=>p.id===pid)!;
 const library=covers.find(c=>c.definitionId==='master.sion.skill.s2')!;
 const cafeteria=covers.find(c=>c.definitionId==='master.sion.skill.s3')!;
 const gym=covers.find(c=>c.definitionId==='master.sion.skill.s4')!;
 const core=s.cards.find(c=>c.definitionId==='master.sion.skill.s1'&&c.ownerPlayerId===pid)!;
 s.abilityRuntime!.cardState[library.instanceId]!.sionLibraryExperience=xp;
 s.abilityRuntime!.cardState[gym.instanceId]!.sionGymExperience=xp;
 const activate=(abilityId:string)=>room.dispatchPlayerAction(pid,{type:'activate_ability',cardInstanceId:core.instanceId,abilityId});
 Object.assign(s.round,{roundNumber:2,activePhase:'action',prioritySeat:p.seat,startingSeat:p.seat});
 expect(activate('sion.s1.train-library').ok).toBe(false);
 expect(activate('sion.s1.train-gym').ok).toBe(false);
 Object.assign(room.state.round,{activePhase:'preparation',prioritySeat:p.seat});
 expect(room.getPlayerView(pid).cards.filter(c=>c.trainingCover).map(c=>c.trainingCover!.experience).sort()).toEqual([0,xp,xp]);
 const projected=room.getPlayerView(pid).cards;
 expect(projected.find(c=>c.instanceId===library.instanceId)?.trainingCover).toMatchObject({
   trainingRewardCount:count,nextRewardAt:2*(count+1),preparationAbilityId:'sion.s1.train-library'});
 expect(projected.find(c=>c.instanceId===gym.instanceId)?.trainingCover).toMatchObject({
   trainingRewardCount:count,nextRewardAt:2*(count+1),preparationAbilityId:'sion.s1.train-gym'});
 expect(activate('sion.s1.train-library').ok).toBe(true);
 expect(room.state.abilityRuntime!.cardState[library.instanceId]!.permanentTrainingCostReduction).toBe(count);
 expect(activate('sion.s1.train-gym').ok).toBe(true);
 for(let i=0;i<count;i++){
  const d=room.getPlayerView(pid).pendingDecision!;
  expect(d.candidates).toContain('power');
  expect(room.dispatchPlayerAction(pid,{type:'choose_target',decisionId:d.id,selectedIds:['power']}).ok).toBe(true);
 }
 const gone=room.state.cards.filter(c=>[library.instanceId,gym.instanceId].includes(c.instanceId));
 expect(gone.map(c=>c.zone)).toEqual(['removed_from_game','removed_from_game']);
 expect(room.state.abilityRuntime!.cardState[gym.instanceId]!.permanentPowerBonus).toBe(count);
 expect(room.getPlayerView(pid).cards.filter(c=>c.trainingCover).map(c=>c.instanceId)).toEqual([cafeteria.instanceId]);
 expect(activate('sion.s1.train-library').ok).toBe(false);
 expect(activate('sion.s1.train-gym').ok).toBe(false);
},20_000);

it.each([[8,9,1],[12,12,0]])('only awards Cafeteria XP for an opponent whose mana actually increases (%i → %i)',(before,after,xp)=>{
 const {room,owner,covers}=createSionCovers();
 const s=room.state, pid=owner.id;
 const rival=s.players.find(p=>p.id!==pid)!;
 const p=s.players.find(p=>p.id===pid)!;
 for(const player of s.players){ player.locationId='miyama_town'; player.mana=8; }
 p.locationId=rival.locationId='shinto';
 rival.mana=before;
 const school=covers.find(c=>c.definitionId==='master.sion.skill.s3')!;
 const act={type:'activate_ability',cardInstanceId:school.instanceId,abilityId:'sion.s3.cafeteria'} as const;
 Object.assign(s.round,{activePhase:'preparation',prioritySeat:p.seat,startingSeat:p.seat});
 expect(room.dispatchPlayerAction(pid,act).ok).toBe(false);
 Object.assign(room.state.round,{activePhase:'battle',prioritySeat:p.seat});
 expect(room.state.players.find(p=>p.id===pid)!.mana).toBe(8);
 expect(room.dispatchPlayerAction(pid,act).ok).toBe(true);
 expect(room.state.players.find(p=>p.id===pid)!.mana).toBe(9);
 expect(room.state.players.find(p=>p.id===rival.id)!.mana).toBe(after);
 expect(room.state.abilityRuntime!.cardState[school.instanceId]!.sionCafeteriaExperience??0).toBe(xp);
 expect(room.getPlayerView(pid).cards.find(c=>c.instanceId===school.instanceId)?.trainingCover?.experience).toBe(xp);
 expect(room.dispatchPlayerAction(pid,act).ok).toBe(false);
 const facts=sionXpFacts(room,pid);
 expect(facts).toHaveLength(xp);
 if(xp) expect(facts[0]).toMatchObject({sourceCardName:'迦勒底·食堂',audience:'owner',
   change:{kind:'sion_experience',before:0,after:1,delta:1}});
 const restored=restoreMatchSession(room.serializeSession(),sionCoverAuth);
 expect(sionXpFacts(restored,pid)).toEqual(facts);
 const replay=restored.getClientProjection(pid).replay;
 expect(restored.restoreToCheckpoint(replay[replay.length-1]!.id)).toBe(true);
 expect(sionXpFacts(restored,pid)).toEqual(facts);
 for(const v of [rival.id,'spectator']) {
  expect(sionXpFacts(restored,v)).toEqual([]);
  const raw=JSON.stringify(restored.getClientProjection(v).logs);
  expect(raw).not.toContain('sion_training_experience');
  for(const fact of facts) expect(raw).not.toContain(String(fact.id).split(':auto:')[0]+'"');
 }
},20_000);

it('records only a same-location first True Name release while Library remains attached',()=>{
 const {room,owner,covers}=createSionCovers();
 const s=room.state,pid=owner.id;
 const library=covers.find(c=>c.definitionId==='master.sion.skill.s2')!;
 const core=s.cards.find(c=>c.definitionId==='master.sion.skill.s1'&&c.ownerPlayerId===pid)!;
 const artoriac=s.players.find(p=>p.servantCardId==='servant.artoriac')!;
 const another=s.players.find(p=>p.servantCardId==='servant.artoria-alt')!;
 const mine=s.players.find(p=>p.id===pid)!;
 for(const p of s.players){ p.locationId='shinto';p.mana=12; }
 s.currentSituationModifiers=[];s.eventPlacements=[];
 const acc=()=>s.abilityRuntime!.cardState[library.instanceId]!.sionLibraryExperience??0;
 const dispatch=(id:string,c:Parameters<typeof room.dispatchPlayerCommand>[1])=>{
  const a=room.dispatchPlayerCommand(id,c);expect(a.ok,JSON.stringify({c,rejection:a.rejection})).toBe(true);
 };
 const reveal=(p:typeof artoriac,skillId:string)=>{
  const skill=s.cards.find(c=>c.ownerPlayerId===p.id && c.definitionId===skillId)!;
  const buddy=s.cards.find(c=>c.ownerPlayerId===p.id&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  Object.assign(s.round,{activePhase:'action',prioritySeat:p.seat,startingSeat:p.seat});
  initializeActionTurns(s);
  dispatch(p.id,{type:'skip_normal_move'});
  dispatch(p.id,{type:'stage_attack_card',cardInstanceId:skill.instanceId});
  dispatch(p.id,{type:'stage_attack_card',cardInstanceId:buddy.instanceId,faceDown:true});
  dispatch(p.id,{type:'confirm_staged_attack'});
 };
 const before=mine.vp;
 reveal(artoriac,'servant.artoriac.skill.sc-artoriac-1');
 expect(acc()).toBe(1);
 expect(room.state.players.find(p=>p.id===pid)!.vp-before).toBe(1);
 const facts=sionXpFacts(room,pid);
 expect(facts).toHaveLength(1);
 expect(facts[0]).toMatchObject({sourceCardName:'迦勒底·图书馆',audience:'owner',
   change:{kind:'sion_experience',before:0,after:1,delta:1}});
 const restored=restoreMatchSession(room.serializeSession(),sionCoverAuth);
 expect(sionXpFacts(restored,pid)).toEqual(facts);
 expect(restored.getPlayerView(pid).cards.find(c=>c.instanceId===library.instanceId)?.trainingCover?.experience).toBe(1);
 for(const viewer of [artoriac.id,'spectator']) {
  const publicSchool=restored.getPlayerView(viewer).cards.find(c=>c.instanceId===library.instanceId);
  expect(publicSchool?.definitionId).toBe(library.definitionId);
  expect(publicSchool?.trainingCover).toBeUndefined();
 }
 Object.assign(s.round,{roundNumber:s.round.roundNumber+1,activePhase:'preparation',prioritySeat:mine.seat});
 dispatch(pid,{type:'activate_ability',cardInstanceId:core.instanceId,abilityId:'sion.s1.train-library'});
 expect(s.cards.find(c=>c.instanceId===library.instanceId)?.zone).toBe('removed_from_game');
 reveal(another,'servant.artoria-alt.skill.sc-artoria-alt-1');
 expect(acc()).toBe(1);
 expect(room.state.players.find(p=>p.id===pid)!.vp-before).toBe(1);
 expect(sionXpFacts(room,pid)).toEqual(facts);
 for(const v of [artoriac.id,another.id,'spectator']) expect(sionXpFacts(room,v)).toEqual([]);
},20_000);

it('preserves restored physical training suppression and rechecks the live school pairing',()=>{
 const {room,owner,covers}=createSionCovers();
 const restored=restoreMatchSession(room.serializeSession(),sionCoverAuth);
 const s=restored.state;
 const school=s.cards.find(c=>c.instanceId===covers[0]!.instanceId)!;
 const target=s.abilityRuntime!.cardState[school.instanceId]!.trainingCover!.coveredInstanceId;
 const read=()=>cardTextSuppressionSource(s,target)?.card.instanceId;
 expect(read()).toBe(school.instanceId);
 restored.getClientProjection(owner.id);
 const zone=school.zone;
 school.zone='removed_from_game';
 expect(read()).toBeUndefined();
 restored.getClientProjection('spectator:perf');
 school.zone=zone;
 expect(read()).toBe(school.instanceId);
 expect(cardTextSuppressionSource(s,school.instanceId)).toBeUndefined();
});
