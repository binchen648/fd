import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson,isAcceptedSourceCardModifier} from '../packages/rules/src/ability/loader';
import {terminalBattleOpponentCount,isCrowdedTerminalCloseAbility} from '../packages/rules/src/ability/play-alone-defeat-residual';
import {initializeAbilityRuntime,initializeActionTurns,selectorPlayerIds,isAnyLocationExceptWorkshopMovementSemantic} from '../packages/rules/src/ability/interpreter';
import {preEntryEngagedPlayerIds} from '../packages/rules/src/ability/event-location-equals-controller';
import {createMatchSession} from '../packages/rules/src/match-session';

const read=(u:string)=>JSON.parse(readFileSync(new URL(u,import.meta.url),'utf8'));
const hero='servant.jaguarman', cardId=hero+'.skill.sc-jaguarman-3';
const reveal={id:'sc-jaguarman-3.reveal',kind:'declaration_reveal',printedClause:'【真名解放】',
 activation:{trigger:'on_use_declared',requiresSourceState:'active'},
 effects:[{type:'reveal_information',subject:'controller.servant',scope:'servant_package'}],execution:{mode:'automatic'}};
const archive={schemaVersion:'fd-card-authoring-v1',archiveType:'servant_skill_card_archive',id:hero,name:'豹人',class:'Lancer',
 cards:[{id:cardId,name:'无可逃脱死亡钩爪',owner:{type:'servant',id:hero},cardType:'servant_skill',
 cardFace:{cost:5,basePower:9,typeLabel:'迅捷/宝具',attributes:['迅捷','宝具']},
 playTiming:{phase:'action',window:'controller_play_card_window'},
 playRequirements:[{type:'skill_zone_mana_at_least',value:8}],abilities:[reveal]}]};

it('the old battle fact already counts one opposing participant; the existing close template only accepts two',()=>{
 const raw=read('../packages/rules/tests/fixtures/b14-gorgon-s2.json');
 const a=raw.cards[0].abilities.find((v:{id:string})=>v.id==='chrysaor-close-after-crowded-combat');
 expect(isCrowdedTerminalCloseAbility(a)).toBe(true);
 const proposed=structuredClone(a);proposed.conditions[2].count=1;
 expect(isCrowdedTerminalCloseAbility(proposed)).toBe(false);
 a.conditions[2].count=1;
 expect(loadAuthoringJson(raw).report).not.toEqual([]);
 const s=createMatchSession({seed:20261206}).state;
 s.players[0]!.locationId='shinto';
 const terminal={id:'battle-phase:1:after_battle_ended',type:'after_battle_ended',
  battlePhaseResolutionId:'battle-phase:1',battleOutcomes:[{battlefieldId:'shinto',participantPlayerIds:[s.players[0]!.id,s.players[1]!.id]}]} as const;
 s.abilityRuntime!.pendingBattleTerminalEvent=structuredClone(terminal) as unknown as NonNullable<typeof s.abilityRuntime>['pendingBattleTerminalEvent'];
 const confirmed=s.abilityRuntime!.pendingBattleTerminalEvent!;
 expect(terminalBattleOpponentCount(s,s.players[0]!.id,confirmed)).toBe(1);
 expect(terminalBattleOpponentCount(s,s.players[0]!.id,{...confirmed,id:'unrelated'})).toBeUndefined();
});
it('the current-power factor is reusable, but its existing scope cannot embed a movement check',()=>{
 const modifier={type:'power_bonus',operation:'multiply',rule:'attack.currentPower',amount:2,
  scope:{subject:'source_card'},duration:'this_round',sourceMustRemainActive:true};
 expect(isAcceptedSourceCardModifier(modifier)).toBe(true);
 expect(isAcceptedSourceCardModifier({...modifier,scope:{...modifier.scope,constraints:[{type:'gt',
  left:{var:'controller.movement_distance_this_round'},right:0}]}})).toBe(false);
});
it('Death Claw reveals its owner only on actual face-up play and spends its printed 5 mana',()=>{
 const m=createMatchSession({seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack,loaded=loadAuthoringJson(archive);expect(loaded.report).toEqual([]);
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.players[0]!.servantCardId=hero;s.players[0]!.mana=10;s.players[0]!.locationId='shinto';
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['hand','skill','attack_area','field'].includes(c.zone));
 s.cards.push(...[['claw',cardId,'skill'],['pair','basic.luck','hand']].map(([instanceId,definitionId,zone])=>
  ({instanceId:instanceId!,definitionId:definitionId!,zone:zone!,ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only' as const,ownerPlayerId:'p1'}})));
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 initializeActionTurns(s);
 const act=(a:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=m.dispatchPlayerAction('p1',a);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
 act({type:'skip_normal_move'});act({type:'stage_attack_card',cardInstanceId:'claw'});act({type:'stage_attack_card',cardInstanceId:'pair'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 act({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(s.abilityRuntime!.cardState.claw?.paidManaOnPlay).toBe(5);
});


it('caster-local opponents are not the complement of target-local engagement',()=>{
 const s=createMatchSession({seed:20261206}).state;
 const field=s.map.locations.find(l=>l.id==='shinto')!;
 const neighbor=s.map.locations.find(l=>l.tags.includes('battlefield')&&l.movementLinks.includes(field.id))!;
 expect(neighbor).toBeDefined();
 for(const p of s.players) delete p.locationId;
 s.players[0]!.locationId=field.id;
 s.players[1]!.locationId=neighbor.id;
 s.players[2]!.locationId=neighbor.id;
 const ctx={controllerId:s.players[0]!.id,sourceCardId:'claw',abilityId:'probe',variables:{},selections:{}};
 expect(selectorPlayerIds(s,ctx,'engaged_opponents')).toEqual([]);
 expect(preEntryEngagedPlayerIds(s,neighbor.id,field.id)).toEqual([s.players[1]!.id,s.players[2]!.id]);
 delete s.players[2]!.locationId;
 expect(preEntryEngagedPlayerIds(s,neighbor.id,field.id)).not.toContain(s.players[1]!.id);
});

it('old weaker-battle-loser selection is not an absolute power threshold on all opponents',()=>{
 const s=createMatchSession({seed:20261206}).state;
 const [own,lowWinner,middleLoser,lowLoser]=s.players.map(p=>p.id);
 const battlePhaseResolutionId='battle-phase:'+s.round.roundNumber;
 const battleId=battlePhaseResolutionId+':battle:shinto:1',resultId=battleId+':result';
 s.abilityRuntime!.trustedBattleResultSnapshots={[resultId]:{
  battlePhaseResolutionId,battleId,resultId,battlefieldId:'shinto',
  battleParticipantIds:[own!,lowWinner!,middleLoser!,lowLoser!],
  battleParticipantPowers:{[own!]:15,[lowWinner!]:11,[middleLoser!]:12,[lowLoser!]:10},
  battleComparedPowers:{[own!]:9,[lowWinner!]:11,[middleLoser!]:8,[lowLoser!]:10},
  winners:[lowWinner!],loserIds:[own!,middleLoser!,lowLoser!],
 }};
 const ctx={controllerId:own!,sourceCardId:'claw',abilityId:'probe',variables:{},selections:{}};
 expect(selectorPlayerIds(s,ctx,'weaker_battle_losers')).toEqual([middleLoser!,lowLoser!]);
});

it('a compiled two-target move is not the existing native controller-only movement route',()=>{
 const candidate=structuredClone(archive);
 const claw=candidate.cards[0]!;
 const pull={
  id:'sc-jaguarman-3.pull-probe',kind:'phase_action',printedClause:'行动阶段：你可将一名相邻地点未处于交战状态的对手移动至你的战场。',
  activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},
  targets:[{id:'mover',type:'player',selector:'all_opponents',count:{min:0,max:1},
    constraints:[{type:'controller_alone_at_battlefield'}]},
   {id:'destination',type:'location',count:{min:1,max:1},
    constraints:[{type:'any_enabled_location'},{type:'location_kind',locationKind:'battlefield'}]}],
  effects:[{type:'move_player',targetRef:'mover',to:'destination'}],execution:{mode:'automatic'},
 };
 const loaded=loadAuthoringJson({...candidate,cards:[{...claw,abilities:[...claw.abilities,pull]}]});
 expect(loaded.report).toEqual([]);
 const compiled=loaded.cards[cardId]!.abilities.find(a=>a.id===pull.id)!;
 expect(compiled).toBeDefined();
 expect(isAnyLocationExceptWorkshopMovementSemantic(compiled)).toBe(false);
});
