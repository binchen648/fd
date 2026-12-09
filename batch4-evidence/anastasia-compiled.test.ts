import {expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import type {RuleNode} from '../packages/rules/src/ability/types';
const library=JSON.parse(readFileSync('batch4-evidence/out-anastasia/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));
const hero='servant.anastasia';
const ids=['1','2','3'].map(i=>hero+'.skill.sc-anastasia-'+i);
const cfg={persistenceSecret:'b4-anastasia-local-test-only',persistenceScope:'b4:anastasia'};
const seats=Array.from({length:7},(_,i)=>'p'+(i+1));

async function board() {
 const sessionModule=await import('../packages/rules/src/match-session');
 const engine=await import('../packages/rules/src/ability/interpreter');
 const comb=await import('../packages/rules/src/core/combat-resolver');
 const cards=await import('../packages/rules/src/ability/card-instance-state');
 const terrain=await import('../packages/rules/src/core/terrain-advantage');
 const m=sessionModule.createMatchSession({seed:20261207,humanPlayerIds:seats,
   startingServantIds:[hero,'servant.kagetora','servant.jaguarman','servant.diarmuid','servant.angra','servant.enkidu','servant.gil'],...cfg});
 const s=m.state, p=s.players.find(p=>p.servantCardId===hero)!;
 const [other,remote]=s.players.filter(other=>other.id!==p.id);
 expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='skill'&&c.definitionId.startsWith(hero+'.')).map(c=>c.definitionId).sort()).toEqual(ids);
 expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&['hand','deck'].includes(c.zone)).map(c=>c.definitionId).sort())
   .toEqual(['card.cardq1','card.cardq1','card.cardq2','card.carda2','card.carda2','card.carda3','card.carda3','card.carda3','card.carda4',
     'basic.luck','basic.preparation','basic.preparation'].sort());
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:3,activePhase:'action',prioritySeat:p.seat};
 s.players.forEach(q=>{q.mana=12;q.locationId=[p.id,other!.id].includes(q.id)?'shinto':'miyama_town';});
 const id=(index:number)=>s.cards.find(c=>c.controllerPlayerId===p.id&&c.definitionId===ids[index])!.instanceId;
 const pack=s.abilityRuntime!.pack;
 delete s.abilityRuntime;
 engine.initializeAbilityRuntime(s,pack);
 const place=(instanceId:string,definitionId:string,ownerPlayerId:string,zone:'hand'|'attack_area'='attack_area')=>{
  s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,
   visibility:zone==='hand'?{scope:'owner_only',ownerPlayerId}:{scope:'public'}});
  if(zone==='attack_area')s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:3};
 };
 place('our-basic','card.carda1',p.id,'hand');
 place('our-agility','card.cardq1',p.id);
 place('peer-luck','basic.luck',other!.id);
 place('peer-scout','basic.surveil',other!.id);
 place('peer-prep','basic.preparation',other!.id);
 place('peer-plain','card.carda1',other!.id);
 place('peer-skill','servant.enkidu.skill.sc-enkidu-3',other!.id);
 place('remote','basic.luck',remote!.id);
 engine.initializeActionTurns(s);
 s.modeState={...s.modeState,actionTurns:{version:1,round:3,byPlayer:{[p.id]:{movement:'moved',regularPlay:'pending'}}}};
 const act=(a:Parameters<typeof m.dispatchPlayerAction>[1],ok=true,who=p.id,match=m)=>{
  const r=match.dispatchPlayerAction(who,a);expect(r.ok,JSON.stringify(r.rejection)).toBe(ok);
 };
 const play=(index:number)=>{
  act({type:'stage_attack_card',cardInstanceId:id(index)});
  act({type:'stage_attack_card',cardInstanceId:'our-basic'});
  act({type:'confirm_staged_attack'});
 };
 const battle=()=>{engine.advanceAbilityPhase(s,'battle');s.round.prioritySeat=p.seat;};
 const save=()=>sessionModule.restoreMatchSession(m.serializeSession(),cfg);
 const rules=(controllerId:string,sourceCardId:string,definitions:RuleNode[])=>{
  const rt=s.abilityRuntime!;
  const key='test-mod-'+(++rt.sequence);
  rt.ongoingEffects.push({id:key,sourceCardId,abilityId:key,controllerId,starts:'immediate',duration:'this_round',
   startRound:3,expiresAtRound:4,cleanup:'',sourceMustRemainActive:false,publicZones:[],
   ruleModifiers:definitions.map(definition=>({sourceCardId,controllerId,definition}))});
 };
 return {p,other:other!,remote:remote!,id,m,s,play,place,act,battle,save,engine,comb,cards,terrain,rules};
}
it('removes only non-skill Special text, retains the attack itself, and reveals the passive card without revealing identity',async()=>{
 const {s,p,other,remote,id,act,save,engine,terrain,m}=await board();
 const workshop=s.cards.find(c=>c.instanceId===id(0))!;
 const dash={type:'activate_ability',cardInstanceId:'peer-scout',abilityId:'basic.surveil.battle-dash'} as const;
 expect(engine.cardTextSuppressionSource(s,'peer-scout')).toBeUndefined();
 expect(terrain.hasRemoteOperationBonus(s,other.id,'shinto')).toBe(true);
 workshop.zone='field';workshop.visibility={scope:'public'};
 s.abilityRuntime!.cardState[workshop.instanceId]={active:true,faceDown:false,playedRound:3,residual:true};
 const p2Seat=other.seat;
 s.round.prioritySeat=p2Seat;
 expect(m.getPlayerView(other.id).legalActions).not.toContainEqual(dash);
 act(dash,false,other.id);
 expect(engine.calculateCardPower(s,'peer-scout').value).toBe(3);
 expect(terrain.hasRemoteOperationBonus(s,other.id,'shinto')).toBe(false);
 expect(engine.hasActiveRuleModifier(s,other.id,'immune_to_defeat','add',{requireActivation:true})).toBe(false);
 expect(engine.hasActiveRuleModifier(s,remote.id,'immune_to_defeat','add',{requireActivation:true})).toBe(true);
 expect(engine.cardTextSuppressionSource(s,'peer-skill')).toBeUndefined();
 expect(engine.cardTextSuppressionSource(s,'peer-plain')).toBeUndefined();
 engine.processAbilitySystemEvent(s,'test-b4-anastasia',{type:'controller_action_window',playerId:other.id});
 const restored=save();
 expect(restored.state.abilityRuntime!.cardExposureLedger?.filter(row=>row.instanceId===id(1))).toMatchObject([{scope:'public'}]);
 expect(restored.state.abilityRuntime!.revealedServants).not.toContain(p.id);
 expect(engine.cardTextSuppressionSource(restored.state,'peer-scout')?.card.instanceId).toBe(id(1));
 restored.state.abilityRuntime!.cardState[workshop.instanceId]!.active=false;
 expect(engine.cardTextSuppressionSource(restored.state,'peer-scout')).toBeUndefined();
 expect(terrain.hasRemoteOperationBonus(restored.state,other.id,'shinto')).toBe(true);
});
it('filters existing attributes only in the real combat activation and does not change printed attributes or attack power',async()=>{
 const {s,p,other,id,play,act,battle,save,engine,cards}=await board();
 const use={type:'activate_ability',cardInstanceId:id(1),abilityId:'sc-anastasia-2.retain-attributes'} as const;
 s.abilityRuntime!.cardState['peer-prep']!.attributeOverrides=['魔术','特殊','宝具'];
 s.abilityRuntime!.cardState['peer-skill']!.attributeOverrides=['宝具','魔术'];
 s.abilityRuntime!.cardState.remote!.attributeOverrides=['特殊','魔术'];
 play(1);act(use,false);battle();
 expect(cards.getEffectiveCardAttributes(s,'peer-plain')).toEqual(['魔术']);
 const plainPower=engine.calculateCardPower(s,'peer-plain').value;
 act(use);
 const r=save().state;
 expect(cards.getEffectiveCardAttributes(r,'peer-prep')).toEqual(['特殊','宝具']);
 expect(cards.getEffectiveCardAttributes(r,'peer-skill')).toEqual(['宝具']);
 expect(cards.getEffectiveCardAttributes(r,'peer-plain')).toEqual([]);
 expect(engine.calculateCardPower(r,'peer-plain').value).toBe(plainPower);
 expect(r.cards.find(c=>c.instanceId==='peer-plain')?.zone).toBe('attack_area');
 expect(cards.getEffectiveCardAttributes(r,'remote')).toEqual(['特殊','魔术']);
 expect(cards.getEffectiveCardAttributes(r,'our-basic')).toEqual(['魔术']);
 expect(r.abilityRuntime!.pack.cards['card.carda1']!.cardFace.attributes).toEqual(['魔术']);
 r.players.find(q=>q.id===other.id)!.locationId='miyama_town';
 expect(cards.getEffectiveCardAttributes(r,'peer-plain')).toEqual(['魔术']);
 r.players.find(q=>q.id===other.id)!.locationId=p.locationId;
 engine.advanceAbilityPhase(r,'round_start',4);
 expect(cards.getEffectiveCardAttributes(r,'peer-prep')).toContain('魔术');
});
it('keeps self and environmental penalties and foreign bonuses while blocking only foreign reductions on Magic and total',async()=>{
 const {s,p,other,id,play,act,battle,save,engine,comb,rules}=await board();
 play(2);battle();
 const use={type:'activate_ability',cardInstanceId:id(2),abilityId:'sc-anastasia-3.special-power-zero'} as const;
 const own={subject:'controller',object:'attack_card'};
 const hostile={subject:'opponents_at_same_battlefield',object:'attack_card'};
 const mod=(rule:string,operation:string,value:number,scope:RuleNode)=>({rule,operation,value,scope});
 const source='peer-plain';
 rules(p.id,'our-basic',[mod('attack.currentPower','add',-1,own),mod('battle.totalPower','add',-1,{subject:'controller'})]);
 rules(other.id,source,[mod('attack.currentPower','add',3,hostile),mod('battle.totalPower','add',3,hostile)]);
 rules(other.id,source,[mod('attack.currentPower','add',-2,hostile),mod('battle.totalPower','add',-2,hostile)]);
 rules(other.id,source,[mod('battle.totalPower','set',30,hostile),mod('battle.totalPower','set',4,hostile)]);
 const base=engine.calculateCardPower(s,'our-basic',-1).value;
 const agility=engine.calculateCardPower(s,'our-agility').value;
 expect(comb.getTotalPowerBreakdowns(s,{playerId:p.id,totalPower:10}).reduce((a,b)=>a+b.value,10)).toBe(4);
 act(use);
 act(use,false);
 const r=save().state;
 expect(engine.calculateCardPower(r,'our-basic',-1).value).toBe(base+2);
 expect(engine.calculateCardPower(r,'our-basic').value).toBe(base+3);
 expect(engine.calculateCardPower(r,'our-agility').value).toBe(agility);
 expect(engine.calculateCardPower(r,'peer-luck').value).toBe(0);
 expect(comb.getTotalPowerBreakdowns(r,{playerId:p.id,totalPower:10}).map(m=>m.value)).toEqual([-1,3,18]);
 expect(r.abilityRuntime!.revealedServants).toContain(p.id);
 engine.advanceAbilityPhase(r,'round_start',4);
 expect(engine.blocksOpponentPowerReduction(r,p.id,other.id,7,0)).toBe(false);
});
