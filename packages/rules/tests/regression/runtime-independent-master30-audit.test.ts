import officialPackManifest from '../../../../data/packs/fd-playtest-v1/pack.json';
const officialRosterSize = officialPackManifest.masterFiles.length + officialPackManifest.authoringMasterFiles.length;

import {expect,it} from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {createMatchSession,restoreMatchSession,type MatchSession} from '../../src/match-session';

const auth={persistenceSecret:'independent-master-roster-review',persistenceScope:'independent-master-roster-review'};
const humans=['p1','p2','p3','p4','p5','p6','p7'];
const seen=new Map<string,{seed:number;playerId:string}>();
it('matches unique definitions and resolves all referenced cards',()=>{
 expect(pack.masters.length).toBeGreaterThanOrEqual(30);
 expect(new Set(pack.masters.map(x=>x.id)).size).toBe(pack.masters.length);
 expect(new Set(pack.masters.map(x=>x.id)).size).toBe(officialRosterSize);
 const ids=new Set(pack.cards.map(x=>x.id as string));
 for(const m of pack.masters){
  for(const id of [m.overviewCardId,...m.skillCardIds,...m.commandSpellCardIds])expect(ids.has(id),m.id+' -> '+id).toBe(true);
 }
});
it('samples default seven-player games without forced master IDs',()=>{
 for(let index=1;index<=96&&seen.size<pack.masters.length;index++){
  const seed=Math.imul(index,0x9e3779b1)>>>0;
  const s=createMatchSession({eventPoolId:'event-set.witch_on_the_holy_night',seed,humanPlayerIds:humans,...auth});
  for(const p of s.state.players)if(p.masterCardId&&!seen.has(p.masterCardId))seen.set(p.masterCardId,{seed,playerId:p.id});
 }
 expect([...seen.keys()].sort()).toEqual(pack.masters.map(x=>x.id).sort());
});
for(const m of pack.masters)it(m.id+' joins and survives signed reload from its naturally drawn roster',()=>{
 const rec=seen.get(m.id);
 if(!rec)throw new Error(m.id+' absent from natural pool');
 const s=createMatchSession({eventPoolId:'event-set.witch_on_the_holy_night',seed:rec.seed,humanPlayerIds:humans,...auth});
 const r:MatchSession=restoreMatchSession(s.serializeSession(),auth);
 expect(r.state.players.find(p=>p.id===rec.playerId)?.masterCardId).toBe(m.id);
 expect(r.state.players).toHaveLength(7);
 expect(r.state.cards.map(c=>[c.instanceId,c.definitionId,c.zone]).sort()).toEqual(s.state.cards.map(c=>[c.instanceId,c.definitionId,c.zone]).sort());
 for(const p of r.state.players)expect(()=>r.getPlayerView(p.id)).not.toThrow();
});

