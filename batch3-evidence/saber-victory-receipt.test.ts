import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {advanceAbilityPhase,cardManaCost,initializeAbilityRuntime,initializeActionTurns,loadAuthoringJson} from '../packages/rules/src/index';
import {processAbilityEvent,readSaberExcaliburVictory} from '../packages/rules/src/ability/interpreter';

const id='servant.saber.skill.sc-saber-np',ability='sc-saber-np.excalibur';
const source=JSON.parse(readFileSync('batch3-evidence/saber-victory-pilot.json','utf8'));
it.each(['win','loss','round10','no-declare','changed-site'] as const)('recognizes only a real armed round-11 victory (%s)',mode=>{
 const round=mode==='round10'?10:11;
 const card=source.cards.find((c:{id:string})=>c.id===id);
 const loaded=loadAuthoringJson({...source,cards:[card]});
 expect(loaded.report).toEqual([]);
 const restorePackKind='trusted_authoring_fixture' as const;
 const persistenceSecret='batch3-saber-finish-test',persistenceScope='batch3-saber-'+mode;
 const m=createMatchSession({seed:20261205,restorePackKind,persistenceSecret,persistenceScope,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 const flags=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete flags.roundOpening;delete flags.matchReveal;
 s.players[0]!.servantCardId='servant.saber';
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.roundNumber=round;s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=20;p.vp=p.id==='p1'?4:22;if(['p1','p2'].includes(p.id)) p.locationId='shinto';else delete p.locationId;}
 s.cards=s.cards.filter(c=>!['attack_area','field'].includes(c.zone));
 const add=(instanceId:string,definitionId:string,ownerPlayerId:string,zone:'skill'|'hand'|'attack_area')=>s.cards.push({
  instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,
  visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
 add('sword',id,'p1','skill');add('pair','basic.strength.3','p1','hand');
 for(let i=0;i<(mode==='loss'?5:1);i++) add('opponent-'+i,'basic.strength.5','p2','attack_area');
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});initializeActionTurns(s);
 for(const c of s.cards.filter(c=>c.instanceId.startsWith('opponent-')))
  s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:round};
 const send=(command:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const r=m.dispatchPlayerAction('p1',command);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 };
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:'sword'});send({type:'stage_attack_card',cardInstanceId:'pair'});send({type:'confirm_staged_attack'});
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 if(mode!=='no-declare')send({type:'activate_ability',cardInstanceId:'sword',abilityId:ability});
 processAbilityEvent(s,{type:'after_controller_wins_battle',playerId:'p1',id:'forged:win:p1',resultId:'forged',battlefieldId:'shinto',battlePhaseResolutionId:'battle-phase:'+round});
 expect(readSaberExcaliburVictory(s)).toBeUndefined();
 if(mode==='changed-site'){
  s.players[0]!.locationId='miyama_town';
  s.players[1]!.locationId='miyama_town';
 }
 (m as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 expect(m.battleHistory.find(b=>b.battlefieldId===(mode==='changed-site'?'miyama_town':'shinto'))?.winnerPlayerIds).toEqual([mode==='loss'?'p2':'p1']);
 if(mode==='win'){
  expect(readSaberExcaliburVictory(s)).toMatchObject({playerId:'p1',sourceCardId:'sword',battlefieldId:'shinto'});
  const stale=structuredClone(s);
  stale.abilityRuntime!.trustedBattleResultSnapshots={};
  expect(readSaberExcaliburVictory(stale)).toBeUndefined();
  const expected={kind:'winner',round:11,winnerPlayerId:'p1',reason:'saber_excalibur'};
  const current=m.projectToClientState('p1');
  expect(current.outcome).toMatchObject(expected);
  expect(current.finalRanking[0]).toMatchObject({playerId:'p1',rank:1});
  expect(current.finalRanking.some(row=>row.vp>current.finalRanking[0]!.vp)).toBe(true);
  expect(current.stopReason).toBe('match_complete');
  expect(m.getPlayerView('p1').legalActions).toEqual([]);
  expect(m.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(false);
  expect(m.logs.filter(log=>log.type==='final_scoring')).toHaveLength(1);
  const saved=JSON.parse(JSON.stringify(m.serializeSession()));
  const config={restorePackKind,persistenceSecret,persistenceScope};
  const recovered=restoreMatchSession(saved,config);
  expect(recovered.projectToClientState('p2').outcome).toMatchObject(expected);
  expect(recovered.projectToClientState('p2').finalRanking).toEqual(current.finalRanking);
  const changed=structuredClone(saved);
  changed.state.modeState.saberExcaliburVictory.playerId='p2';
  expect(()=>restoreMatchSession(changed,config)).toThrow();
 }else {
  expect(readSaberExcaliburVictory(s)).toBeUndefined();
  expect(m.projectToClientState('p1').outcome?.reason).not.toBe('saber_excalibur');
 }
});
