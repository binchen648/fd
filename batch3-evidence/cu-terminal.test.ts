import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,initializeActionTurns,advanceAbilityPhase,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {stageBattleTerminalEvent,flushBattleTerminalEvent} from '../packages/rules/src/ability/battle-terminal';

it.each(['win','loss','absent','closed'] as const)('Cu terminal VP uses only the frozen battle participants (%s)', mode=>{
 const archive=JSON.parse(readFileSync('batch3-evidence/cu-terminal-pilot.json','utf8'));
 const id='servant.cu.skill.sc-cu-3', skill=archive.cards.find((c:{id:string})=>c.id===id);
 const loaded=loadAuthoringJson({...archive,cards:[skill]});
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=25;p.locationId='shinto';p.vp=p.id==='p3'?1:5;}
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 for(const [instanceId,definitionId,zone] of [['source',id,'skill'],['paired','basic.strength.3','hand']] as const)
  s.cards.push({instanceId,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone,visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});
 initializeActionTurns(s);
 const send=(c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const result=m.dispatchPlayerAction('p1',c);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);};
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:'source'});
 send({type:'stage_attack_card',cardInstanceId:'paired'});send({type:'confirm_staged_attack'});
 advanceAbilityPhase(s,'battle');
 s.players.find(p=>p.id==='p3')!.locationId='miyama_town'; // Moved after battle; still an opponent in the receipt.
 if(mode==='closed')s.abilityRuntime!.cardState.source!.active=false;
 const participants=mode==='absent'?['p2','p3']:['p1','p2','p3'];
 const winners=mode==='win'?['p1']:['p2'],phase='battle-phase:'+s.round.roundNumber;
 const read=()=>s.players.slice(0,4).map(p=>p.vp);
 const before=read();
 processAbilityEvent(s,{type:'after_battle_result_determined',id:'fixture:result',battlePhaseResolutionId:phase,battlefieldId:'shinto',battleParticipantIds:participants,battleResult:{winners,loserIds:participants.filter(p=>!winners.includes(p))}});
 expect(read()).toEqual(before);
 const terminal=stageBattleTerminalEvent(s,{battlePhaseResolutionId:phase,battleIds:[],resultIds:[],scoringReceiptIds:[],battleParticipantIds:participants,battleOutcomes:[{battlefieldId:'shinto',participantPlayerIds:participants,winnerPlayerIds:winners}]});
 expect(terminal).toBeDefined();expect(flushBattleTerminalEvent(s)?.id).toBe(terminal?.id);
 const expected=mode==='win'?[before[0]!+2,before[1]!-2,0,before[3]]:mode==='loss'?[before[0]!+2,...before.slice(1)]:before;
 expect(read()).toEqual(expected);
 processAbilityEvent(s,terminal!);expect(read()).toEqual(expected);
});
