import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { hasSakuraCorruptedChalice } from '../../src/ability/sakura-master';
import { createAiPublicMemory, HeuristicPolicy } from '../../src/ai';
import { referenceSevenMasters } from './seven-roster-test-helpers';
import { expect, it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
function setup(mana:number,both=false,kayneth=false,chalice=false) {
 const m=afterKiritsuguSetup(createMatchSession({...(kayneth?{startingMasterIds:referenceSevenMasters,preserveRosterOrder:true}:{}),startingServantIds:['servant.barghest','servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.euryale'],seed:20260907,humanPlayerId:'p1',humanPlayerIds:['p1','p2']}));
 const s=m.state;
 if(chalice){
   expect(s.players[0]!.masterCardId).toBe('master.sakura');
   s.round.activePhase='cleanup';s.round.roundNumber=8;
   for(const player of s.players)player.vp=player.id==='p1'?1:5;
   advanceAbilityPhase(s,'round_end',8);
   expect(hasSakuraCorruptedChalice(s,'p1')).toBe(true);
   advanceAbilityPhase(s,'action',9);
 }
 const r=s.abilityRuntime!,p=s.players.find(p=>p.servantCardId==='servant.barghest')!,c=s.cards.find(c=>c.controllerPlayerId===p.id&&c.definitionId.endsWith('sc-barghest-3'))!;
 c.zone='attack_area';c.visibility={scope:'public'};r.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 p.mana=mana;s.eventPlacements=[];r.hostRequests=[];r.responseWindows=[];delete r.pendingDecision;
 s.round.activePhase='action';s.round.prioritySeat=p.seat;s.round.startingSeat=p.seat;
 const deck=s.cards.filter(x=>x.ownerPlayerId===p.id&&['deck','hand'].includes(x.zone));
 const special=deck.find(x=>/luck|surveil/.test(x.definitionId))!,plain=deck.find(x=>x!==special && /luck|surveil/.test(x.definitionId)===both)!;
 for(const x of [special,plain]){x.zone='deck';s.cards.splice(s.cards.indexOf(x),1);}s.cards.unshift(special,plain);
 (m as unknown as {finishActionReveal():void}).finishActionReveal();
 const command={type:'activate_ability' as const,cardInstanceId:c.instanceId,abilityId:c.definitionId+'.discard-non-special-play-skill'};
 return {m,p:p.id,c,special,plain,command};
}
it('spends only the special card actually drawn, atomically with a legal skill play, including after restore',()=>{
 const {m,p,special,plain,command}=setup(12);
 expect(m.getPlayerView(p).legalActions).toContainEqual(command);
 expect(m.dispatchPlayerAction(p,command).ok).toBe(true);
 const first=m.getPlayerView(p).legalActions.find(a=>a.type==='choose_target')!;
 if(first.type!=='choose_target')throw Error('expected discard target');
 expect(first.candidates).toEqual([special.instanceId]);
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:first.decisionId,selectedIds:[plain.instanceId]}).ok).toBe(false);
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:first.decisionId,selectedIds:[special.instanceId]}).ok).toBe(true);
 expect(m.state.cards.find(x=>x.instanceId===special.instanceId)?.zone).toBe('hand');
 const resumed=restoreMatchSession(m.serializeSession()),second=resumed.getPlayerView(p).legalActions.find(a=>a.type==='choose_target')!;
 if(second.type!=='choose_target')throw Error('expected skill target');
 const cards=resumed.state.cards,skill=cards.find(x=>x.definitionId.endsWith('sc-barghest-2'))!,seal=cards.find(x=>x.ownerPlayerId===p&&x.definitionId.endsWith('command-spell'))!;
 expect(second.candidates).toContain(skill.instanceId);expect(second.candidates).not.toContain(seal.instanceId);
 expect(resumed.dispatchPlayerAction(p,{type:'choose_target',decisionId:second.decisionId,selectedIds:[seal.instanceId]}).ok).toBe(false);
 expect(resumed.dispatchPlayerAction(p,{type:'choose_target',decisionId:second.decisionId,selectedIds:[skill.instanceId]}).ok).toBe(true);
 expect(resumed.state.cards.find(x=>x.instanceId===skill.instanceId)?.zone).toBe('attack_area');
 expect(resumed.state.cards.find(x=>x.instanceId===special.instanceId)?.zone).toBe('discard');
 expect(resumed.state.players.find(x=>x.id===p)?.mana).toBe(8);
});
it('offers no exchange if the only affordable object in the skill zone is a command spell',()=>{
 const {m,p,command,special}=setup(0);
 expect(m.getPlayerView(p).legalActions).not.toContainEqual(command);
 expect(m.dispatchPlayerAction(p,command).ok).toBe(false);
 expect(m.state.cards.find(x=>x.instanceId===special.instanceId)?.zone).toBe('hand');
});

it('uses two distinct drawn specials twice; no third swap or private target for other seats',()=>{
 const {m,p,command,special,plain}=setup(20,true),ids=[special.instanceId,plain.instanceId];
 for(const [i,id] of ids.entries()){
   expect(m.dispatchPlayerAction(p,command).ok).toBe(true);
   const q=m.getPlayerView(p).legalActions.find(a=>a.type==='choose_target')!;
   if(q.type!=='choose_target')throw Error('expected discard');
   expect(new Set(q.candidates)).toEqual(new Set(ids.slice(i)));
   expect(m.getPlayerView('p2').legalActions).toEqual([]);expect(m.getClientProjection('spectator:test').view.legalActions).toEqual([]);
   expect(m.dispatchPlayerAction('p2',{type:'choose_target',decisionId:q.decisionId,selectedIds:[id]}).ok).toBe(false);
   expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:q.decisionId,selectedIds:[id]}).ok).toBe(true);
   const k=m.getPlayerView(p).legalActions.find(a=>a.type==='choose_target')!;
   if(k.type!=='choose_target')throw Error('expected skill');
   const skill=m.state.cards.find(x=>x.definitionId.endsWith(i===0?'sc-barghest-2':'sc-barghest-1'))!;
   expect(k.candidates).toContain(skill.instanceId);
   expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:k.decisionId,selectedIds:[skill.instanceId]}).ok).toBe(true);
   expect(m.state.cards.find(x=>x.instanceId===id)?.zone).toBe('discard');
 }
 expect(m.getPlayerView(p).legalActions).not.toContainEqual(command);expect(m.dispatchPlayerAction(p,command).ok).toBe(false);
});
it('cancels an unpaid second choice if no legal skill remains, without discarding or paying',()=>{
 const {m,p,command,special}=setup(12);
 expect(m.dispatchPlayerAction(p,command).ok).toBe(true);
 const first=m.getPlayerView(p).legalActions.find(a=>a.type==='choose_target')!;
 if(first.type!=='choose_target')throw Error('expected draw target');
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:first.decisionId,selectedIds:[special.instanceId]}).ok).toBe(true);
 m.state.players.find(x=>x.id===p)!.mana=0;
 const second=m.getPlayerView(p).legalActions.find(a=>a.type==='choose_target')!;
 expect(second).toMatchObject({candidates:[],min:0,max:0});
 if(second.type!=='choose_target')throw Error('expected cancel');
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:second.decisionId,selectedIds:[]}).ok).toBe(true);
 expect(m.state.cards.find(x=>x.instanceId===special.instanceId)?.zone).toBe('hand');
 expect(m.state.players.find(x=>x.id===p)?.mana).toBe(0);
 expect(m.getPlayerView(p).legalActions.some(a=>a.type==='choose_target')).toBe(false);
});

it('Kayneth zero-cost command spell cannot be swapped; AI receives only lawful red skill choices',()=>{
 const {m,p,command,special}=setup(12,false,true);
 const seal=m.state.cards.find(c=>c.ownerPlayerId===p&&c.definitionId==='master.kayneth.command-spell')!;
 expect(seal).toBeDefined();
 expect(m.dispatchPlayerAction(p,command).ok).toBe(true);
 let first=m.getPlayerView(p).pendingDecision!;
 expect(first.candidates).toEqual([special.instanceId]);
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:first.id,selectedIds:[special.instanceId]}).ok).toBe(true);
 const second=m.getPlayerView(p).pendingDecision!;
 expect(second.candidates).not.toContain(seal.instanceId);
 const passive=m.state.cards.find(c=>c.ownerPlayerId===p&&c.definitionId==='master.kayneth.skill.alchemist')!;
 expect(passive).toBeDefined();expect(second.candidates).not.toContain(passive.instanceId);
 const before=structuredClone(m.state);
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:second.id,selectedIds:[passive.instanceId]}).ok).toBe(false);
 expect(m.state).toEqual(before);
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:second.id,selectedIds:[seal.instanceId]}).ok).toBe(false);
 expect(m.state).toEqual(before);
 const matchView=m.getClientProjection(p), actor=matchView.view.players.find(x=>x.id===p)!;
 const selected=new HeuristicPolicy().decide({playerId:p,seat:actor.seat,seed:31,view:matchView.view,matchView,
   config:{difficulty:'standard'},memory:createAiPublicMemory(matchView)}).command;
 expect(selected.type).toBe('choose_target');
 if(selected.type!=='choose_target')throw Error('AI must select legal skill');
 expect(selected.selectedIds).toHaveLength(1);
 expect(second.candidates).toContain(selected.selectedIds[0]);
 expect(m.dispatchPlayerAction(p,selected).ok).toBe(true);
 expect(m.state.cards.find(c=>c.instanceId===special.instanceId)?.zone).toBe('discard');
});

it('Sakura active chalice uses the common payment quote; zero mana still allows the real discounted skill exchange',()=>{
 const {m,p,command,special}=setup(0,false,false,true);
 expect(hasSakuraCorruptedChalice(m.state,p)).toBe(true);
 expect(m.dispatchPlayerAction(p,command).ok).toBe(true);
 const first=m.getPlayerView(p).pendingDecision!;
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:first.id,selectedIds:[special.instanceId]}).ok).toBe(true);
 const second=m.getPlayerView(p).pendingDecision!,skill=m.state.cards.find(c=>c.ownerPlayerId===p&&c.definitionId.endsWith('sc-barghest-2'))!;
 expect(second.candidates).toContain(skill.instanceId);
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:second.id,selectedIds:[skill.instanceId]}).ok).toBe(true);
 expect(m.state.cards.find(c=>c.instanceId===skill.instanceId)?.zone).toBe('attack_area');
 expect(m.state.abilityRuntime!.cardState[skill.instanceId]?.paidManaOnPlay).toBe(0);
 expect(m.state.players.find(x=>x.id===p)?.mana).toBe(0);
});

it('does not enlarge an already opened skill choice when another skill later becomes playable',()=>{
 const {m,p,command,special}=setup(12);
 const skill=m.state.cards.find(c=>c.ownerPlayerId===p&&c.definitionId.endsWith('sc-barghest-2'))!;
 skill.zone='discard';
 expect(m.dispatchPlayerAction(p,command).ok).toBe(true);
 const first=m.getPlayerView(p).pendingDecision!;
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:first.id,selectedIds:[special.instanceId]}).ok).toBe(true);
 const second=m.getPlayerView(p).pendingDecision!;
 expect(second.candidates).not.toContain(skill.instanceId);expect(second.candidates.length).toBeGreaterThan(0);
 m.state.cards.find(c=>c.instanceId===skill.instanceId)!.zone='skill';
 expect(m.getPlayerView(p).pendingDecision!.candidates).toEqual(second.candidates);
 expect(m.getPlayerView(p).legalActions.find(a=>a.type==='choose_target')).toMatchObject({candidates:second.candidates});
 const before=structuredClone(m.state);
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:second.id,selectedIds:[skill.instanceId]}).ok).toBe(false);
 expect(m.state).toEqual(before);
});

it('refunds only the unfinished second exchange and preserves the first successful exchange',()=>{
 const {m,p,command,special,plain}=setup(20,true);
 const skill=(suffix:string)=>m.state.cards.find(c=>c.ownerPlayerId===p&&c.definitionId.endsWith(suffix))!;
 const start=(id:string)=>{
   expect(m.dispatchPlayerAction(p,command).ok).toBe(true);
   const first=m.getPlayerView(p).pendingDecision!;
   expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:first.id,selectedIds:[id]}).ok).toBe(true);
   return m.getPlayerView(p).pendingDecision!;
 };
 const first=start(special.instanceId);
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:first.id,selectedIds:[skill('sc-barghest-2').instanceId]}).ok).toBe(true);
 const second=start(plain.instanceId);
 const player=m.state.players.find(x=>x.id===p)!;
 player.mana=0;
 expect(m.getPlayerView(p).pendingDecision).toMatchObject({candidates:[],min:0,max:0});
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:second.id,selectedIds:[]}).ok).toBe(true);
 expect(m.state.cards.find(c=>c.instanceId===special.instanceId)?.zone).toBe('discard');
 expect(m.state.cards.find(c=>c.instanceId===plain.instanceId)?.zone).toBe('hand');
 m.state.players.find(x=>x.id===p)!.mana=12;
 const retry=start(plain.instanceId);
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:retry.id,selectedIds:[skill('sc-barghest-1').instanceId]}).ok).toBe(true);
 expect(m.getPlayerView(p).legalActions).not.toContainEqual(command);
 expect(m.dispatchPlayerAction(p,command).ok).toBe(false);
});

it('does not issue source authority to a copied or misassigned Barghest S3',()=>{
 const {m,p,command,special,c}=setup(12);
 m.state.players.find(x=>x.id===p)!.servantCardId='servant.artoriac';
 expect(m.getPlayerView(p).legalActions).not.toContainEqual(command);
 const before=structuredClone(m.state);
 expect(m.dispatchPlayerAction(p,command).ok).toBe(false);
 expect(m.state).toEqual(before);
 expect(m.state.cards.find(x=>x.instanceId===special.instanceId)?.zone).toBe('hand');
});

it('a successfully exchanged special cannot be exchanged again this round, even returned to hand and restored',()=>{
 const {m,p,command,special,plain}=setup(20,true);
 const newChoice=m.getPlayerView(p).legalActions;
 expect(newChoice).toContainEqual(command);
 expect(m.dispatchPlayerAction(p,command).ok).toBe(true);
 const first=m.getPlayerView(p).pendingDecision!;
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:first.id,selectedIds:[special.instanceId]}).ok).toBe(true);
 const second=m.getPlayerView(p).pendingDecision!;
 const skill=m.state.cards.find(c=>c.ownerPlayerId===p&&c.definitionId.endsWith('sc-barghest-2'))!;
 expect(m.dispatchPlayerAction(p,{type:'choose_target',decisionId:second.id,selectedIds:[skill.instanceId]}).ok).toBe(true);
 // Controlled intervening hand return, not a second execution of this ability.
 m.state.cards.find(c=>c.instanceId===special.instanceId)!.zone='hand';
 const resumed=restoreMatchSession(m.serializeSession());
 expect(resumed.state.abilityRuntime!.restrictedActionTurnPlayByPlayer?.[p]?.allowedCardIds).toContain(special.instanceId);
 expect(resumed.dispatchPlayerAction(p,command).ok).toBe(true);
 const again=resumed.getPlayerView(p).pendingDecision!;
 expect(again.candidates).toEqual([plain.instanceId]);
 const before=structuredClone(resumed.state);
 expect(resumed.dispatchPlayerAction(p,{type:'choose_target',decisionId:again.id,selectedIds:[special.instanceId]}).ok).toBe(false);
 expect(resumed.state).toEqual(before);
 expect(resumed.dispatchPlayerAction(p,{type:'choose_target',decisionId:again.id,selectedIds:[plain.instanceId]}).ok).toBe(true);
 const final=resumed.getPlayerView(p).pendingDecision!;
 const other=resumed.state.cards.find(c=>c.ownerPlayerId===p&&c.definitionId.endsWith('sc-barghest-1'))!;
 expect(resumed.dispatchPlayerAction(p,{type:'choose_target',decisionId:final.id,selectedIds:[other.instanceId]}).ok).toBe(true);
 expect(resumed.state.cards.find(c=>c.instanceId===special.instanceId)?.zone).toBe('hand');
 expect(resumed.state.cards.find(c=>c.instanceId===plain.instanceId)?.zone).toBe('discard');
});
