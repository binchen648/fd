import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {advanceAbilityPhase,initializeActionTurns,resolveEffect} from '../packages/rules/src/ability/interpreter';
import {executeResolution} from '../packages/rules/src/ability/resolution-dataflow';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {timedResourceSuppressed,grantMana,spendMana,isTimedGlobalResourceSuppressionValidForRestore} from '../packages/rules/src/core/rule-overrides';
const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
const raw=JSON.parse(readFileSync('batch3-evidence/sitonai-source-bound.json','utf8'));
const id='servant.sitonai.skill.sc-sitonai-2';
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
type Match=ReturnType<typeof createMatchSession>;
function send(m:Match,p:string,a:Parameters<Match['dispatchPlayerAction']>[1]){
 const v=m.dispatchPlayerAction(p,a);expect(v.ok,JSON.stringify(v.rejection)).toBe(true);
}
function setup(reversed=false) {
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.sitonai','servant.chiron','servant.tristan','servant.vlad','servant.iskandar','servant.cu','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 for(let n=0;n<12&&m.state.abilityRuntime!.responseWindows.length;n++){
  const w=m.state.abilityRuntime!.responseWindows[0]!; send(m,w.controllerId,{type:'decline_this_window',windowId:w.id});
 }
 const player=m.state.players.find(p=>p.servantCardId==='servant.sitonai')!, other=m.state.players.find(p=>p.id!==player.id)!;
 const physical=m.state.cards.find(c=>c.ownerPlayerId===player.id&&c.definitionId===id)!;
 expect(m.state.cards.filter(c=>c.ownerPlayerId===player.id&&c.zone==='skill'&&c.definitionId.startsWith('servant.sitonai.'))).toHaveLength(3);
 expect(m.state.cards.filter(c=>c.ownerPlayerId===player.id&&['deck','hand'].includes(c.zone))).toHaveLength(12);
 const chosen=m.state.cards.find(c=>c.ownerPlayerId===player.id&&['hand','deck'].includes(c.zone)&&c.definitionId==='card.cardb1')!;
 for(const p of m.state.players){p.mana=20;p.locationId=p.id===player.id?'shinto':'miyama_town';}
 for(const c of m.state.cards)if(c.ownerPlayerId===player.id&&c.zone==='hand'&&c.instanceId!==chosen.instanceId)c.zone='deck';
 chosen.zone='hand';chosen.visibility={scope:'owner_only',ownerPlayerId:player.id};
 m.state.currentSituationModifiers=[];m.state.eventPlacements=[];
 advanceAbilityPhase(m.state,'action');m.state.round.prioritySeat=player.seat;initializeActionTurns(m.state);
 for(const a of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:physical.instanceId},{type:'stage_attack_card',cardInstanceId:chosen.instanceId},{type:'confirm_staged_attack'}] as const)send(m,player.id,a);
 expect(m.state.abilityRuntime!.revealedServants).toContain(player.id);
 if(reversed)m.state.abilityRuntime!.cardState[physical.instanceId]!.reversed=true;
 const available=m.getPlayerView(player.id).legalActions.filter(a=>a.type==='activate_ability'&&a.abilityId.startsWith('sc-sitonai-2.freeze-'));
 expect(available.map(a=>a.abilityId)).toEqual([reversed?'sc-sitonai-2.freeze-mana-gain':'sc-sitonai-2.freeze-draw']);
 send(m,player.id,available[0]!);
 return {m,me:player.id,other:other.id,source:physical.instanceId};
}
function draw(m:Match,p:string,source:string,tag:string,count=1){
 return executeResolution({state:m.state,controllerId:p,sourceCardId:source,abilityId:'test.draw',resolutionId:tag,effects:[{id:'draw',type:'draw_cards',player:'controller',count}]});
}
it('freezes ordinary draws for all players through the next round, even after source closes and signed restoration',()=>{
 let {m,me,other,source}=setup();
 for(const p of m.state.players){expect(timedResourceSuppressed(m.state,'normal_card_draw',p.id)).toBe(true);expect(timedResourceSuppressed(m.state,'mana_gain',p.id)).toBe(false);}
 const src=m.state.cards.find(c=>c.instanceId===source)!;
 src.zone='skill'; m.state.abilityRuntime!.cardState[source]!.active=false;
 m=restoreMatchSession(m.serializeSession());
 expect(draw(m,me,source,'frozen').results[0]).toMatchObject({status:'no_op',payload:{actualCount:0}});
 expect(()=>draw(m,me,source,'invalid',-1)).toThrow();
 const deck=m.state.cards.filter(c=>c.ownerPlayerId===me&&c.zone==='deck').length;
 const ctx={sourceCardId:source,controllerId:me,abilityId:'sc-sitonai-2.freeze-draw',variables:{},selections:{}};
 resolveEffect(m.state,ctx,{type:'draw_cards',count:1});
 expect(m.state.cards.filter(c=>c.ownerPlayerId===me&&c.zone==='deck')).toHaveLength(deck);
 for(const c of m.state.cards)if(c.ownerPlayerId===other&&c.zone==='hand')c.zone='discard';
 advanceAbilityPhase(m.state,'round_start',2);
 m.runUntilHumanInputOrRoundEnd();
 expect(m.state.cards.filter(c=>c.ownerPlayerId===other&&c.zone==='hand')).toHaveLength(0);
 expect(timedResourceSuppressed(m.state,'normal_card_draw',other)).toBe(true);
 for(let n=0;n<12&&m.state.abilityRuntime!.responseWindows.length;n++){
  const w=m.state.abilityRuntime!.responseWindows[0]!;send(m,w.controllerId,{type:'decline_this_window',windowId:w.id});
 }
 advanceAbilityPhase(m.state,'round_start',3);
 m.runUntilHumanInputOrRoundEnd();
 expect(timedResourceSuppressed(m.state,'normal_card_draw',other)).toBe(false);
 expect(m.state.cards.filter(c=>c.ownerPlayerId===other&&c.zone==='hand').length).toBeGreaterThan(0);
});
it('reversed branch blocks positive gain but not spending and follows the chosen draw variant',()=>{
 let {m,me,other,source}=setup(true);
 m=restoreMatchSession(m.serializeSession());
 const drawsBlocked=true;
 expect(timedResourceSuppressed(m.state,'normal_card_draw',other)).toBe(drawsBlocked);
 expect(draw(m,me,source,'reverse-test').results[0]?.status).toBe(drawsBlocked?'no_op':'applied');
 for(const p of m.state.players){p.mana=3;expect(grantMana(m.state,p.id,2).actualAmount).toBe(0);}
 spendMana(m.state,other,2);expect(m.state.players.find(p=>p.id===other)!.mana).toBe(1);
 advanceAbilityPhase(m.state,'round_start',2);expect(grantMana(m.state,other,2).actualAmount).toBe(0);
 advanceAbilityPhase(m.state,'round_start',3);expect(grantMana(m.state,other,2).actualAmount).toBe(2);
});
it('rejects widened/nested authoring and inauthentic snapshot records',()=>{
 const c=structuredClone(raw.cards.find((entry:{id:string})=>entry.id===id));
 const ability=c.abilities.find((a:{id:string})=>a.id.endsWith('freeze-draw'));
 ability.effects=[{type:'branch',branches:[{else:ability.effects}]}];
 expect(loadAuthoringJson({...raw,cards:[c]}).report.some(r=>r.reason.includes('exact action-phase reversal shell'))).toBe(true);
 const {m}=setup();
 expect(isTimedGlobalResourceSuppressionValidForRestore(m.state)).toBe(true);
 const bad=structuredClone(m.state) as unknown as {modeState:{timedGlobalResourceSuppression:{normal_card_draw:{sourceCardId:string}}}};
 bad.modeState.timedGlobalResourceSuppression.normal_card_draw.sourceCardId='invalid';
 expect(isTimedGlobalResourceSuppressionValidForRestore(bad as unknown as Match['state'])).toBe(false);
});
