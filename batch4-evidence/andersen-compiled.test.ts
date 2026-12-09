import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
const library=JSON.parse(readFileSync('batch4-evidence/out-andersen/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));
const hero='servant.andersen', story=hero+'.skill.sc-andersen-2';
const seats=['p1','p2','p3','p4','p5','p6','p7'];
const ids=[hero,'servant.diarmuid','servant.angra','servant.enkidu','servant.mordred','servant.gil','servant.robin'];
const cfg={persistenceSecret:'b4andersen-story',persistenceScope:'b4:andersen-story'};
const deck=['card.cardq1','card.cardq1','card.cardq2','card.carda1','card.carda1','card.carda1','card.carda1','card.carda2','card.carda2',
'basic.preparation','basic.preparation','basic.preparation'].sort();
it('the isolated compiled Andersen starts in a real seven-seat session with all 3 skills and the exact original 12',async()=>{
 const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
 const m=createMatchSession({seed:20261206,humanPlayerIds:seats,startingServantIds:ids,...cfg});
 for(const state of [m.state,restoreMatchSession(m.serializeSession(),cfg).state]){
  expect(state.players).toHaveLength(7);
  const p=state.players.find(p=>p.servantCardId===hero)!;
  expect(state.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='skill'&&c.definitionId.startsWith(hero+'.skill.')).map(c=>c.definitionId).sort())
   .toEqual([1,2,3].map(i=>hero+'.skill.sc-andersen-'+i));
  expect(state.cards.filter(c=>c.ownerPlayerId===p.id&&['deck','hand'].includes(c.zone)).map(c=>c.definitionId).sort()).toEqual(deck);
 }
});
async function setup(){
 const rules=await import('../packages/rules/src/match-session');
 const engine=await import('../packages/rules/src/ability/interpreter');
 const m=rules.createMatchSession({seed:20261206,humanPlayerIds:seats,startingServantIds:ids,...cfg});
 const s=m.state,p=s.players.find(x=>x.servantCardId===hero)!, opp=s.players.find(x=>x.id!==p.id)!;
 const src=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===story)!;
 const basics=s.cards.filter(c=>c.ownerPlayerId===p.id&&c.definitionId==='basic.preparation');
 const [pair,held]=basics;
 for(const c of [pair!,held!]){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:p.id};}
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:p.seat,startingSeat:p.seat};
 p.locationId='shinto';opp.locationId='shinto';p.mana=9;p.vp=11;
 s.players.filter(x=>x.id!==p.id&&x.id!==opp.id).forEach(x=>x.locationId='magic_workshop');
 const pack=s.abilityRuntime!.pack;
 delete s.abilityRuntime;engine.initializeAbilityRuntime(s,pack);
 engine.initializeActionTurns(s);
 const act=(a:Parameters<typeof m.dispatchPlayerAction>[1],ok=true)=>{
   const r=m.dispatchPlayerAction(p.id,a);
   expect(r.ok,JSON.stringify({action:a,rejection:r.rejection})).toBe(ok);
 };
 return {m,s,p,opp,src,pair:pair!,held:held!,rules,engine,act};
}
it('native play activates live X and changes only own basic Special identities and battle immunity; closure reverses them',async()=>{
 const {m,s,p,opp,src,pair,held,rules,engine,act}=await setup();
 const view=(who:string,id:string)=>engine.projectAbilityState(m.state,who).cards.find(c=>c.instanceId===id);
 expect(view(p.id,held.instanceId)?.effectiveName).toBeUndefined();
 act({type:'skip_normal_move'});act({type:'stage_attack_card',cardInstanceId:src.instanceId});
 act({type:'stage_attack_card',cardInstanceId:pair.instanceId});act({type:'confirm_staged_attack'});
 expect(s.players.find(x=>x.id===p.id)!.mana).toBe(0);
 expect(s.abilityRuntime!.revealedServants).toContain(p.id);
 expect(engine.calculateCardPower(s,src.instanceId).value).toBe(3);
 const alias=await import('../packages/rules/src/ability/andersen-story');
 expect(alias.hasStoryLuck(s,src.instanceId)).toBe(false);
 expect(view(p.id,held.instanceId)).toMatchObject({effectiveName:'幸运',grantedRulesText:alias.GRANTED_LUCK_TEXT,definitionId:'basic.preparation'});
 expect(view(opp.id,held.instanceId)).toBeUndefined();
 expect(view(p.id,pair.instanceId)).toMatchObject({effectiveName:'幸运',currentPower:2});
 const matches=()=>engine.resolveTargetCandidates(s,p.id,src.instanceId,{id:'luck',type:'card_instance',scope:{zone:'hand',owner:'controller',controller:'self'},
    count:{min:0,max:12},constraints:[{type:'has_card_id',cardId:'basic.luck'}]});
 expect(matches()).toContain(held.instanceId);
 expect(engine.hasActiveRuleModifier(s,p.id,'immune_to_defeat','add',{requireActivation:true})).toBe(false);
 engine.advanceAbilityPhase(s,'battle');
 expect(engine.hasActiveRuleModifier(s,p.id,'immune_to_defeat','add',{requireActivation:true})).toBe(true);
 const {applyDefeatStatus}=await import('../packages/rules/src/phases/battle-phase');
 expect(applyDefeatStatus(s,p.id).players.find(x=>x.id===p.id)?.statusEffects??[]).not.toContain('defeated');
 expect(applyDefeatStatus(s,opp.id).players.find(x=>x.id===opp.id)?.statusEffects).toContain('defeated');
 const after=rules.restoreMatchSession(m.serializeSession(),cfg);
 expect(engine.calculateCardPower(after.state,src.instanceId).value).toBe(3);
 expect(alias.hasStoryLuck(after.state,held.instanceId)).toBe(true);
 const effects=await import('../packages/rules/src/core/scoring-resolver');
 const winner=p.id, other=opp.id;
 const local=s.map.locations.find(x=>x.id==='shinto')!;
 local.rewardHooks=['location_rewards','recon_rewards','competition_rewards'];
 local.vpRewardRules={...local.vpRewardRules,location:2,recon:3};
 s.battleResults=[{battlefieldId:'shinto',winnerPlayerIds:[winner,other],vpReward:4,vpAdjustments:[
   {playerId:winner,source:'competition_vp',label:'shinto.competition',delta:1},
   {playerId:winner,source:'location_vp',label:'shinto.location',delta:2},
   {playerId:winner,source:'battle_vp',label:'basic.preparation.win_bonus',delta:2},
   {playerId:winner,source:'battle_vp',label:'existing-negative-effect',delta:-1},
 ]} as (typeof s.battleResults)[number]];
 const vp=(state:typeof s,id=winner)=>state.players.find(x=>x.id===id)!.vp;
 const scored=effects.applyBattleScoring(s).nextState;
 expect(vp(scored)).toBe(vp(s)+1);
 expect(vp(scored,other)).toBe(vp(s,other)+4);
 expect(vp(effects.applyOccupiedLocationRewards(s).nextState)).toBe(vp(s));
 expect(vp(effects.applyOccupiedLocationRewards(s).nextState,other)).toBe(vp(s,other)+5);
 s.players.find(x=>x.id===p.id)!.vp=16;
 expect(engine.calculateCardPower(s,src.instanceId).value).toBe(4);
 // Exercise live readers after source leaves, without mutating any copied definition.
 s.cards.find(c=>c.instanceId===src.instanceId)!.zone='discard';
 s.abilityRuntime!.cardState[src.instanceId]!.active=false;
 expect(alias.blocksBaseVpGain(s,p.id)).toBe(false);
 expect(engine.hasActiveRuleModifier(s,p.id,'immune_to_defeat','add',{requireActivation:true})).toBe(false);
 expect(matches()).not.toContain(held.instanceId);
 expect(view(p.id,held.instanceId)?.effectiveName).toBeUndefined();
 expect(vp(effects.applyBattleScoring(s).nextState)).toBe(vp(s)+8);
});

it('official battle awards the preserved Remote Operation effect but no baseline VP under the Story',async()=>{
 const {m,s,p,opp,src,pair,act,engine,rules}=await setup();
 act({type:'skip_normal_move'});act({type:'stage_attack_card',cardInstanceId:src.instanceId});
 act({type:'stage_attack_card',cardInstanceId:pair.instanceId});act({type:'confirm_staged_attack'});
 const enemy={instanceId:'story-enemy-attack',definitionId:'card.cardq1',zone:'attack_area',
   ownerPlayerId:opp.id,controllerPlayerId:opp.id,visibility:{scope:'public' as const}};
 s.cards.push(enemy);s.abilityRuntime!.cardState[enemy.instanceId]={active:true,faceDown:false,playedRound:1};
 engine.advanceAbilityPhase(s,'battle');s.round.prioritySeat=p.seat;
 for(let i=0;i<24&&m.state.round.activePhase==='battle';i++){
   const r=m.passPriority(m.projectToClientState().priorityPlayerId);
   expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 }
 const result=Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(b=>b.battlefieldId==='shinto');
 expect(result?.winners,JSON.stringify({round:m.state.round,proof:result,log:m.state.log.slice(-8)})).toContain(p.id);
 expect(m.state.players.find(x=>x.id===p.id)!.vp).toBe(13);
 expect(rules.restoreMatchSession(m.serializeSession(),cfg).state.players.find(x=>x.id===p.id)!.vp).toBe(13);
});
