import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, cardManaCost } from '../../src/ability/interpreter';
import { fujinoPainCount, fujinoPhysicalInjury } from '../../src/ability/fujino-injury-draw';
import { effectiveMovementMap } from '../../src/ability/fujino-movement-warp';
import { movePlayer } from '../../src/core/movement';

const master='master.fujino';
const auth={persistenceSecret:'master-fujino-admission',persistenceScope:'master-fujino-admission'};
const masters=[master,'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
const seats=['p1','p2','p3','p4','p5','p6','p7'];
const servants=Object.entries(pack.rules.decks).filter(([,deck])=>deck.length===12).slice(0,7).map(([id])=>id);
const restore=(m:MatchSession)=>restoreMatchSession(m.serializeSession(),auth);

function clean(m:MatchSession) {
 for(let i=0;i<24;i++){
  const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
  if(!d&&!w)return;
  const out=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
   m.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  expect(out.ok).toBe(true);
 }
 throw new Error('Pending windows did not clear');
}

it('selects Fujino from the local default pool and settles injury, Pain and Warp through the seven-seat session',()=>{
 expect(pack.masters.map(m=>m.id)).toContain(master);
 expect(pack.rules.cards['master.fujino.skill.s4']).toMatchObject({playKind:'ability_only',initialPlacement:'outside_game'});
 const start=new MatchSession({...auth,seed:72,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats});
 clean(start);
 const id=start.state.players.find(p=>p.masterCardId===master)!.id;
 const own=(m:MatchSession)=>m.state.players.find(p=>p.id===id)!;
 const other=seats.find(p=>p!==id)!;
 const find=(m:MatchSession,suffix:string)=>m.state.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===master+suffix)!;
 expect(find(start,'.skill.s3').zone).toBe('skill');
 const acquire=(m:MatchSession,injury:string,round:number)=>{
  for(let seed=1;seed<=32;seed++){
   const next=restore(m),p=own(next);
   p.locationId='shinto';p.mana=15;next.state.round.prioritySeat=p.seat;next.state.round.activePhase='action';
   next.state.abilityRuntime!.randomState=(seed*2654435761)>>>0;
   advanceAbilityPhase(next.state,'battle',round);
   const offer=next.state.abilityRuntime!.pendingDecision!;
   expect(offer.target.id).toBe('fujino-injury-activation');
   expect(next.dispatchPlayerAction(id,{type:'choose_target',decisionId:offer.id,selectedIds:offer.candidates}).ok).toBe(true);
   const d=next.state.abilityRuntime!.pendingDecision;
   if(!d?.candidates.includes(injury))continue;
   const cmd={type:'choose_target' as const,decisionId:d.id,selectedIds:[injury]};
   expect(next.dispatchPlayerAction(other,cmd).ok).toBe(false);
   expect(next.dispatchPlayerAction(id,cmd).ok).toBe(true);
   expect(next.dispatchPlayerAction(id,cmd).ok).toBe(false);
   clean(next);return next;
  }
  throw new Error('No offer for '+injury);
 };
 const injured=acquire(start,'shoulder',1);
 expect(fujinoPhysicalInjury(injured.state,id,'shoulder')).toBeTruthy();
 let m=restore(acquire(injured,'spinal',2));
 expect(fujinoPainCount(m.state,id)).toBe(2);
 expect(fujinoPhysicalInjury(m.state,id,'shoulder')).toBeUndefined();
 const eye=find(m,'.skill.s3');
 expect(eye).toMatchObject({zone:'attack_area',visibility:{scope:'public'}});
 expect(m.state.abilityRuntime!.cardState[eye.instanceId]?.paidManaOnPlay).toBe(0);
 expect(cardManaCost(m.state,eye.instanceId)).toBe(1); // printed 3; two Pain stack -2 -> 1
 m.state.abilityRuntime!.abilityUsage['fujino.injury-pool:' + JSON.stringify([id, 'pain'])] = 4;
 expect(cardManaCost(m.state,eye.instanceId)).toBe(0); // printed 3; four Pain stack -4 -> clamped at 0
 m.state.abilityRuntime!.abilityUsage['fujino.injury-pool:' + JSON.stringify([id, 'pain'])] = 2;
 const tokens=(viewer:string)=>m.getClientProjection(viewer).view.players.find(p=>p.id===id)?.tokens??[];
 expect(tokens(id)).toContainEqual(expect.objectContaining({id:'fujino.pain',stacks:2,visibility:'owner_only'}));
 expect(tokens(other).some(t=>t.id==='fujino.pain')).toBe(false);
 m.state.round.activePhase='action';m.state.round.prioritySeat=own(m).seat;
 const closeWarp=(who=id)=>m.dispatchPlayerAction(who,{type:'activate_ability',cardInstanceId:find(m,'.skill.s2').instanceId,abilityId:'fujino.s2.repair.action'});
 expect(closeWarp().ok).toBe(false);
 const warp=m.dispatchPlayerAction(id,{type:'activate_ability',cardInstanceId:eye.instanceId,abilityId:'fujino.s3.bend-space'});
 expect(warp.ok).toBe(true);
 m=restore(m);
 const arrows=(place:string)=>effectiveMovementMap(m.state).locations.find(l=>l.id===place)!.movementLinks;
 expect(arrows('magic_workshop')).toEqual(['shinto']);
 expect(arrows('shinto')).toEqual(['miyama_town']);
 expect(arrows('miyama_town')).toEqual(['recon']);
 const mover=m.state.players.find(p=>p.id===other)!;
 mover.locationId='magic_workshop';mover.mana=1;
 expect(movePlayer(m.state,{playerId:other,to:'shinto',movementKind:'normal'})).toMatchObject({moved:true,manaSpent:1});
 expect(closeWarp(other).ok).toBe(false);
 const repair=closeWarp();
 expect(repair.ok,JSON.stringify(repair.rejection)).toBe(true);
 expect(arrows('magic_workshop')).toEqual(['miyama_town']);
 expect(closeWarp().ok).toBe(false);
});


it('privately lets Fujino decline before exposing Painless or consuming the injury draw',()=>{
 const fresh=new MatchSession({...auth,seed:72,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats});
 clean(fresh);
 const id=fresh.state.players.find(p=>p.masterCardId===master)!.id;
 const opponent=seats.find(p=>p!==id)!;
 for(const p of fresh.state.players)p.locationId=p.id===id?'shinto':'magic_workshop';
 fresh.state.round.activePhase='action';
 const source=()=>fresh.state.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===master+'.skill.s1a')!;
 const snapshot=(m:MatchSession)=>({
  sourceVisibility:m.state.cards.find(c=>c.instanceId===source().instanceId)!.visibility.scope,
  random:m.state.abilityRuntime!.randomState,
  injury:Object.entries(m.state.abilityRuntime!.abilityUsage).filter(([key])=>key.startsWith('fujino.injury-pool:')),
  zones:m.state.cards.filter(c=>c.ownerPlayerId===id&&['hand','deck','discard'].includes(c.zone)).map(c=>[c.instanceId,c.zone]),
 });
 const earlier=snapshot(fresh);
 expect(earlier.sourceVisibility).not.toBe('public');
 advanceAbilityPhase(fresh.state,'battle',fresh.state.round.roundNumber);
 const offer=fresh.state.abilityRuntime!.pendingDecision!;
 expect(offer).toMatchObject({controllerId:id,min:0,max:1,target:{id:'fujino-injury-activation'}});
 expect(snapshot(fresh)).toEqual(earlier);
 expect(fresh.getClientProjection(opponent).view.pendingDecision).toBeUndefined();
 const restored=restore(fresh);
 const reject={type:'choose_target' as const,decisionId:offer.id,selectedIds:[]};
 expect(restored.dispatchPlayerAction(opponent,reject).ok).toBe(false);
 expect(restored.dispatchPlayerAction(id,reject).ok).toBe(true);
 expect(restored.dispatchPlayerAction(id,reject).ok).toBe(false);
 expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(snapshot(restore(restored))).toEqual(earlier);
});

it('stacks Fujino Pain skill mana cost reduction per Pain stack (clamped at 0) without discounting basic attacks', () => {
 const m = new MatchSession({ ...auth, seed: 73, startingMasterIds: masters, startingServantIds: servants, humanPlayerIds: seats });
 clean(m);
 const id = m.state.players.find(p => p.masterCardId === master)!.id;
 const eye = m.state.cards.find(c => c.ownerPlayerId === id && c.definitionId === master + '.skill.s3')!;
 const servantSkill = m.state.cards.find(c => c.ownerPlayerId === id && m.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'servant_skill' &&
  typeof m.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost === 'number' &&
  Number(m.state.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.cost) >= 4)!;
 const basic = m.state.cards.find(c => c.ownerPlayerId === id && m.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' &&
  Number(m.state.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.cost) > 0)!;
 const baseSkillCost = Number(m.state.abilityRuntime!.pack.cards[servantSkill.definitionId]!.cardFace.cost);
 const baseBasicCost = Number(m.state.abilityRuntime!.pack.cards[basic.definitionId]!.cardFace.cost);
 m.state.abilityRuntime!.abilityUsage['fujino.injury-pool:' + JSON.stringify([id, 'pain'])] = 4;
 expect(cardManaCost(m.state, eye.instanceId)).toBe(0);
 expect(cardManaCost(m.state, servantSkill.instanceId)).toBe(Math.max(0, baseSkillCost - 4));
 expect(cardManaCost(m.state, basic.instanceId)).toBe(baseBasicCost);
});
