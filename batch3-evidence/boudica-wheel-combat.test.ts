import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {MatchSession,createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson,cardManaCost,advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/index';
import {projectCurrentPlayerPowers} from '../packages/rules/src/core/combat-resolver';

const raw=JSON.parse(readFileSync('batch3-evidence/boudica-with-oath-blocked.json','utf8'));
const id='servant.boudica.skill.sc-boudica-1';
const humanPlayerIds=['p1','p2','p3','p4','p5','p6','p7'];
const restorePackKind='trusted_authoring_fixture' as const;
it.each(['power','move','no-mana','pass','power-limit','pass-limit','returned-limit','dark-limit'] as const)('executes only the selected Wheel combat clause (%s)',mode=>{
 const limited=mode.endsWith('-limit');
 const archive=limited?JSON.parse(readFileSync('batch3-evidence/boudica-close-immunity-candidate.json','utf8')):raw;
 const rawCard=archive.cards.find((c:{id:string})=>c.id===id);
 // Isolate the already mapped clauses; both unresolved rules remain in the complete archive.
 const loaded=loadAuthoringJson({...archive,cards:[{...rawCard,abilities:rawCard.abilities.filter((a:{execution:{mode:string}})=>a.execution.mode==='automatic')}]});
 expect(loaded.report).toEqual([]);
 let m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds,restorePackKind});
 let s=m.state;
 const pack=s.abilityRuntime!.pack;
 const flags=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete flags.roundOpening;delete flags.matchReveal;
 s.players[0]!.servantCardId='servant.boudica';
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=15;if(['p1','p2'].includes(p.id))p.locationId='shinto';else delete p.locationId;}
 s.cards=s.cards.filter(c=>!['attack_area','field'].includes(c.zone));
 for(const [instanceId,definitionId,ownerPlayerId,zone] of [
   ['wheel',id,'p1','skill'],['pair','basic.strength.3','p1','hand'],['enemy','basic.strength.5','p2','attack_area']
 ] as const)s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,
   visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});initializeActionTurns(s);
 s.abilityRuntime!.cardState.enemy={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const send=(command:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=m.dispatchPlayerAction('p1',command);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
 const read=()=>s.cards.find(c=>c.instanceId==='wheel');
 const act=(kind:string)=>({type:'activate_ability',cardInstanceId:'wheel',abilityId:id+'.'+kind} as const);
 send({type:'skip_normal_move'});
 if(mode==='dark-limit'){
  const initial=s.players[0]!.mana;
  expect(m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:'wheel',faceDown:true}).rejection?.code).toBe('illegal_face_down');
  expect(s.abilityRuntime!.abilityUsage['play:wheel:'+id+'.release']).toBeUndefined();
  expect(read()?.zone).toBe('skill');
  expect(s.players[0]!.mana).toBe(initial);
  return;
 }
 send({type:'stage_attack_card',cardInstanceId:'wheel'});
 send({type:'stage_attack_card',cardInstanceId:'pair'});
 const quote=cardManaCost(s,'wheel')+cardManaCost(s,'pair'), mana=s.players[0]!.mana;
 expect(cardManaCost(s,'wheel')).toBe(4);
 send({type:'confirm_staged_attack'});
 expect(s.players[0]!.mana).toBe(mana-quote);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 if(limited)expect(s.abilityRuntime!.abilityUsage['play:wheel:'+id+'.release']).toBe(1);
 if(mode==='returned-limit'){
  // A boundary fixture for a wheel returned before replay, not evidence for the external close route.
  read()!.zone='skill';
  s.abilityRuntime!.cardState.wheel!.active=false;
  advanceAbilityPhase(s,'action',s.round.roundNumber+1);
  s.round.prioritySeat=1;initializeActionTurns(s);
  send({type:'skip_normal_move'});
  const before=s.players[0]!.mana;
  expect(m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:'wheel'}).rejection?.code).toBe('card_limit_reached');
  expect(s.players[0]!.mana).toBe(before);
  return;
 }
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 const power=()=>projectCurrentPlayerPowers(s,['p1','p2']);
 if(mode==='power'||mode==='power-limit'){
  const before=power();
  send(act('power-and-arm-close'));
  expect(power()).toEqual({p1:before.p1!+5,p2:before.p2});
  expect(m.dispatchPlayerAction('p1',act('power-and-arm-close')).ok).toBe(false);
  expect(read()?.zone).toBe('attack_area');
  const persistenceScope='batch3-boudica-wheel',persistenceSecret='batch3-local-wheel-fixture';
  const recovery=new MatchSession({humanPlayerIds,persistenceScope,persistenceSecret,restorePackKind},false);
  recovery.state=s;
  m=restoreMatchSession(JSON.parse(JSON.stringify(recovery.serializeSession())),{persistenceScope,persistenceSecret,restorePackKind});
  s=m.state;
  expect(power()).toEqual({p1:before.p1!+5,p2:before.p2});
  if(limited){
   const original=s.cards;
   s.cards=original.filter(c=>c.instanceId==='wheel');
   try {
    processAbilityEvent(s,{type:'after_battle_ended',id:'fixture-not-a-terminal-receipt',battlePhaseResolutionId:'battle-phase:'+s.round.roundNumber});
   } finally {s.cards=original;}
   expect(read()?.zone).toBe('attack_area');
  }
 }else if(mode==='no-mana'){
  const initial=s.players[0]!.locationId;
  s.players[0]!.mana=1;
  const result=m.dispatchPlayerAction('p1',act('move'));
  if(result.ok){
   const w=m.getPlayerView('p1').pendingDecision!;
   expect(w).toBeDefined();
   expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:w.id,selectedIds:[w.candidates[0]!]}).ok).toBe(false);

  }
  expect(s.players[0]!.locationId).toBe(initial);
  expect(s.players[0]!.mana).toBe(1);
  return;
 }else if(mode==='move'){
  const oldLocation=s.players[0]!.locationId, pre=s.players[0]!.mana;
  send(act('move'));
  const w=m.getPlayerView('p1').pendingDecision!;
  expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
  const location=w.candidates.find(c=>c!==oldLocation)!;
  expect(location).toBeDefined();
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:w.id,selectedIds:['fixture-invalid-location']}).ok).toBe(false);
  send({type:'choose_target',decisionId:w.id,selectedIds:[location]});
  expect(s.players[0]!.locationId).toBe(location);
  expect(s.players[0]!.mana).toBe(pre-2);
 }
 (m as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 if(mode==='power'||mode==='power-limit')expect(s.abilityRuntime!.cardState.wheel?.active).not.toBe(true);
 else expect(s.abilityRuntime!.cardState.wheel?.active).toBe(true);
 if(mode==='power-limit')expect(read()?.zone).toBe('removed_from_game');
 if(mode==='pass-limit')expect(read()?.zone).toBe('attack_area');
});
