import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {advanceAbilityPhase,calculateCardPower,initializeAbilityRuntime,initializeActionTurns,liveOngoing} from '../packages/rules/src/ability/interpreter';
import {resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
const raw=JSON.parse(readFileSync('batch3-evidence/okita-source-bound.json','utf8'));
const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
const okita='servant.okita',weak='card.x-weak',flag=okita+'.skill.sc-okita-1',strike=okita+'.skill.sc-okita-2',haori=okita+'.skill.sc-okita-3';
const humans=['p1','p2','p3','p4','p5','p6','p7'];
const groups=[
 [okita,'servant.nero','servant.atalanta','servant.gil','servant.saber','servant.robin','servant.boudica'],
 ['servant.shuten','servant.arthur','servant.sitonai','servant.chiron','servant.tristan','servant.iskandar','servant.vlad'],
 [okita,'servant.nero','servant.atalanta','servant.gil','servant.saber','servant.robin','servant.cu'],
];
async function setup(phase:'action'|'advance'|'battle'='action'){
 const api=await import('../packages/rules/src/match-session');
 const m=api.createMatchSession({seed:20261205,startingServantIds:groups[0]!,humanPlayerIds:humans});
 const s=m.state,p=s.players.find(x=>x.servantCardId===okita)!;
 const opponent=s.players.find(x=>x.servantCardId==='servant.nero')!;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete mode.roundOpening;delete mode.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase=phase;s.round.prioritySeat=p.seat;s.round.startingSeat=p.seat;
 for (const x of s.players){x.mana=25;x.vp=10;x.locationId=[p.id,opponent.id].includes(x.id)?'shinto':'magic_workshop';}
 const pack=s.abilityRuntime!.pack; delete s.abilityRuntime;
 initializeAbilityRuntime(s,pack); initializeActionTurns(s);
 const instance=(id:string)=>s.cards.find(c=>c.definitionId===id&&c.ownerPlayerId===p.id)!;
 const relocate=(instanceId:string,zone:typeof s.cards[number]['zone'])=>{
  const c=s.cards.find(c=>c.instanceId===instanceId)!;c.zone=zone;
  c.visibility={scope:'owner_only',ownerPlayerId:c.ownerPlayerId};
  return c;
 };
 const setOwnHand=(ids:string[])=>{
  for(const c of s.cards) if(c.ownerPlayerId===p.id&&c.zone==='hand') relocate(c.instanceId,'deck');
  for(const id of ids)relocate(id,'hand');
 };
 const must=(cmd:Parameters<typeof m.dispatchPlayerAction>[1],id=p.id)=>{
  const r=m.dispatchPlayerAction(id,cmd);
  expect(r.ok,JSON.stringify({cmd,rejection:r.rejection})).toBe(true);
  return r;
 };
 const stage=(c:{instanceId:string})=>must({type:'stage_attack_card',cardInstanceId:c.instanceId});
 if(phase==='action')must({type:'skip_normal_move'});
 return {m,s,p,opponent,mode,instance,relocate,setOwnHand,must,stage,api};
}
it('keeps the card-level contract executable without forging an attack attribute',()=>{
 const d=loadAuthoringJson(raw);
 expect(d.report).toEqual([]);
 expect(d.cards[weak]?.cardFace).toMatchObject({attributes:[],combatHandRule:{revealWhenOwnerFights:true,totalPower:0,discardAfterCombat:true}});
 expect(lib.rules.cards[weak].cardFace.attributes).toEqual([]);
 const printed=structuredClone(raw);printed.cards.find((x:{id:string})=>x.id===weak).combatHandRule.totalPower=5;
 expect(loadAuthoringJson(printed).report.some(x=>x.cardId===weak&&x.status==='unsupported')).toBe(true);
});
it.each(['fights','withdrawn','dark'] as const)('resolves only actual hand condition: %s',async mode=>{
 const {m,s,p,opponent,instance,setOwnHand,relocate,api}=await setup('battle');
 const w=instance(weak), other=instance('card.cardb2');
 setOwnHand([w.instanceId,other.instanceId]);
 const myAttack=instance('card.cardb4');
 const enemy=s.cards.find(c=>c.ownerPlayerId===opponent.id&&['deck','hand'].includes(c.zone)&&c.definitionId==='card.cardb3')!;
 expect(enemy).toBeDefined();
 for(const id of [myAttack.instanceId,enemy.instanceId]){
  const c=relocate(id,'attack_area');c.visibility={scope:'public'};
  s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 if(mode==='dark'){relocate(w.instanceId,'attack_area');s.abilityRuntime!.cardState[w.instanceId]={active:false,faceDown:true,playedRound:s.round.roundNumber};}
 if(mode==='withdrawn')p.locationId='magic_workshop';
 expect(m.getPlayerView(opponent.id).exposedIntelByPlayer?.[p.id]?.some(c=>c.instanceId===w.instanceId)).toBeFalsy();
 const next=resolveBattlefield(s,{battlefieldId:'shinto',revealHiddenEvents:true}).nextState;
 Object.assign(s,next);
 const result=next.battleResults.find(x=>x.battlefieldId==='shinto')!;
 expect(result.winnerPlayerIds).toContain(mode==='dark'?p.id:opponent.id);
 expect(next.cards.find(c=>c.instanceId===w.instanceId)?.zone).toBe(mode==='fights'?'discard':mode==='withdrawn'?'hand':'attack_area');
 if(mode==='fights'){
  expect(result.participantBreakdowns?.find(x=>x.playerId===p.id)?.effectivePower).toBe(0);
  expect(m.getPlayerView(opponent.id).exposedIntelByPlayer?.[p.id]?.map(c=>c.instanceId)).toEqual([w.instanceId]);
  expect(next.cards.find(c=>c.instanceId===other.instanceId)?.zone).toBe('hand');
  expect(resolveBattlefield(next,{battlefieldId:'shinto'}).nextState).toBe(next);
 }
});
it('plays the two action cards: Flag plays then draws, Three-Stage creates two temporary power-four attacks',async()=>{
 const {m,s,p,instance,setOwnHand,stage,must}=await setup();
 const f=instance(flag), k=instance(strike), basic=instance('card.cardb2');
 const extras=s.cards.filter(x=>x.ownerPlayerId===p.id&&/^card\.card[bq]/.test(x.definitionId)&&x.instanceId!==basic.instanceId).slice(0,3);
 // Stage two actual skill attacks while no mandatory hand attacks are present.
 setOwnHand([]);stage(f);stage(k);must({type:'confirm_staged_attack'});
 setOwnHand([basic.instanceId,...extras.map(c=>c.instanceId)]);
 for(const card of extras){
  const before=s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand').length;
  must({type:'activate_ability',cardInstanceId:f.instanceId,abilityId:'sc-okita-1.sincerity-flag'});
  const d=m.getPlayerView(p.id).pendingDecision!;
  must({type:'choose_target',decisionId:d.id,selectedIds:[card.instanceId]});
  expect(s.cards.find(x=>x.instanceId===card.instanceId)?.zone).toBe('attack_area');
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand')).toHaveLength(before);
 }
 expect(m.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:f.instanceId,abilityId:'sc-okita-1.sincerity-flag'}).ok).toBe(false);
 must({type:'activate_ability',cardInstanceId:k.instanceId,abilityId:'sc-okita-2.create-attacks'});
 const tokens=s.cards.filter(c=>c.generatedBy===k.instanceId&&c.zone==='attack_area');
 expect(tokens).toHaveLength(2);
 expect(tokens.map(c=>calculateCardPower(s,c.instanceId).value)).toEqual([4,4]);
 advanceAbilityPhase(s,'round_end');
 expect(s.cards.filter(c=>c.generatedBy===k.instanceId)).toHaveLength(0);
});
it('chooses the Haori passive in advance, gets round power and draws at the battle edge',async()=>{
 const {m,s,p,opponent,instance,setOwnHand,must}=await setup('advance');
 const h=instance(haori), basic=instance('card.cardb2');
 setOwnHand([basic.instanceId]);
 expect(m.getPlayerView(opponent.id).cards.some(c=>c.instanceId===basic.instanceId)).toBe(false);
 must({type:'activate_ability',cardInstanceId:h.instanceId,abilityId:'sc-okita-3.oath-haori'});
 expect(m.getPlayerView(opponent.id).cards.some(c=>c.instanceId===basic.instanceId)).toBe(true);
 const before=s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand').length;
 advanceAbilityPhase(s,'battle');
 expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand')).toHaveLength(before+1);
 const battle=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState.battleResults[0]!;
 expect(battle.participantBreakdowns?.find(x=>x.playerId===p.id)?.effectivePower).toBe(3);
 advanceAbilityPhase(s,'round_end');
});
it('preserves all fifteen compiled candidate rosters, three skills, twelve cards and signed restore',async()=>{
 const api=await import('../packages/rules/src/match-session');
 for(const group of groups){
  const m=api.createMatchSession({seed:20261205,startingServantIds:group,humanPlayerIds:humans});
  const r=api.restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
  for(const id of group){
   const p=r.state.players.find(x=>x.servantCardId===id)!;
   const cards=r.state.cards.filter(c=>c.ownerPlayerId===p.id);
   expect(cards.filter(c=>c.zone==='skill'&&c.definitionId.startsWith(id+'.'))).toHaveLength(3);
   expect(cards.filter(c=>['hand','deck'].includes(c.zone))).toHaveLength(12);
   if(id===okita)expect(cards.filter(c=>c.definitionId===weak&&['hand','deck'].includes(c.zone))).toHaveLength(1);
  }
 }
});


it('converts a real skill effect that removes Weak Constitution from hand to discard, without protecting other cards',async()=>{
 const {m,s,p,opponent,instance,relocate,must}=await setup();
 const w=instance(weak);
 const nero=s.cards.find(c=>c.ownerPlayerId===opponent.id&&c.definitionId==='servant.nero.skill.sc-nero-2')!;
 relocate(nero.instanceId,'attack_area').visibility={scope:'public'};
 s.abilityRuntime!.cardState[nero.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const transferred=relocate(w.instanceId,'hand');
 transferred.ownerPlayerId=opponent.id;transferred.controllerPlayerId=opponent.id;
 transferred.visibility={scope:'owner_only',ownerPlayerId:opponent.id};
 const normal=s.cards.find(c=>c.ownerPlayerId===opponent.id&&['hand','deck'].includes(c.zone)&&c.definitionId==='card.cardb3')!;
 relocate(normal.instanceId,'hand');
 s.round.prioritySeat=opponent.seat;
 must({type:'activate_ability',cardInstanceId:nero.instanceId,abilityId:'sc-nero-2.primordial-fire'},opponent.id);
 const d=m.getPlayerView(opponent.id).pendingDecision!;
 must({type:'choose_target',decisionId:d.id,selectedIds:[]},opponent.id);
 expect(s.cards.find(c=>c.instanceId===w.instanceId)?.zone).toBe('discard');
 expect(s.cards.find(c=>c.instanceId===normal.instanceId)?.zone).toBe('removed_from_game');
 expect(m.getPlayerView(p.id).exposedIntelByPlayer?.[opponent.id]?.some(c=>c.instanceId===w.instanceId)).toBeFalsy();
});

it('uses a neutral deck-list entry and excludes it from all attack attribute counts',()=>{
 const roster=lib.servants.find((s:{id:string})=>s.id===okita);
 expect(roster.startingDeck.entries.filter((e:{cardId?:string})=>e.cardId===weak)).toEqual([{entryType:'named',attribute:null,cardId:weak,copies:1}]);
 expect(Object.values(roster.startingDeck.attributeCounts).reduce((sum:number,x)=>sum+Number(x),0)).toBe(11);
 expect(roster.startingDeck.attributeCounts.special).toBe(2);
 expect(lib.rules.decks[okita].filter((x:string)=>x===weak)).toHaveLength(1);
});
it('restores the real settled battle without revealing or discarding another hand card',async()=>{
 const {m,s,p,opponent,instance,setOwnHand,relocate,api}=await setup('battle');
 const w=instance(weak), other=instance('card.cardb2'), ownAttack=instance('card.cardb4');
 setOwnHand([w.instanceId,other.instanceId]);
 const enemy=s.cards.find(c=>c.ownerPlayerId===opponent.id&&['deck','hand'].includes(c.zone)&&c.definitionId==='card.cardb3')!;
 for(const id of [ownAttack.instanceId,enemy.instanceId]){
  const c=relocate(id,'attack_area');c.visibility={scope:'public'};
  s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 (m as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 const battle=m.battleHistory.find(x=>x.battlefieldId==='shinto')!;
 expect(battle.participantBreakdowns?.find(x=>x.playerId===p.id)?.effectivePower).toBe(0);
 const restored=api.restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
 expect(restored.state.cards.find(c=>c.instanceId===w.instanceId)?.zone).toBe('discard');
 expect(restored.getPlayerView(opponent.id).exposedIntelByPlayer?.[p.id]?.map(c=>c.instanceId)).toContain(w.instanceId);
 expect(restored.getPlayerView(opponent.id).exposedIntelByPlayer?.[p.id]?.map(c=>c.instanceId)).not.toContain(other.instanceId);
 expect(restored.battleHistory.find(x=>x.battlefieldId==='shinto')?.winnerPlayerIds).toContain(opponent.id);
});
