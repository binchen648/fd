import { hasEffectDefeat } from '../../src/ability/effect-defeat';
import { it, expect } from 'vitest';
import content from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { cardManaCost } from '../../src/ability/interpreter';
import { recordActualSealUse } from '../../src/ability/actual-seal-use';
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';


const id='servant.shakespeare';
const s1=id+'.skill.sc-shakespeare-1', s2=id+'.skill.sc-shakespeare-2', s3=id+'.skill.sc-shakespeare-3';
async function setup(){
 const pack=content.rules;
 const otherSix=Object.values(pack.characters).filter(x=>x.kind==='servant'&&x.id!==id&&pack.decks[x.id]?.length===12).slice(0,6).map(x=>x.id);
 const room=createMatchSession({seed:72,startingMasterIds:referenceSevenMasters,startingServantIds:[id,...otherSix],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 finishOpening(room);
 const s=room.state,p=s.players.find(x=>x.servantCardId===id)!,other=s.players.filter(x=>x.id!==p.id);
 s.round.activePhase='action';s.round.prioritySeat=p.seat;s.players.forEach(q=>q.locationId='magic_workshop');p.locationId='miyama_town';p.mana=18;s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={cardPlayForbids:[],closedLocations:[],actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{[p.id]:{movement:'skipped',regularPlay:'pending'}}}};
 const src=s.cards.find(x=>x.ownerPlayerId===p.id&&x.definitionId===s2)!,np=s.cards.find(x=>x.ownerPlayerId===p.id&&x.definitionId===s3)!;
 const cheap=s.cards.filter(x=>x.ownerPlayerId===p.id&&pack.cards[x.definitionId as keyof typeof pack.cards]?.cardType==='basic_attack').slice(0,2);expect(cheap.length).toBe(2);for(const x of cheap)x.zone='hand';
 const stage=(cardInstanceId:string)=>room.dispatchPlayerAction(p.id,{type:'stage_attack_card',cardInstanceId});return {room,s,p,other,src,np,stage,cheap};
}
it('uses the three printed skills, exact initial deck and selectable slot',async()=>{
 const {room,s,p}=await setup();
 const pack=s.abilityRuntime!.pack;
 expect(pack.characters[id]?.cardIds.slice().sort()).toEqual([s1,s2,s3].sort());
 expect(pack.decks[id]?.slice().sort()).toEqual(['card.cardb1','card.cardb1','card.cardb2','card.cardq1','card.cardq1','card.cardq2','card.carda1','card.carda2','card.carda2','card.carda3','basic.preparation','basic.surveil'].sort());
 expect(pack.characters['servant.albion']?.publicInformation?.initialRoster).toBe('replacement_only');
 expect(room.pairings).toHaveLength(7);
 expect(restoreMatchSession(room.serializeSession()).state.players.find(x=>x.id===p.id)?.servantCardId).toBe(id);
});
it.each([false,true])('S1 adds exactly 1 mana and 2 VP beyond the normal Workshop reward only while active (%s)', async active=>{
 const {room,s,p}=await setup();
 const source=s.cards.find(x=>x.ownerPlayerId===p.id&&x.definitionId===s1)!;
 s.round.roundNumber=4;
 expect(cardManaCost(s,source.instanceId)).toBe(8);
 s.round.activePhase='advance';s.round.prioritySeat=p.seat;s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const player of s.players) delete player.locationId;
 source.zone='attack_area';source.visibility={scope:'public'};
 s.abilityRuntime!.cardState[source.instanceId]={active,faceDown:false,playedRound:3};
 p.mana=2;
 const before={vp:p.vp,mana:p.mana};
 const out=room.dispatchPlayerAction(p.id,{type:'deploy_player',locationId:'magic_workshop'});
 expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
 expect(s.players.find(x=>x.id===p.id)).toMatchObject({mana:before.mana+2+(active?1:0),vp:before.vp+(active?2:0)});
});
it.each([false,true])('optional third slot requires revealed provider (%s), original mana and normal attack permission survive',async visible=>{
 const {s,p,src,np,stage,room,cheap}=await setup();src.visibility=visible?{scope:'public'}:{scope:'owner_only',ownerPlayerId:p.id};const cs=s.abilityRuntime!.cardState[src.instanceId]??={active:false,faceDown:false,playedRound:1};cs.faceDown=!visible;
 for(const c of cheap){const r=stage(c.instanceId);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);}
 const r=stage(np.instanceId);expect(r.ok,JSON.stringify(r.rejection)).toBe(visible);if(!visible)return;
 const b=room.dispatchPlayerAction(p.id,{type:'confirm_staged_attack'});expect(b.ok,JSON.stringify(b.rejection)).toBe(true);expect(s.cards.find(x=>x.instanceId===np.instanceId)?.zone).toBe('attack_area');
});
it.each([false,true])('S3 pays 6 and selects only eligible opponents, effect defeat immunity=%s',async immune=>{
 const {s,p,other,src,np,room}=await setup();src.visibility={scope:'owner_only',ownerPlayerId:p.id};for(const c of s.cards)if(c.ownerPlayerId===p.id&&c.instanceId!==np.instanceId&&(c.zone==='hand'||c.zone==='skill')&&c.instanceId!==src.instanceId)c.zone='deck';const r=room.dispatchPlayerAction(p.id,{type:'play_card',cardInstanceId:np.instanceId});expect(r.ok,JSON.stringify(r.rejection)).toBe(true);expect(s.players.find(q=>q.id===p.id)!.mana).toBe(12);
 s.round.activePhase='combat';s.round.prioritySeat=p.seat;const [ordinary,ruler,recipient,otherEligible]=other;for(const q of [ordinary!,ruler!,recipient!,otherEligible!])s.players.find(x=>x.id===q.id)!.locationId='miyama_town';
 recordActualSealUse(s,ordinary!.id);recordActualSealUse(s,ruler!.id,recipient!.id);
 const fire=room.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:np.instanceId,abilityId:'sc-shakespeare-3.tragic-creation'});expect(fire.ok,JSON.stringify(fire.rejection)).toBe(true);
 const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates.sort()).toEqual([recipient!.id,otherEligible!.id].sort());
 const flags=s.abilityRuntime!.effectDefeatImmunityRoundByPlayer??={};if(immune)flags[recipient!.id]=s.round.roundNumber;
 recordActualSealUse(s,otherEligible!.id);const stale=room.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:d.id,selectedIds:[otherEligible!.id]});expect(stale.ok).toBe(false);
 const complete=room.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:d.id,selectedIds:[recipient!.id]});expect(complete.ok,JSON.stringify(complete.rejection)).toBe(true);expect((room.state.abilityRuntime!.effectDefeats??[]).some(f=>f.targetPlayerIds.includes(recipient!.id))).toBe(true);
 expect(hasEffectDefeat(room.state,recipient!.id)).toBe(!immune);
});
