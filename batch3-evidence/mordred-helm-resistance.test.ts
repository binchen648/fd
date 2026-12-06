import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,calculateCardPower,cardManaCost,isCanonicalGenericPendingDecisionForRestore,initializeAbilityRuntime,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {grantMana} from '../packages/rules/src/core/rule-overrides';
import {createMatchSession} from '../packages/rules/src/match-session';
const archive=JSON.parse(readFileSync('batch3-evidence/mordred-source-bound.json','utf8'));
const root='servant.mordred.skill.sc-mordred-',helm=root+'1',np=root+'2',res=root+'3';
function setup(bloomCost:number) {
 const archiveFixture={...archive,cards:archive.cards.map((c:any)=>({
  ...c, cardFace:{...c.cardFace,...(c.id===np?{cost:bloomCost}:{})},
  abilities:c.abilities.filter((a:{execution:{mode:string}})=>a.execution.mode!=='unsupported')
 }))};
 const d=loadAuthoringJson(archiveFixture);
 expect(d.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;delete mode.roundOpening;delete mode.matchReveal;
 s.round.activePhase='action';s.round.prioritySeat=1;s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players){p.mana=20;p.vp=10;p.locationId=['p1','p2'].includes(p.id)?'shinto':'magic_workshop';}
 s.players[0]!.servantCardId='servant.mordred';
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['hand','field','attack_area','skill'].includes(c.zone));
 for(const [instanceId,definitionId] of [['helm',helm],['np',np],['res',res]] as const)
  s.cards.push({instanceId,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 for(const [instanceId,definitionId,player] of [['same-magic','card.carda2','p2'],['away-magic','card.carda2','p3'],['same-strength','card.cardb2','p2']] as const)
  s.cards.push({instanceId,definitionId,ownerPlayerId:player,controllerPlayerId:player,zone:'attack_area',visibility:{scope:'public'}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...d.cards},characters:{...pack.characters,...d.characters}});initializeActionTurns(s);
 for(const instanceId of ['same-magic','away-magic','same-strength'])
  s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const must=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const r=m.dispatchPlayerAction('p1',cmd);expect(r.ok,JSON.stringify({cmd,rejection:r.rejection})).toBe(true);
 };
 must({type:'skip_normal_move'});
 return {m,s,must};
}
it('executes actual true-name concealment after a declared NP reveals it',()=>{
 const {m,s,must}=setup(1);
 for(const id of ['helm','np'])must({type:'stage_attack_card',cardInstanceId:id});
 must({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 must({type:'activate_ability',cardInstanceId:'helm',abilityId:helm+'.hide-name'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 expect(m.getPlayerView('p2').players.find(x=>x.id==='p1')?.servantPackage).toBeUndefined();
});
it('zeros opposing magecraft at the same battlefield but leaves others alone',()=>{
 const {s,must}=setup(1);
 for(const id of ['res','np'])must({type:'stage_attack_card',cardInstanceId:id});
 must({type:'confirm_staged_attack'});
 advanceAbilityPhase(s,'battle');
 const get=(id:string)=>calculateCardPower(s,id).value;
 const away=get('away-magic'),strength=get('same-strength');
 expect(get('same-magic')).toBeGreaterThan(0);
 must({type:'activate_ability',cardInstanceId:'res',abilityId:'sc-mordred-3.magic-resistance'});
 expect(get('same-magic')).toBe(0);expect(get('away-magic')).toBe(away);expect(get('same-strength')).toBe(strength);
});


const refundAbility=np+'.unpreventable-loss-refund';
const bloomAbility='sc-mordred-3.noble-bloom';
function resolve(s:ReturnType<typeof setup>['s'],m:ReturnType<typeof setup>['m']){
 advanceAbilityPhase(s,'battle');
 (m as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
}
function forceOpponentWin(s:ReturnType<typeof setup>['s']){
 for(const c of s.cards.filter(c=>c.ownerPlayerId==='p2'&&['hand','deck'].includes(c.zone)).slice(0,6)){
  c.zone='attack_area';c.visibility={scope:'public'};
  s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
}
it.each(['none','no-burst','closed','win'] as const)('settles the physical burst refund only once on actual eligible loss (%s)',variant=>{
 const {s,m,must}=setup(1);
 for(const id of ['helm','np'])must({type:'stage_attack_card',cardInstanceId:id});
 must({type:'confirm_staged_attack'});
 s.players[0]!.mana=8;
 if(variant!=='no-burst'){
  must({type:'activate_ability',cardInstanceId:'np',abilityId:np+'.mana-burst',variables:{X:3}});
  expect(s.players[0]!.mana).toBe(5);
  expect(s.abilityRuntime!.cardState.np?.values?.['burst-paid']).toBe(3);
 }
 if(variant==='closed')s.abilityRuntime!.cardState.np!.active=false;
 if(variant==='win') {
  for(const c of s.cards.filter(c=>c.controllerPlayerId==='p2'&&c.zone==='attack_area')) c.zone='discard';
 } else forceOpponentWin(s);
 s.cards.find(c=>c.instanceId==='res')!.zone='discard'; // Test the forced path, not the separate optional window.
 const r=s.abilityRuntime!;
 r.preventEffects=true;r.manaGainBlocked.push('p1');
 (s.ruleOverrides??={}).roundTotalManaGainCapByPlayer={p1:{regular:0,climax:0}};
 expect(grantMana(s,'p1',2).actualAmount).toBe(0);
 const findRefund=()=>s.abilityRuntime!.events.filter(e=>e.abilityId===refundAbility&&e.type==='mordred_burst_loss_refunded');
 processAbilityEvent(s,{id:'forged-loss',type:'after_controller_loses_battle',playerId:'p1',battlefieldId:'shinto'});
 expect(findRefund()).toHaveLength(0);
 resolve(s,m);
 const proof=Object.values(s.abilityRuntime!.trustedBattleResultSnapshots??{}).find(r=>r.battlefieldId==='shinto')!;
 expect(proof.battleParticipantIds).toContain('p1');
 if(variant==='win')expect(proof.winners).toContain('p1');else expect(proof.loserIds).toContain('p1');
 if(variant==='none'){
  expect(findRefund()).toMatchObject([{requestedDelta:2,delta:2,sourceCardId:'np',playerId:'p1',unpreventable:true}]);
  processAbilityEvent(s,{id:proof.resultId+':lose:p1',type:'after_controller_loses_battle',playerId:'p1',
   resultId:proof.resultId,battleId:proof.battleId,battlePhaseResolutionId:proof.battlePhaseResolutionId,battlefieldId:proof.battlefieldId});
  expect(findRefund()).toHaveLength(1);
 }else expect(findRefund()).toHaveLength(0);
});

it.each([
 [3,3,0,1], [4,4,0,2], [3,4,0,0], [3,2,9,1],
] as const)('compares actual paid NPs this battle; own=%s opposing=%s offsite=%s', (own,other,away,reward)=>{
 const {s,m,must}=setup(own);
 const r=s.abilityRuntime!;
 r.pack.cards['opposing-np']={...r.pack.cards[np]!,id:'opposing-np',cardFace:{...r.pack.cards[np]!.cardFace,cost:other},abilities:[]};
 s.cards.push({instanceId:'opponent-np',definitionId:'opposing-np',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'hand',
  visibility:{scope:'owner_only',ownerPlayerId:'p2'}});
 s.cards.push({instanceId:'opponent-pair',definitionId:'card.cardb2',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'hand',
  visibility:{scope:'owner_only',ownerPlayerId:'p2'}});
 s.cards.push({instanceId:'distant-np',definitionId:'opposing-np',ownerPlayerId:'p3',controllerPlayerId:'p3',zone:'attack_area',visibility:{scope:'public'}});
 r.cardState['distant-np']={active:true,faceDown:false,playedRound:s.round.roundNumber,paidManaOnPlay:away};
 (r.attackPlayFacts??=[]).push({instanceId:'distant-np',definitionId:'opposing-np',playerId:'p3',round:s.round.roundNumber,faceDown:false});
 s.round.prioritySeat=s.players.find(p=>p.id==='p2')!.seat;
 for(const cmd of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:'opponent-np'},
  {type:'stage_attack_card',cardInstanceId:'opponent-pair'},{type:'confirm_staged_attack'}] as const){
  const result=m.dispatchPlayerAction('p2',cmd);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 expect(s.abilityRuntime!.cardState['opponent-np']?.paidManaOnPlay).toBe(other);
 s.round.prioritySeat=s.players.find(p=>p.id==='p1')!.seat;
 for(const id of ['helm','np'])must({type:'stage_attack_card',cardInstanceId:id});
 must({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.cardState.np?.paidManaOnPlay).toBe(own);
 resolve(s,m);
 const action=m.getPlayerView('p1').legalActions.find(a=>a.type==='resolve_response'&&a.abilityId===bloomAbility);
 if(!reward){expect(action).toBeUndefined();return;}
 if(action?.type!=='resolve_response')throw new Error('Expected the optional bloom window');
 const rival=m.getPlayerView('p2').legalActions.find(a=>a.type==='resolve_response'&&a.abilityId===bloomAbility);
 expect(rival).toBeUndefined();
 const before=s.players[0]!.vp;
 must(action);
 expect(s.players[0]!.vp-before).toBe(reward);
 expect(m.dispatchPlayerAction('p1',action).ok).toBe(false);
});

const helmPlay=helm+'.close-and-play';
function helmSetup(){
 const {s,m,must}=setup(2);
 for(const id of ['regular-pair','spare-basic','second-spare'])
  s.cards.push({instanceId:id,definitionId:id==='spare-basic'?'card.cardb4':'card.cardb2',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 for(const id of ['helm','regular-pair'])must({type:'stage_attack_card',cardInstanceId:id});
 must({type:'confirm_staged_attack'});
 const activate={type:'activate_ability',cardInstanceId:'helm',abilityId:helmPlay} as const;
 expect(m.dispatchPlayerAction('p1',activate).ok).toBe(false);
 advanceAbilityPhase(s,'battle');
 const pending=()=>s.abilityRuntime!.pendingDecision!;
 const pick=(ids:string[],who='p1')=>m.dispatchPlayerAction(who,{type:'choose_target',decisionId:pending().id,selectedIds:ids});
 return {s,m,must,activate,pending,pick};
}
it('closes the active helm and pays for a basic card without an action ability',()=>{
 const {s,m,must,activate,pending,pick}=helmSetup();
 const before=s.players[0]!.mana, price=cardManaCost(s,'spare-basic');
 expect(price).toBeGreaterThan(0);
 must(activate);
 expect(pending().candidates).toContain('spare-basic');
 expect(isCanonicalGenericPendingDecisionForRestore(s,pending())).toBe(true);
 expect(m.getPlayerView('p2').legalActions.some(a=>a.type==='choose_target')).toBe(false);
 expect(pick(['spare-basic'],'p2').ok).toBe(false);
 expect(pick(['regular-pair']).ok).toBe(false);
 expect(s.players[0]!.mana).toBe(before);
 expect(s.abilityRuntime!.cardState.helm?.active).toBe(true);
 expect(pick(['spare-basic']).ok).toBe(true);
 expect(s.players[0]!.mana).toBe(before-price);
 expect(s.cards.find(c=>c.instanceId==='helm')?.zone).toBe('skill');
 expect(s.abilityRuntime!.cardState.helm?.active).toBe(false);
 expect(s.cards.find(c=>c.instanceId==='spare-basic')?.zone).toBe('attack_area');
 expect(s.abilityRuntime!.cardState['spare-basic']?.paidManaOnPlay).toBe(price);
 expect(m.dispatchPlayerAction('p1',activate).ok).toBe(false);
});
it('can cancel without consumption and plays the NP with its exact Action X in Combat',()=>{
 const {s,m,must,activate,pending,pick}=helmSetup();
 s.players[0]!.mana=8;
 const mana=()=>s.players[0]!.mana;
 must(activate); expect(pending().candidates).toContain('np'); {const result=pick(['np']);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);}
 expect(isCanonicalGenericPendingDecisionForRestore(s,pending())).toBe(true);
 expect(pending().candidates).toEqual([0,1,2,3,4,5,6].map(x=>'mordred-helm-x:'+x));
 expect(pick(['mordred-helm-x:7']).ok).toBe(false);expect(mana()).toBe(8);
 expect(pick([]).ok).toBe(true);
 expect(mana()).toBe(8);expect(s.abilityRuntime!.cardState.helm?.active).toBe(true);
 must(activate); expect(pending().candidates).toContain('np'); {const result=pick(['np']);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);}
 expect(pick(['mordred-helm-x:3']).ok).toBe(true);
 expect(mana()).toBe(3);
 expect(s.abilityRuntime!.cardState.np?.values?.['burst-paid']).toBe(3);
 expect(s.abilityRuntime!.cardState.np?.paidManaOnPlay).toBe(2);
 expect(calculateCardPower(s,'np').value).toBe(Number(archive.cards.find((c:{id:string})=>c.id===np).cardFace.basePower)+6);
 expect(m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'np',abilityId:np+'.mana-burst',variables:{X:0}}).ok).toBe(false);
});
