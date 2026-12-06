import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {MatchSession,createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson,ROBIN_BOW_CARD,ROBIN_BOW_POISON} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,cardManaCost,initializeAbilityRuntime,initializeActionTurns,liveOngoing} from '../packages/rules/src/ability/interpreter';
const raw=JSON.parse(readFileSync('batch3-evidence/robin-poison-pilot.json','utf8'));
const skill=raw.cards.find((c:{id:string})=>c.id===ROBIN_BOW_CARD);
const seats=['p1','p2','p3','p4','p5','p6','p7'];
const restorePackKind='trusted_authoring_fixture' as const;
const ability={type:'activate_ability',cardInstanceId:'bow',abilityId:ROBIN_BOW_POISON} as const;

it.each([2,3] as const)('defeats only previously poisoned opponents when returning in round %i',round=>{
 const loaded=loadAuthoringJson({...raw,cards:[skill]});
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({seed:20261205,restorePackKind,humanPlayerIds:seats,startingServantIds:
  ['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 let session=m,s=m.state;
 const pack=s.abilityRuntime!.pack;
 const flags=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete flags.roundOpening;delete flags.matchReveal;
 s.players[0]!.servantCardId='servant.robin';
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=20;p.locationId=['p1','p2','p3'].includes(p.id)?'shinto':'miyama_town';}
 s.cards=s.cards.filter(c=>!['attack_area','field'].includes(c.zone));
 for(const [instanceId,definitionId,zone] of [['bow',skill.id,'skill'],['pair','basic.strength.3','hand']] as const)
  s.cards.push({instanceId,definitionId,zone,ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});initializeActionTurns(s);
 const send=(command:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const r=session.dispatchPlayerAction('p1',command);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 };
 const play=()=>{send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:'bow'});
  send({type:'stage_attack_card',cardInstanceId:'pair'});send({type:'confirm_staged_attack'});};
 const poison=()=>liveOngoing(s).filter(o=>o.abilityId===ROBIN_BOW_POISON);
 const defeat=()=>s.abilityRuntime!.effectDefeats?.filter(e=>e.abilityId===ROBIN_BOW_POISON).flatMap(e=>e.targetPlayerIds)??[];
 expect(cardManaCost(s,'bow')).toBe(0);
 const initialMana=s.players[0]!.mana, initialPairCost=cardManaCost(s,'pair');
 play();
 expect(s.players[0]!.mana).toBe(initialMana-initialPairCost);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(m.dispatchPlayerAction('p1',ability).ok).toBe(false);
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 expect(m.dispatchPlayerAction('p2',ability).ok).toBe(false);
 send(ability);
 expect(defeat()).toEqual([]);
 expect(poison().map(o=>[o.expiresAtRound,o.ruleModifiers[0]?.definition.targetPlayerIds])).toEqual([[3,['p2','p3']]]);
 expect(m.dispatchPlayerAction('p1',ability).ok).toBe(false);
 const bow=s.cards.find(c=>c.instanceId==='bow')!;
 bow.zone='skill';bow.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 s.abilityRuntime!.cardState.bow!.active=false;
 const pair=s.cards.find(c=>c.instanceId==='pair')!;
 pair.zone='hand';pair.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 s.abilityRuntime!.cardState.pair!.active=false;
 const persistenceSecret='batch3-robin-poison-fixture',persistenceScope='batch3-robin-poison';
 const recovery=new MatchSession({humanPlayerIds:seats,restorePackKind,persistenceSecret,persistenceScope},false);
 recovery.state=s;
 session=restoreMatchSession(JSON.parse(JSON.stringify(recovery.serializeSession())),{restorePackKind,persistenceSecret,persistenceScope});
 s=session.state;
 expect(poison()).toHaveLength(1);
 advanceAbilityPhase(s,'action',round);s.round.prioritySeat=1;initializeActionTurns(s);
 expect(poison()).toHaveLength(round===2?1:0);
 s.players.find(p=>p.id==='p3')!.locationId='miyama_town';
 s.players.find(p=>p.id==='p4')!.locationId='shinto';
 expect(cardManaCost(s,'bow')).toBe(6);
 const replayMana=s.players[0]!.mana, replayPairCost=cardManaCost(s,'pair');
 play();
 expect(s.players[0]!.mana).toBe(replayMana-6-replayPairCost);
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 send(ability);
 expect(defeat()).toEqual(round===2?['p2']:[]);
 expect(poison().at(-1)?.ruleModifiers[0]?.definition.targetPlayerIds).toEqual(['p2','p4']);
 for(let i=0;i<3;i++){
  const instanceId='strong-'+i;
  s.cards.push({instanceId,definitionId:'basic.strength.5',zone:'attack_area',ownerPlayerId:'p2',controllerPlayerId:'p2',visibility:{scope:'public'}});
  s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:round};
 }
 (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 const outcome=session.battleHistory.find(b=>b.battlefieldId==='shinto');
 expect(outcome?.winnerPlayerIds).toEqual(round===2?['p1']:['p2']);
});

it('rejects another card claiming the exact Poison Bow effect',()=>{
 const loaded=loadAuthoringJson({...raw,cards:[{...skill,id:'fixture.not-robin'}]});
 expect(loaded.report.some(x=>x.reason==='Unsupported exact Robin Hood poison bow contract')).toBe(true);
});
