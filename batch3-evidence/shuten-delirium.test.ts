import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {MatchSession,createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson,SHUTEN_DELIRIUM} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
const pids=['p1','p2','p3','p4','p5','p6','p7'];
const restorePackKind='trusted_authoring_fixture' as const;
const raw=JSON.parse(readFileSync('batch3-evidence/shuten-source-bound.json','utf8'));
const poison=raw.cards.find((c:{id:string})=>c.id.endsWith('sc-shuten-2'));
it.each(['open','closed','residual'])('applies Delirium to real physical cards (%s)',mode=>{
 const closed=mode==='closed';
 const closer={id:'fixture.close',name:'Fixture closer',cardType:'servant_skill',playTiming:{phase:'action',window:'controller_play_card_window'},cardFace:{attributes:['魔术'],cost:1,basePower:1},
  abilities:[{id:'fixture.close-basic',kind:'phase_action',activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},
   effects:[{type:'close_cards',cardIds:['basic.strength.3'],selection:'all'}],execution:{mode:'automatic'}}]};
 const loaded=loadAuthoringJson({...raw,cards:[poison,closer]});
 expect(loaded.report).toEqual([]);
 expect(loadAuthoringJson({...raw,cards:[{...poison,id:'fixture.wrong-shuten'}]}).report.length).toBeGreaterThan(0);
 const m=createMatchSession({seed:20261205,restorePackKind,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:pids});
 const s=m.state,pack=s.abilityRuntime!.pack;
 const opening=(s as unknown as {modeState:{roundOpening?:unknown;matchReveal?:unknown}}).modeState;
 delete opening.roundOpening;delete opening.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'shinto':'miyama_town';p.vp=6;p.mana=6;}
 s.players[0]!.servantCardId='servant.shuten';
 s.round.activePhase='action';s.round.prioritySeat=1;
 s.cards=s.cards.filter(c=>!['field','attack_area','hand'].includes(c.zone));
 const add=(instanceId:string,definitionId:string,who:string,zone:'skill'|'hand'|'attack_area')=>s.cards.push({instanceId,definitionId,ownerPlayerId:who,controllerPlayerId:who,zone,visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:who}});
 add('poison',poison.id,'p1','skill');add('pair','basic.strength.3','p1','hand');
 add('other','basic.strength.3','p2','hand');
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}});
 initializeActionTurns(s);
 const send=(p:string,c:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=m.dispatchPlayerAction(p,c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
 const play=(p:string,id:string,faceDown=false)=>{
  s.round.prioritySeat=s.players.find(q=>q.id===p)!.seat;
  send(p,{type:'skip_normal_move'});
  send(p,{type:'stage_attack_card',cardInstanceId:id,faceDown});
  send(p,{type:'confirm_staged_attack'});
 };
 send('p1',{type:'skip_normal_move'});
 expect(m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:'poison'}).rejection?.code).toBe('append_only');
 expect(s.players[0]!.mana).toBe(6);
 send('p1',{type:'stage_attack_card',cardInstanceId:'pair'});
 send('p1',{type:'stage_attack_card',cardInstanceId:'poison'});
 send('p1',{type:'confirm_staged_attack'});
 expect(s.players[0]!.mana).toBe(6-2-Number(pack.cards['basic.strength.3']!.cardFace.cost));
 play('p2','other');
 add('away','basic.strength.3','p3','attack_area');
 s.abilityRuntime!.cardState.away={active:true,faceDown:false,playedRound:s.round.roundNumber};
 add('joined','basic.strength.3','p2','attack_area');
 add('hidden','basic.strength.3','p2','attack_area');
 s.abilityRuntime!.cardState.hidden={active:false,faceDown:true,playedRound:s.round.roundNumber};
 s.abilityRuntime!.cardState.joined={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const t=()=>s.abilityRuntime!.ongoingEffects.filter(o=>o.abilityId==='sc-shuten-2.delirium');
 processAbilityEvent(s,{id:'fake-before-battle',type:'controller_combat_action_window'});
 expect(t()).toEqual([]);
 advanceAbilityPhase(s,'battle');
 expect(t().length).toBe(1);
 expect(t()[0]?.ruleModifiers[0]?.definition).toMatchObject({rule:SHUTEN_DELIRIUM,scope:{cardIds:expect.arrayContaining(['pair','other','joined'])}});
 expect(t()[0]?.ruleModifiers[0]?.definition.scope).toEqual({cardIds:['pair','other','joined']});
 processAbilityEvent(s,{id:'fake-after-battle',type:'controller_combat_action_window'});
 expect(t().length).toBe(1);
 if(closed)s.abilityRuntime!.cardState.poison!.active=false;
 // Isolate the shared battle-phase replay gate: the test fixture gives the
 // returned attack the same combat-play permission used by live terrain.
 const returned=s.cards.find(c=>c.instanceId==='pair')!;
 const oldVisibility=returned.visibility, oldPriority=s.round.prioritySeat;
 returned.zone='hand';returned.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 const pairState=s.abilityRuntime!.cardState.pair!;
 pairState.active=false;s.round.prioritySeat=1;
 s.abilityRuntime!.ongoingEffects.push({id:'fixture-combat-permission',sourceCardId:'poison',abilityId:'fixture.battle-permission',controllerId:'p1',
   sourceMustRemainActive:false,starts:'immediate',duration:'this_round',startRound:s.round.roundNumber,cleanup:'',publicZones:[],
   ruleModifiers:[{sourceCardId:'poison',controllerId:'p1',definition:{rule:'card.playPhase',operation:'add',value:'combat',scope:{subject:'all_players',zone:'hand'}}}]});
 const replay={type:'play_card',cardInstanceId:'pair'} as const;
 expect(m.getPlayerView('p1').legalActions.some(x=>x.type==='play_card' && x.cardInstanceId==='pair')).toBe(closed);
 if(!closed){
   const mana=s.players[0]!.mana;
   expect(m.dispatchPlayerAction('p1',replay).ok).toBe(false);
   expect(s.players[0]!.mana).toBe(mana);
 }
 s.abilityRuntime!.ongoingEffects=s.abilityRuntime!.ongoingEffects.filter(o=>o.id!=='fixture-combat-permission');
 returned.zone='attack_area';returned.visibility=oldVisibility;pairState.active=true;s.round.prioritySeat=oldPriority;
 const persistenceSecret='batch3-shuten-restore-fixture-secret',persistenceScope='batch3-shuten-delirium';
 const recovery=new MatchSession({humanPlayerIds:pids,restorePackKind,persistenceSecret,persistenceScope},false);
 recovery.state=s;
 const resumed=restoreMatchSession(JSON.parse(JSON.stringify(recovery.serializeSession())),{restorePackKind,persistenceSecret,persistenceScope});
 if(mode==='residual'){
  resumed.state.cards.push({instanceId:'closer',definitionId:'fixture.close',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
  resumed.state.abilityRuntime!.cardState.closer={active:true,faceDown:false,playedRound:s.round.roundNumber};
  resumed.state.abilityRuntime!.cardState.pair!.residualUntilBattleLoss=true;
  resumed.state.round.prioritySeat=1;
  const result=resumed.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'closer',abilityId:'fixture.close-basic'});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(resumed.state.cards.find(c=>c.instanceId==='pair')?.zone).toBe('removed_from_game');
 }
 (resumed as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 const zone=(id:string)=>resumed.state.cards.find(c=>c.instanceId===id)?.zone;
 expect(zone('pair')).toBe(closed?'discard':'removed_from_game');expect(zone('other')).toBe(closed?'discard':'removed_from_game');
 expect(zone('joined')).toBe('discard');expect(zone('away')).toBe('discard');
});
