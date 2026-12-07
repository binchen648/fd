import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {MatchSession,createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {getEffectiveCardAttributes} from '../packages/rules/src/ability/card-instance-state';
import {initializeAbilityRuntime,initializeActionTurns,advanceAbilityPhase,liveOngoing} from '../packages/rules/src/ability/interpreter';
const archive=JSON.parse(readFileSync('batch3-evidence/enkidu-source-bound.json','utf8'));
const skill=archive.cards.find((c:{id:string})=>c.id.endsWith('sc-enkidu-2'));
const ability='sc-enkidu-2.chains-of-heaven';
const pids=['p1','p2','p3','p4','p5','p6','p7'];
const restorePackKind='trusted_authoring_fixture' as const;
const activate=(id:string,abilityId:string)=>({type:'activate_ability',cardInstanceId:id,abilityId} as const);
const fixtureAbility='fixture.noble-action';
it('binds all and only engaged opponents, persists through source closure and recovery, and expires after next round',()=>{
 const loaded=loadAuthoringJson({...archive,cards:[skill,{id:'fixture.noble',name:'Fixture NP',cardType:'basic_attack',
   cardFace:{attributes:['\u5b9d\u5177'],cost:1,basePower:3},playTiming:{phase:'action',window:'controller_play_card_window'},
   abilities:[{id:fixtureAbility,kind:'phase_action',activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},effects:[{type:'draw_cards',count:1}],execution:{mode:'automatic'}}]}]});
 expect(loaded.report).toEqual([]);
 let m=createMatchSession({seed:20261205,restorePackKind,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:pids});
 const s=m.state,pack=s.abilityRuntime!.pack;
 // The fixture deliberately starts after opening, before any card has been played.
 const opening=(s as unknown as {modeState:{roundOpening?:unknown;matchReveal?:unknown}}).modeState;
 delete opening.roundOpening;delete opening.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players){p.mana=25;p.locationId=['p1','p2','p3'].includes(p.id)?'shinto':'miyama_town';}
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 const add=(instanceId:string,definitionId:string,zone:'skill'|'hand'|'attack_area',ownerPlayerId='p1')=>s.cards.push({instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
 add('chains',skill.id,'skill');add('pair','basic.strength.3','hand');
 for(const p of ['p2','p6']){add('active-'+p,'fixture.noble','attack_area',p);add('hand-'+p,'fixture.noble','hand',p);add('normal-'+p,'basic.strength.3','hand',p);}
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});
 initializeActionTurns(s);
 const send=(p:string,c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const result=m.dispatchPlayerAction(p,c);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);};
 send('p1',{type:'skip_normal_move'});send('p1',{type:'stage_attack_card',cardInstanceId:'chains'});
 send('p1',{type:'stage_attack_card',cardInstanceId:'pair'});send('p1',{type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 for(const p of ['p2','p6'])s.abilityRuntime!.cardState['active-'+p]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 send('p1',activate('chains',ability));
 expect(m.getPlayerView('p1').pendingDecision).toBeUndefined();
 expect(liveOngoing(s).filter(o=>o.abilityId===ability).map(o=>o.ruleModifiers[0]?.definition.scope)).toEqual([{playerIds:['p2','p3']}]);
 s.round.prioritySeat=2;
 expect(m.getPlayerView('p2').legalActions).not.toContainEqual(activate('active-p2',fixtureAbility));
 expect(m.dispatchPlayerAction('p2',activate('active-p2',fixtureAbility)).ok).toBe(false);
 expect(s.abilityRuntime!.cardState['active-p2']!.active).toBe(true);
 s.round.prioritySeat=6;
 expect(m.getPlayerView('p6').legalActions).toContainEqual(activate('active-p6',fixtureAbility));
 const source=s.cards.find(c=>c.instanceId==='chains')!;source.zone='skill';s.abilityRuntime!.cardState.chains!.active=false;
 s.players.find(p=>p.id==='p2')!.locationId='miyama_town';
 const persistenceSecret='batch3-enkidu-runtime-fixture-secret',persistenceScope='batch3-enkidu-chains';
 const recovery=new MatchSession({humanPlayerIds:pids,restorePackKind,persistenceSecret,persistenceScope},false);
 recovery.state=s;
 const durable=JSON.parse(JSON.stringify(recovery.serializeSession()));
 m=restoreMatchSession(durable,{restorePackKind,persistenceSecret,persistenceScope});
 const restored=m.state;
 expect(liveOngoing(restored).filter(o=>o.abilityId===ability).map(o=>[o.startRound,o.expiresAtRound,o.ruleModifiers[0]?.definition.scope])).toEqual([[1,3,{playerIds:['p2','p3']}]]);
 const stage=(id:string)=>({type:'stage_attack_card',cardInstanceId:id} as const);
 advanceAbilityPhase(restored,'round_start',2);advanceAbilityPhase(restored,'action');
 restored.round.prioritySeat=2;initializeActionTurns(restored);
 send('p2',{type:'skip_normal_move'});
 expect(liveOngoing(m.state).filter(o=>o.abilityId===ability).map(o=>[o.startRound,o.expiresAtRound])).toEqual([[1,3]]);
 expect(getEffectiveCardAttributes(m.state,'hand-p2')).toEqual(['\u5b9d\u5177']);
 expect(m.state.cards.find(c=>c.instanceId==='chains')?.definitionId).toBe(skill.id);
 const before=restored.players.find(p=>p.id==='p2')!.mana;
 expect(m.dispatchPlayerAction('p2',stage('hand-p2')).rejection?.code).toBe('play_forbidden');
 expect(m.dispatchPlayerAction('p2',{...stage('hand-p2'),faceDown:true}).rejection?.code).toBe('play_forbidden');
 expect(restored.players.find(p=>p.id==='p2')!.mana).toBe(before);
 expect(m.getPlayerView('p2').legalActions).toContainEqual(stage('normal-p2'));
 advanceAbilityPhase(restored,'round_start',3);advanceAbilityPhase(restored,'action');
 restored.round.prioritySeat=2;initializeActionTurns(restored);
 send('p2',{type:'skip_normal_move'});
 expect(liveOngoing(restored).some(o=>o.abilityId===ability)).toBe(false);
 expect(m.getPlayerView('p2').legalActions).toContainEqual(stage('hand-p2'));
});
it('rejects an all-opponent or lengthened binding instead of silently widening it',()=>{
 const c=structuredClone(skill);
 c.abilities[1].targets[0].selector='all_opponents';
 c.abilities[1].effects[0].duration='round_count';
 expect(loadAuthoringJson({...archive,cards:[c]}).report.some(x=>x.reason.includes('exact Enkidu'))).toBe(true);
});
