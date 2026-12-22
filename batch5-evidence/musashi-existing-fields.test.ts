import {installStatus} from '../packages/rules/src/ability/status';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {getEffectiveCardAttributes} from '../packages/rules/src/ability/card-instance-state';
import {getLegalActions,calculateCardPower,dispatchAbilityCommand,initializeAbilityRuntime,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {getTotalPowerBreakdowns,resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
import type {CardInstance} from '../packages/rules/src/schema/card';

const raw=JSON.parse(readFileSync(new URL('./servant.musashi.candidate.json',import.meta.url),'utf8'));
const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
const make=(instanceId:string,definitionId:string,zone:CardInstance['zone']):CardInstance=>({
 instanceId,definitionId,zone,ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}
});
function setup(mana:number){
 const pack=loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 for(const id of ['card.cardb3','card.cardb4']) pack.cards[id]=library.rules.cards[id];
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.cards=[make('np',raw.cards[0].id,'skill'),make('other','card.cardb3','hand'),make('other-2','card.cardb4','hand'),make('other-3','card.cardb3','hand')];
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players.slice(0,3)){p.locationId='shinto';p.mana=10;}
 s.players[0]!.servantCardId='servant.musashi';s.players[0]!.mana=mana;
 initializeAbilityRuntime(s,pack);initializeActionTurns(s);
 return s;
}
const bonus=(s:ReturnType<typeof setup>,playerId='p1')=>getTotalPowerBreakdowns(s,{playerId,totalPower:0}).reduce((sum,line)=>sum+line.value,0);
const send=(s:ReturnType<typeof setup>,a:Parameters<typeof dispatchAbilityCommand>[2])=>{
 const rs=dispatchAbilityCommand(s,'p1',a);expect(rs.rejection,JSON.stringify(rs.rejection)).toBeUndefined();
};

it('a normal 4-mana Noble Phantasm play reveals Musashi and gives +5 total, not +5 attack power',()=>{
 const s=setup(12);
 send(s,{type:'skip_normal_move'});
 send(s,{type:'stage_attack_card',cardInstanceId:'np'});
 send(s,{type:'stage_attack_card',cardInstanceId:'other'});
 expect(bonus(s)).toBe(0);
 send(s,{type:'confirm_staged_attack'});
 expect(s.players[0]!.mana).toBe(8-(library.rules.cards['card.cardb3'].printedCost??0));
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(calculateCardPower(s,'np').value).toBe(3);
 expect(bonus(s)).toBe(5);
 expect(bonus(s,'p2')).toBe(0);
});
it('playing two other attacks does not trigger the Noble Phantasm effect',()=>{
 const s=setup(12);
 send(s,{type:'skip_normal_move'});
 send(s,{type:'stage_attack_card',cardInstanceId:'other'});
 send(s,{type:'stage_attack_card',cardInstanceId:'other-2'});
 send(s,{type:'confirm_staged_attack'});
 expect(bonus(s)).toBe(0);
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
});

it.each([
 ['a true winner', ['p1'], ['p2'], true],
 ['a non-winning participant spared defeat', ['p2'], [], false],
 ['a defeated participant', ['p2'], ['p1'], false],
] as const)('%s closes only on an actual win',(_name,winners,loserIds,closed)=>{
 const s=setup(12);
 send(s,{type:'skip_normal_move'});
 send(s,{type:'stage_attack_card',cardInstanceId:'np'});
 send(s,{type:'stage_attack_card',cardInstanceId:'other'});
 send(s,{type:'confirm_staged_attack'});
 s.round.activePhase='battle';
 const battlePhaseResolutionId='battle-phase:'+s.round.roundNumber;
 const battleId=battlePhaseResolutionId+':battle:shinto:1';
 const resultId=battleId+':result';
 processAbilityEvent(s,{id:resultId,type:'after_battle_result_determined',resultId,battleId,battlePhaseResolutionId,battlefieldId:'shinto',locationId:'shinto',
  battleParticipantIds:['p1','p2'],battleResult:{winners:[...winners],loserIds:[...loserIds]}});
 expect(s.cards.find(c=>c.instanceId==='np')?.zone).toBe(closed?'skill':'attack_area');
 expect(s.abilityRuntime!.cardState.np!.active).toBe(!closed);
});

const acceptChoice=(windowId:string)=>({type:'resolve_response' as const,windowId,cardInstanceId:'np',abilityId:'sc-musashi-original-noble-phantasm.vajra'});
const battle=(s:ReturnType<typeof setup>,v=20,field:'shinto'|'miyama_town'='shinto')=>resolveBattlefield(s,{
 battlefieldId:field,participants:[{playerId:'p1',totalPower:v},{playerId:'p2',totalPower:10}]
}).nextState;
function ready({blocked=true,faceDown=false,remote=false}={}){
 const s=setup(12);
 s.players[2]!.locationId='miyama_town';
 s.players[0]!.locationId=remote?'miyama_town':'shinto';
 s.round.activePhase='battle';
 s.cards.find(c=>c.instanceId==='np')!.zone='attack_area';
 s.cards.find(c=>c.instanceId==='np')!.visibility={scope:'public'};
 s.abilityRuntime!.cardState.np={active:true,faceDown,playedRound:s.round.roundNumber};
 if(blocked) installStatus(s,{id:'maiya_cannot_win_battle_this_round',controllerId:'p1',duration:'this_round'});
 return s;
}

it('offers the highest non-winner a private choice before publishing the result and supports signed restore',()=>{
 const config={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'musashi-batch5-vajra',humanPlayerIds:['p1','p2','p3']} as const;
 const m=new MatchSession({...config,humanPlayerIds:[...config.humanPlayerIds]},false);
 m.state=battle(ready());
 expect(m.state.battleResults).toHaveLength(0);
 const window=m.state.abilityRuntime!.responseWindows[0]!;
 expect(window.controllerId).toBe('p1');
 const restored=restoreMatchSession(m.serializeSession(),config);
 const cmd=acceptChoice(window.id);
 expect(dispatchAbilityCommand(restored.state,'p2',cmd).ok).toBe(false);
 expect(dispatchAbilityCommand(restored.state,'p1',cmd).rejection).toBeUndefined();
 expect(dispatchAbilityCommand(restored.state,'p1',cmd).ok).toBe(false);
 const resumed=restoreMatchSession(restored.serializeSession(),config);
 const s=battle(resumed.state);
 expect(s.battleResults).toHaveLength(1);
 expect(s.battleResults[0]!.winnerPlayerIds).toEqual(['p2']);
 expect(s.battleResults[0]!.lossEffectSuppressedPlayerIds).toEqual(['p1']);
 expect(s.battleResults[0]!.competitionVpPool).toBeGreaterThan(0);
 expect(s.cards.find(c=>c.instanceId==='np')?.zone).toBe('attack_area');
 expect(battle(s).battleResults).toHaveLength(1);
});

it('passing does not suppress defeat and earns no repeat choice for that battle',()=>{
 const s=battle(ready());
 const window=s.abilityRuntime!.responseWindows[0]!;
 expect(dispatchAbilityCommand(s,'p1',{type:'pass',windowId:window.id}).rejection).toBeUndefined();
 const final=battle(s);
 expect(final.abilityRuntime!.responseWindows).toHaveLength(0);
 expect(final.battleResults[0]?.winnerPlayerIds).toEqual(['p2']);
 expect(final.battleResults[0]?.lossEffectSuppressedPlayerIds).toBeUndefined();
});
it.each([
 ['not highest',{},1],
 ['actual winner',{blocked:false},20],
 ['face down',{faceDown:true},20],
 ['not at battle',{remote:true},20],
] as const)('does not offer a waiver when %s',(_label,options,power)=>{
 const s=battle(ready(options),power);
 expect(s.abilityRuntime!.responseWindows).toHaveLength(0);
 expect(s.battleResults).toHaveLength(1);
});

it.each([true,false])('MatchSession preserves original scoring and dispatches only actual outcomes (waive=%s)', use=>{
 const s=ready();
 const np=s.cards.find(c=>c.instanceId==='np')!;
 const def=s.abilityRuntime!.pack.cards[np.definitionId]!;
 const makeProbe=(id:string, trigger:string, amount:number)=>({
  ...def.abilities[0]!,id,kind:'forced_trigger',printedClause:'test probe',
  activation:{trigger,requiresSourceState:'active'},effects:[{type:'adjust_mana',amount}],
 });
 def.abilities.push(makeProbe('fixture.actual-win','after_controller_wins_battle',2),
  makeProbe('fixture.actual-loss','after_controller_loses_battle',1));
 const cfg={humanPlayerIds:['p1','p2','p3'],restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'musashi-live'};
 const m=new MatchSession(cfg,false);
 m.state=s;
 for(let i=0;i<9&&!m.state.abilityRuntime!.responseWindows.length;i++)m.advanceToNextDecision();
 const window=m.state.abilityRuntime!.responseWindows[0]!;
 expect(window.controllerId).toBe('p1');
 expect(m.getPlayerView('p1').legalActions).toContainEqual(acceptChoice(window.id));
 expect(m.getPlayerView('p2').legalActions).not.toContainEqual(acceptChoice(window.id));
 const ownVp=m.state.players[0]!.vp;
 const resolved=m.dispatchPlayerAction('p1',use?acceptChoice(window.id):{type:'pass',windowId:window.id});
 expect(resolved.rejection).toBeUndefined();
 for(let i=0;i<9&&m.state.round.activePhase==='battle';i++)m.advanceToNextDecision();
 const result=m.battleHistory.find(x=>x.battlefieldId==='shinto')!;
 expect(result.winnerPlayerIds).toEqual(['p2']);
 expect(result.lossEffectSuppressedPlayerIds).toEqual(use?['p1']:undefined);
 expect(m.state.players[0]!.vp).toBe(ownVp);
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='effect_resolved'&&e.abilityId==='fixture.actual-win')).toHaveLength(0);
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='effect_resolved'&&e.abilityId==='fixture.actual-loss')).toHaveLength(use?0:1);
 expect(m.state.cards.find(c=>c.instanceId==='np')?.zone).toBe(use?'skill':'attack_area');
});

it.each([['yin',1],['yang',2]] as const)('first explicit True Name release selects %s once, including after prior public reveal and restore',(face,n)=>{
 const s=setup(20);
 s.cards.push(make('tengen',raw.cards[1].id,'skill'));
 const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'musashi-tengen',humanPlayerIds:['p1','p2','p3']};
 // A generic reveal transition is not the printed True Name release.
 s.abilityRuntime!.revealedServants.push('p1');
 processAbilityEvent(s,{id:'voluntary-public-name',type:'on_true_name_revealed',playerId:'p1'});
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 send(s,{type:'skip_normal_move'});
 send(s,{type:'stage_attack_card',cardInstanceId:'np'});
 send(s,{type:'stage_attack_card',cardInstanceId:'other'});
 send(s,{type:'confirm_staged_attack'});
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d?.candidates).toEqual(['yin','yang']);
 expect(s.players[0]!.mana).toBe(20-4-(library.rules.cards['card.cardb3'].printedCost??0));
 const m=new MatchSession(cfg,false);m.state=s;
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 const restored=restoreMatchSession(m.serializeSession(),cfg), cmd={type:'choose_target' as const,decisionId:d.id,selectedIds:[face]};
 expect(dispatchAbilityCommand(restored.state,'p2',cmd).ok).toBe(false);
 expect(dispatchAbilityCommand(restored.state,'p1',{...cmd,selectedIds:['invalid']}).ok).toBe(false);
 expect(dispatchAbilityCommand(restored.state,'p1',cmd).rejection).toBeUndefined();
 const after=restoreMatchSession(restored.serializeSession(),cfg).state;
 expect(after.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.tengenFace).toBe(n);
 processAbilityEvent(after,{id:'another-liberation',type:'on_use_declared',sourceCardId:'np',playerId:'p1'});
 expect(after.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(dispatchAbilityCommand(after,'p1',cmd).ok).toBe(false);
});

it('ordinary printed reveal using the same event and reveal effect cannot initialize Tengen',()=>{
 const s=setup(20);
 s.cards.push(make('tengen',raw.cards[1].id,'skill'));
 const def=s.abilityRuntime!.pack.cards[raw.cards[0].id]!;
 def.abilities.find(a=>a.kind==='declaration_reveal')!.printedClause='公开你的真名。';
 send(s,{type:'skip_normal_move'});
 send(s,{type:'stage_attack_card',cardInstanceId:'np'});
 send(s,{type:'stage_attack_card',cardInstanceId:'other'});
 send(s,{type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(s.abilityRuntime!.processedEvents).not.toContain('first-true-name-release:p1');
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
});

it.each([[1,['remote'],['特殊']],[2,['dash'],['力量','迅捷','魔术','特殊']],[0,[],['特殊']],[3,['remote','dash'],['力量','迅捷','魔术','特殊']]] as const)('both printed starter cards capture Tengen at play (mode=%s)',(face,keywords,expected)=>{
 const s=setup(20),r=s.abilityRuntime!;
 r.structuredPlayerFlagsByPlayer={p1:{tengenFace:face===3?0:face,musashiWheelMask:face===3?31:0}};
 s.cards.push(make('twin','card.x-musashi-twin-flowers','hand'),make('sun','card.x-musashi-black-sun','hand'));
 send(s,{type:'skip_normal_move'});
 send(s,{type:'stage_attack_card',cardInstanceId:'twin'});
 send(s,{type:'stage_attack_card',cardInstanceId:'sun'});
 send(s,{type:'confirm_staged_attack'});
 expect(s.players[0]!.mana).toBe(18);
 expect(calculateCardPower(s,'twin').value).toBe(2);
 expect(calculateCardPower(s,'sun').value).toBe(5);
 expect(new Set(getEffectiveCardAttributes(s,'sun'))).toEqual(new Set(expected));
 const abilities=()=>getLegalActions(s,'p1').flatMap(a=>a.type==='activate_ability'&&a.cardInstanceId==='twin'?[a.abilityId.replace('musashi.twin.','')]:[]);
 expect(new Set(abilities())).toEqual(new Set(keywords));
 // A later flip cannot change text acquired when the card was played.
 s.abilityRuntime!.structuredPlayerFlagsByPlayer={p1:{tengenFace:face===1?2:1}};
 expect(new Set(abilities())).toEqual(new Set(keywords));
 expect(new Set(getEffectiveCardAttributes(s,'sun'))).toEqual(new Set(expected));
 expect(s.abilityRuntime!.cardState.sun?.values?.tengen_yin).toBe(face===1||face===3?1:0);
});

it('water awards X after the first actual normal movement, not after a generic entry or a skipped move',()=>{
 const s=setup(5),r=s.abilityRuntime!;
 s.players[1]!.locationId='miyama_town';s.players[2]!.locationId='miyama_town';
 s.cards.push(make('w','servant.musashi.skill.sc-musashi-six-wheels','skill'));
 r.structuredPlayerFlagsByPlayer={p1:{musashiWheelMask:5}};
 processAbilityEvent(s,{id:'other-effect-move',type:'after_controller_enters_location',playerId:'p1',locationId:'shinto',locationChanged:true});
 expect(s.players[0]!.mana).toBe(5);
 const skips=structuredClone(s);
 send(skips,{type:'skip_normal_move'});expect(skips.players[0]!.mana).toBe(5);
 const move=getLegalActions(s,'p1').find(a=>a.type==='normal_move');
 expect(move?.type).toBe('normal_move');
 if(move?.type!=='normal_move')throw Error('Expected reachable normal movement');
 const noWater=structuredClone(s);
 noWater.abilityRuntime!.structuredPlayerFlagsByPlayer={p1:{musashiWheelMask:1}};
 send(noWater,move);send(s,move);
 expect(s.players[0]!.mana).toBe(noWater.players[0]!.mana+2);
 const id='first-normal-move:'+s.round.roundNumber+':p1';
 expect(s.abilityRuntime!.processedEvents).toContain(id);
 const post=s.players[0]!.mana;
 processAbilityEvent(s,{id,type:'after_controller_first_normal_move',playerId:'p1'});
 expect(s.players[0]!.mana).toBe(post);
});

it('a different seat starting its action turn draws X for Musashi, not the moving seat, with no replay',()=>{
 const s=setup(5),r=s.abilityRuntime!;
 s.cards.push(make('wheel','servant.musashi.skill.sc-musashi-six-wheels','skill'));
 for(let i=0;i<4;i++)s.cards.push(make('top-'+i,'card.cardb3','deck'));
 r.structuredPlayerFlagsByPlayer={p1:{musashiWheelMask:17}}; // earth + void
 s.round.prioritySeat=s.players[1]!.seat;
 const event={id:'action-turn-start:'+s.round.roundNumber+':p2',type:'on_controller_action_turn_start',playerId:'p2'};
 const hand=(who:string)=>s.cards.filter(c=>c.zone==='hand'&&c.controllerPlayerId===who).length;
 const [ours,theirs]=[hand('p1'),hand('p2')];
 processAbilityEvent(s,event);
 expect(hand('p1')).toBe(ours+2);expect(hand('p2')).toBe(theirs);
 processAbilityEvent(s,event);expect(hand('p1')).toBe(ours+2);
});

it('signed MatchSession seat advancement draws on Musashi’s own turn and the next opponent’s turn, once each',()=>{
 const s=setup(5),r=s.abilityRuntime!;
 s.players[0]!.servantCardId='servant.saber';s.players[1]!.servantCardId='servant.musashi';
 const own2=(id:string,def:string,zone:CardInstance['zone']):CardInstance=>({...make(id,def,zone),ownerPlayerId:'p2',controllerPlayerId:'p2'});
 s.cards.push(own2('wheel2','servant.musashi.skill.sc-musashi-six-wheels','skill'));
 for(let i=0;i<6;i++)s.cards.push(own2('deck2-'+i,'card.cardb3','deck'));
 r.structuredPlayerFlagsByPlayer={p2:{musashiWheelMask:17}};
 const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'musashi-void-seats',humanPlayerIds:['p1','p2','p3']};
 let m=new MatchSession(cfg,false);m.state=s;
 for(const [pid,a,b,next] of [['p1','other','other-2','p2'],['p2','deck2-0','deck2-1','p3']] as const){
  const cmd=(q:Parameters<typeof dispatchAbilityCommand>[2])=>expect(m.dispatchPlayerAction(pid,q).rejection).toBeUndefined();
  cmd({type:'skip_normal_move'});
  const pair=pid==='p1'?[a,b]:m.state.cards.filter(c=>c.zone==='hand'&&c.ownerPlayerId===pid).map(c=>c.instanceId);
  expect(pair.length).toBeGreaterThanOrEqual(2);
  for(const id of pair.slice(0,2))cmd({type:'stage_attack_card',cardInstanceId:id});
  cmd({type:'confirm_staged_attack'});
  const before=m.state.cards.filter(c=>c.zone==='hand'&&c.ownerPlayerId==='p2').length;
  m=restoreMatchSession(m.serializeSession(),cfg);m.advanceToNextDecision();
  expect(m.state.round.prioritySeat).toBe(m.state.players.find(p=>p.id===next)!.seat);
  const hand=()=>m.state.cards.filter(c=>c.zone==='hand'&&c.ownerPlayerId==='p2').length;
  expect(hand()).toBe(before+2);
  m=restoreMatchSession(m.serializeSession(),cfg);
  processAbilityEvent(m.state,{id:'action-turn-start:'+m.state.round.roundNumber+':'+next,type:'on_controller_action_turn_start',playerId:next});
  expect(hand()).toBe(before+2);
 }
});
