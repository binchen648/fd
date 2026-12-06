
import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
import {terrainSlots,terrainIndexes} from '../packages/rules/src/ability/terrain-state';
import {resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
import {currentDeploymentBonus} from '../packages/rules/src/core/terrain-advantage';
import type {createMatchSession} from '../packages/rules/src/match-session';
const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
const hero='servant.medusa', np=hero+'.skill.sc-medusa-np', abilityId='sc-medusa-np.bellerophon-two-terrain';
type Session=ReturnType<typeof createMatchSession>;
const humans=['p1','p2','p3','p4','p5','p6','p7'];
async function prepare(){
 const api=await import('../packages/rules/src/match-session');
 let m=api.createMatchSession({seed:20261205,startingServantIds:[hero,'servant.enkidu','servant.mordred','servant.atalanta','servant.gil','servant.robin','servant.boudica'],humanPlayerIds:humans});
 const s=m.state,p=s.players.find(p=>p.servantCardId===hero)!;
 const other=s.players.filter(o=>o.id!==p.id).map(o=>o.id);
 expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&['deck','hand'].includes(c.zone))).toHaveLength(12);
 expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='skill'&&c.definitionId.startsWith(hero+'.'))).toHaveLength(3);
 const source=s.cards.find(c=>c.definitionId===np&&c.ownerPlayerId===p.id)!;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete mode.roundOpening; delete mode.matchReveal;
 const moon=s.map.locations.find(l=>l.id==='moon_holy_grail')!;
 expect(moon.tags).toContain('battlefield');expect(moon.terrainBonuses).toEqual([4,2,1]);
 s.locationConfig={...s.locationConfig,enabledLocationIds:['magic_workshop','shinto','miyama_town','recon','moon_holy_grail']};
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=p.seat;s.round.startingSeat=p.seat;
 for(const [i,o] of s.players.filter(o=>o.id!==p.id).entries()) {o.locationId=i<3?'moon_holy_grail':'miyama_town';o.vp=10;}
 p.locationId='shinto'; p.vp=10;p.mana=18;
 mode.terrainAssignments={shinto:[p.id,null],moon_holy_grail:other.slice(0,3)};mode.terrainStateVersion=1;
 s.cards.forEach(c=>{if(c.ownerPlayerId===p.id&&c.zone==='hand')c.zone='deck';});
 const paired=s.cards.find(c=>c.ownerPlayerId===p.id&&c.zone==='deck'&&c.definitionId==='card.cardb1')!;
 expect(paired).toBeDefined();paired.zone='hand';paired.visibility={scope:'owner_only',ownerPlayerId:p.id};
 const pack=s.abilityRuntime!.pack;delete s.abilityRuntime;initializeAbilityRuntime(s,pack);
 initializeActionTurns(s);
 const play=(cmd:Parameters<Session['dispatchPlayerAction']>[1])=>{
   const r=m.dispatchPlayerAction(p.id,cmd);expect(r.ok,JSON.stringify({cmd,rejection:r.rejection})).toBe(true);return r;
 };
 return {api,get m(){return m}, reload(){m=api.restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));},p:p.id,other,
   source:source.instanceId, playNP(){
     play({type:'skip_normal_move'});play({type:'stage_attack_card',cardInstanceId:paired.instanceId});
     play({type:'stage_attack_card',cardInstanceId:source.instanceId});play({type:'confirm_staged_attack'});
     expect(m.state.abilityRuntime!.cardState[source.instanceId]!.paidManaOnPlay).toBe(9);
     expect(m.state.abilityRuntime!.revealedServants).toContain(p.id);
     play({type:'activate_ability',cardInstanceId:source.instanceId,abilityId});
     expect(m.getPlayerView(other[0]!).pendingDecision).toBeUndefined();
   },choose(id:string){
     play({type:'choose_target',decisionId:m.getPlayerView(p.id).pendingDecision!.id,selectedIds:[id]});
   }};
}
const loc=(m:Session,p:string)=>m.state.players.find(o=>o.id===p)!.locationId;
it('chooses the lower two Moon slots, keeps untouched slot, restores a private choice and applies actual terrain power',async()=>{
 const x=await prepare();x.playNP();const moon='moon_holy_grail';
 const mana=x.m.state.players.find(p=>p.id===x.p)!.mana;
 const pending=x.m.getPlayerView(x.p).pendingDecision!;
 expect(pending.candidates.filter(id=>id.startsWith(moon))).toEqual([moon+':0:1',moon+':0:2',moon+':1:2']);
 expect(loc(x.m,x.p)).toBe('shinto');
 expect(x.m.dispatchPlayerAction(x.other[0]!,{type:'choose_target',decisionId:pending.id,selectedIds:[moon+':1:2']}).ok).toBe(false);
 expect(x.m.dispatchPlayerAction(x.p,{type:'choose_target',decisionId:pending.id,selectedIds:[moon+':1:1']}).ok).toBe(false);
 x.reload();
 expect(x.m.getPlayerView(x.p).pendingDecision?.id).toBe(pending.id);
 x.choose(moon+':1:2');
 expect(loc(x.m,x.p)).toBe(moon);
 expect(terrainSlots(x.m.state,moon)).toEqual([x.other[0],x.p,x.p]);
 expect(terrainSlots(x.m.state,'shinto')).toEqual([null,null]);
 expect(x.m.state.players.find(p=>p.id===x.p)!.mana).toBe(mana);
 expect(x.m.dispatchPlayerAction(x.p,{type:'activate_ability',cardInstanceId:x.source,abilityId}).ok).toBe(false);
 x.reload();
 expect(terrainIndexes(x.m.state,x.p,moon)).toEqual([1,2]);
 expect(currentDeploymentBonus(x.m.state,x.p)).toBe(3);
});
it('moves to workshop with no extra mana or free deployment reward',async()=>{
 const x=await prepare();x.playNP();
 const mana=x.m.state.players.find(p=>p.id===x.p)!.mana;
 expect(x.m.getPlayerView(x.p).pendingDecision?.candidates).toContain('magic_workshop');
 x.choose('magic_workshop');
 expect(loc(x.m,x.p)).toBe('magic_workshop');
 expect(x.m.state.players.find(p=>p.id===x.p)!.mana).toBe(mana);
 expect(terrainSlots(x.m.state,'shinto')).toEqual([null,null]);
 expect(terrainSlots(x.m.state,'moon_holy_grail')).toEqual(x.other.slice(0,3));
});
it('can keep an already-held slot by choosing it, without emitting a new entrance',async()=>{
 const x=await prepare();x.playNP();
 x.choose('shinto:0:1');
 expect(loc(x.m,x.p)).toBe('shinto');
 expect(terrainSlots(x.m.state,'shinto')).toEqual([x.p,x.p]);
 expect(x.m.state.log.some(e=>e.type==='movement'&&e.message?.includes('shinto->shinto'))).toBe(false);
});

it('uses a separate ordinary slot for the previous owner, and applies the terrain layers just once',async()=>{
 const x=await prepare();x.playNP();x.choose('moon_holy_grail:1:2');
 const s=x.m.state, moon='moon_holy_grail';
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 expect(currentDeploymentBonus(s,x.other[0]!)).toBe(4);
 expect(currentDeploymentBonus(s,x.other[1]!)).toBe(0);
 mode.terrainBonuses=[{playerId:x.p,locationId:moon,layer:'base',bonus:5},
   {playerId:x.p,locationId:moon,layer:'final',bonus:7}];
 mode.terrainMultipliers=[{playerId:x.p,multiplier:2}];
 expect(currentDeploymentBonus(s,x.p)).toBe(23);
 const battle=resolveBattlefield(s,{battlefieldId:moon}).nextState.battleResults.at(-1)!;
 const mine=battle.participantBreakdowns.find(row=>row.playerId===x.p)!;
 expect(mine.modifiers.filter(row=>row.source==='location'&&row.label.includes('terrain')).map(row=>row.value)).toEqual([23]);
 const other=battle.participantBreakdowns.find(row=>row.playerId===x.other[0])!;
 expect(other.modifiers.filter(row=>row.source==='location'&&row.label.includes('terrain')).map(row=>row.value)).toEqual([4]);
});
