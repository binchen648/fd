import officialPackManifest from '../../../../data/packs/fd-playtest-v1/pack.json';
const officialRosterSize = officialPackManifest.masterFiles.length + officialPackManifest.authoringMasterFiles.length;

import {expect,it} from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {createMatchSession,restoreMatchSession,type MatchSession} from '../../src/match-session';
import {createMatchRoom,restoreMatchRoom} from '../../src/match-room';

const auth={persistenceSecret:'independent-master-roster-review',persistenceScope:'independent-master-roster-review'};
const humans=['p1','p2','p3','p4','p5','p6','p7'];
const seen=new Map<string,{seed:number;playerId:string}>();
const draftOnly='master.u-olga-marie';
const implicitMasters=pack.masters.filter(master=>master.id!==draftOnly);
it('matches unique definitions and resolves all referenced cards',()=>{
 expect(pack.masters.length).toBeGreaterThanOrEqual(30);
 expect(new Set(pack.masters.map(x=>x.id)).size).toBe(pack.masters.length);
 expect(new Set(pack.masters.map(x=>x.id)).size).toBe(officialRosterSize);
 const ids=new Set(pack.cards.map(x=>x.id as string));
 for(const m of pack.masters){
  for(const id of [m.overviewCardId,...m.skillCardIds,...m.commandSpellCardIds])expect(ids.has(id),m.id+' -> '+id).toBe(true);
 }
});
it('samples every implicit seven-player fallback master without forcing master IDs',()=>{
 for(let index=1;index<=96&&seen.size<implicitMasters.length;index++){
  const seed=Math.imul(index,0x9e3779b1)>>>0;
  const s=createMatchSession({eventPoolId:'event-set.witch_on_the_holy_night',seed,humanPlayerIds:humans,...auth});
  for(const p of s.state.players)if(p.masterCardId&&!seen.has(p.masterCardId))seen.set(p.masterCardId,{seed,playerId:p.id});
 }
 expect([...seen.keys()].sort()).toEqual(implicitMasters.map(x=>x.id).sort());
});
for(const m of implicitMasters)it(m.id+' joins and survives signed reload from its naturally drawn roster',()=>{
 const rec=seen.get(m.id);
 if(!rec)throw new Error(m.id+' absent from natural pool');
 const s=createMatchSession({eventPoolId:'event-set.witch_on_the_holy_night',seed:rec.seed,humanPlayerIds:humans,...auth});
 const r:MatchSession=restoreMatchSession(s.serializeSession(),auth);
 expect(r.state.players.find(p=>p.id===rec.playerId)?.masterCardId).toBe(m.id);
 expect(r.state.players).toHaveLength(7);
 expect(r.state.cards.map(c=>[c.instanceId,c.definitionId,c.zone]).sort()).toEqual(s.state.cards.map(c=>[c.instanceId,c.definitionId,c.zone]).sort());
 for(const p of r.state.players)expect(()=>r.getPlayerView(p.id)).not.toThrow();
});
it('deals U-Olga through room draft choices and restores its real opening apostles',()=>{
 const clients=['host','guest-2','guest-3','guest-4','guest-5','guest-6','guest-7'];
 const draft=(seed:number)=>{
  const room=createMatchRoom({roomId:'master-30-u-olga-'+seed,seed,emptySeats:true,hostClientId:'host'});
  for(const [index,clientId] of clients.entries()){
   if(index===0)continue;
   room.joinRoom({clientId,displayName:clientId});
   room.selectSeat(clientId,index+1);
   room.setSeatReady(clientId,true);
  }
  room.startDraft('host',{masterChoiceCount:4});
  return room;
 };
 let chosen:ReturnType<typeof draft>|undefined;
 for(let seed=1;seed<=32&&!chosen;seed++){
  const room=draft(seed);
  if(clients.some(clientId=>room.getProjection(clientId).draft!.myDraft!.masterChoices.includes(draftOnly)))chosen=room;
 }
 expect(chosen).toBeDefined();
 const loaded=restoreMatchRoom(chosen!.serializeRoom(),chosen!.getPersistenceContext());
 const alienClient=clients.find(clientId=>loaded.getProjection(clientId).draft!.myDraft!.masterChoices.includes(draftOnly))!;
 expect(alienClient).toBeDefined();
 for(const clientId of clients){
  const choices=loaded.getProjection(clientId).draft!.myDraft!;
  const master=clientId===alienClient?draftOnly:choices.masterChoices.find(id=>id!==draftOnly)!;
  expect(master).toBeDefined();
  loaded.pickDraftMaster(clientId,master);
  loaded.pickDraftServant(clientId,choices.servantChoices[0]!);
 }
 const live=loaded.session!;
 const aliens=live.state.players.filter(p=>p.masterCardId===draftOnly);
 expect(aliens).toHaveLength(1);
 expect(live.state.players).toHaveLength(7);
 const alien=aliens[0]!.id;
 const apostles=['douman','muramasa','rasputin'].map(x=>draftOnly+'.skill.apostle-'+x);
 const openingSkills=(s:MatchSession)=>s.state.cards.filter(c=>apostles.includes(c.definitionId))
  .map(c=>[c.definitionId,c.ownerPlayerId,c.controllerPlayerId,c.zone]).sort();
 expect(openingSkills(live)).toEqual(apostles.map(id=>[id,alien,alien,'skill']));
 const restored=restoreMatchRoom(loaded.serializeRoom(),loaded.getPersistenceContext()).session!;
 expect(restored.state.players).toHaveLength(7);
 expect(restored.state.players.find(p=>p.id===alien)?.masterCardId).toBe(draftOnly);
 expect(openingSkills(restored)).toEqual(openingSkills(live));
 for(const p of restored.state.players)expect(()=>restored.getPlayerView(p.id)).not.toThrow();
});
