import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {calculateCardPower,cardManaCost,initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
import {getEffectiveCardAttributes} from '../packages/rules/src/ability/card-instance-state';
const raw=JSON.parse(readFileSync('batch3-evidence/enkidu-armament-stack-probe.json','utf8'));
const id='servant.enkidu.skill.sc-enkidu-1';
const pids=['p1','p2','p3','p4','p5','p6','p7'];
const config={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'fixture-enkidu-stack-only',persistenceScope:'fixture:enkidu-stack-only'};
const stack={type:'activate_ability',cardInstanceId:'armament',abilityId:'sc-enkidu-1.stack'} as const;
function setup(){
 const top={id:'fixture.ability-basic',name:'Basic with a genuine ability',cardType:'basic_attack',
   cardFace:{attributes:['魔术'],cost:3,basePower:8},playTiming:{phase:'action',window:'controller_play_card_window'},
   abilities:[{id:'fixture.inherited',kind:'phase_action',activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},effects:[{type:'draw_cards',count:1}],execution:{mode:'automatic'}}]};
 const loaded=loadAuthoringJson({...raw,cards:[...raw.cards,top]});
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({...config,seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:pids});
 const s=m.state,pack=s.abilityRuntime!.pack;
 const mode=(s as unknown as {modeState:Record<string,unknown>}).modeState;delete mode.roundOpening;delete mode.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=25;p.locationId='shinto';}
 s.players[0]!.servantCardId='servant.enkidu';
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 for(const [instanceId,definitionId,zone,ownerPlayerId] of [['armament',id,'attack_area','p1'],['separate',id,'skill','p1'],
 ['bottom','card.cardq1','enkidu-stack:armament','p1'],['chosen',top.id,'hand','p1'],['non-basic',id,'hand','p1'],['foreign',top.id,'hand','p2']] as const)
 s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards},characters:{...pack.characters,...loaded.characters}});
 initializeActionTurns(s);
 s.abilityRuntime!.cardState.armament={active:true,faceDown:false,playedRound:s.round.roundNumber,attributeOverrides:['迅捷']};
 const dispatch=(cmd:Parameters<typeof m.dispatchPlayerAction>[1],pid='p1')=>m.dispatchPlayerAction(pid,cmd);
 const must=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=dispatch(cmd);expect(r.ok,JSON.stringify({cmd,rejection:r.rejection})).toBe(true)};
 return {s,m,dispatch,must};
}
it('moves only a chosen own physical basic card on top, reads all four inherited fields from that top, and restores real order',()=>{
 const {s,m,dispatch,must}=setup();
 expect(cardManaCost(s,'armament')).toBe(0);
 expect(cardManaCost(s,'separate')).toBe(1);
 expect(dispatch(stack,'p2').ok).toBe(false);
 must(stack);
 const d=m.getPlayerView('p1').pendingDecision!;
 expect(d).toBeDefined();
 expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(['chosen']);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 expect(dispatch({type:'choose_target',decisionId:d.id,selectedIds:['non-basic']}).ok).toBe(false);
 expect(dispatch({type:'choose_target',decisionId:d.id,selectedIds:['foreign']}).ok).toBe(false);
 must({type:'choose_target',decisionId:d.id,selectedIds:['chosen']});
 const getIds=(st:typeof s)=>st.cards.filter(c=>c.zone==='enkidu-stack:armament').map(c=>c.instanceId);
 expect(getIds(s)).toEqual(['bottom','chosen']);
 expect(m.getPlayerView('p2').cards.some(c=>c.instanceId==='chosen')).toBe(false);
 expect(cardManaCost(s,'armament')).toBe(3);
 expect(cardManaCost(s,'separate')).toBe(1);
 expect(calculateCardPower(s,'armament').value).toBe(8);
 expect(getEffectiveCardAttributes(s,'armament')).toEqual(['魔术']);
 const hand=(st:typeof s)=>st.cards.filter(c=>c.ownerPlayerId==='p1' && c.zone==='hand').length; const old=hand(s);
 must({type:'activate_ability',cardInstanceId:'armament',abilityId:'fixture.inherited'});
 expect(hand(s),JSON.stringify(s.abilityRuntime!.events.slice(-4))).toBe(old+1);
 const snapshot=JSON.parse(JSON.stringify(m.serializeSession()));
 const restored=restoreMatchSession(snapshot,config);
 expect(getIds(restored.state)).toEqual(['bottom','chosen']);
 expect(cardManaCost(restored.state,'armament')).toBe(3);
 expect(calculateCardPower(restored.state,'armament').value).toBe(8);
 expect(getEffectiveCardAttributes(restored.state,'armament')).toEqual(['魔术']);
 const rewritten=structuredClone(snapshot);
 const cards=rewritten.state.cards.sort((a:{instanceId:string},b:{instanceId:string})=>a.instanceId==='bottom'?1:b.instanceId==='bottom'?-1:0);
 expect(cards.filter((c:{zone:string})=>c.zone==='enkidu-stack:armament').map((c:{instanceId:string})=>c.instanceId)).toEqual(['chosen','bottom']);
 expect(()=>restoreMatchSession(rewritten,config)).toThrow();
});


it('rejects skipping the top and grants only the actually discarded prefix attributes to active own attacks',()=>{
 const {s,m,dispatch,must}=setup();
 const bottom=s.cards.find(c=>c.instanceId==='bottom')!;
 bottom.definitionId='card.cardb1';
 s.cards.push({instanceId:'middle',definitionId:'card.cardq1',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'enkidu-stack:armament',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 for(const [instanceId,ownerPlayerId,faceDown] of [['active-own','p1',false],['covered-own','p1',true],['active-opponent','p2',false]] as const){
  s.cards.push({instanceId,definitionId:'card.cardb1',ownerPlayerId,controllerPlayerId:ownerPlayerId,zone:'attack_area',visibility:faceDown?{scope:'owner_only',ownerPlayerId}:{scope:'public'}});
  s.abilityRuntime!.cardState[instanceId]={active:true,faceDown,playedRound:s.round.roundNumber};
 }
 must(stack);
 must({type:'choose_target',decisionId:m.getPlayerView('p1').pendingDecision!.id,selectedIds:['chosen']});
 const consume={type:'activate_ability',cardInstanceId:'armament',abilityId:'sc-enkidu-1.discard-top'} as const;
 must(consume);
 const d=m.getPlayerView('p1').pendingDecision!;
 expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual(['chosen','middle','bottom']);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 expect(dispatch({type:'choose_target',decisionId:d.id,selectedIds:['chosen','bottom']}).ok).toBe(false);
 expect(s.cards.filter(c=>c.zone==='enkidu-stack:armament').map(c=>c.instanceId)).toEqual(['bottom','middle','chosen']);
 expect(getEffectiveCardAttributes(s,'active-own')).toEqual(['力量']);
 must({type:'choose_target',decisionId:d.id,selectedIds:['middle','chosen']});
 const zones=(ids:string[])=>ids.map(id=>s.cards.find(c=>c.instanceId===id)?.zone);
 expect(zones(['bottom','middle','chosen'])).toEqual(['enkidu-stack:armament','discard','discard']);
 expect(cardManaCost(s,'armament')).toBe(0);
 expect(calculateCardPower(s,'armament').value).toBe(2);
 expect(getEffectiveCardAttributes(s,'active-own')).toEqual(['力量','魔术','迅捷']);
 expect(getEffectiveCardAttributes(s,'covered-own')).toEqual(['力量']);
 expect(getEffectiveCardAttributes(s,'active-opponent')).toEqual(['力量']);
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),config);
 expect(getEffectiveCardAttributes(restored.state,'active-own')).toEqual(['力量','魔术','迅捷']);
 expect(getEffectiveCardAttributes(restored.state,'active-opponent')).toEqual(['力量']);
});
