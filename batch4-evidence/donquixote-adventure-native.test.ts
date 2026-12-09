import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import type {GameState} from '../packages/rules/src/schema/game';

const compiled=JSON.parse(readFileSync('batch4-evidence/out-donquixote/fd-playtest-v1.content-library.json','utf8'));
const draft=JSON.parse(readFileSync(new URL('./servant.donquixote.pilot.json',import.meta.url),'utf8'));
const skill=draft.cards[1].id;
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-don-adventure',persistenceScope:'batch4:adventure-native'};
const prefix='event.waxing_moon_ritual.';
type Row=GameState['eventPlacements'][number];
const placement=(id:string,vp:number,locationId:Row['locationId']='shinto'):Row=>({
  eventCardId:prefix+id, locationId, victoryPoints:vp, visibility:{scope:'public'},
});
const low=placement('keian_ceremony',1), low2=placement('akasaka',2), low3=placement('beautiful_thing',2),
  neutral=placement('banquet',3), high=placement('resistance',4), high2=placement('ritual',4);

function play(rows:Row[], opts:{zone?:'skill'|'hand'|'discard'; outcome?:'win'|'lose'|'tie'|'solo'; other?:boolean}={}) {
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack, loaded=loadAuthoringJson(draft);
 expect(loaded.report).toEqual([]);
 s.round={roundNumber:1,activePhase:'battle',prioritySeat:1,startingSeat:1};
 s.modeState={};s.eventPlacements=structuredClone(rows);s.currentSituationModifiers=[];
 s.players.forEach((p,i)=>{p.vp=0;p.locationId=i===0||(i===1&&opts.outcome!=='solo')?'shinto':'magic_workshop';});
 s.players[0]!.servantCardId=draft.id;
 const zone=opts.zone??'skill';
 s.cards=[
  {instanceId:'adventure',definitionId:skill,ownerPlayerId:opts.other?'p2':'p1',controllerPlayerId:'p1',zone,
    visibility:{scope:'owner_only',ownerPlayerId:opts.other?'p2':'p1'}},
  ...['p1','p2'].slice(0,opts.outcome==='solo'?1:2).map(p=>({instanceId:'attack-'+p,definitionId:'card.carda1',
    ownerPlayerId:p,controllerPlayerId:p,zone:'attack_area' as const,visibility:{scope:'public' as const}})),
 ];
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,eventCatalog:compiled.rules.eventCatalog,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 expect(s.abilityRuntime!.pack.eventCatalog?.[low.eventCardId]?.printedReward).toBe(1);
 for(const p of s.cards.slice(1)) s.abilityRuntime!.cardState[p.instanceId]={active:true,faceDown:false,playedRound:1,
   permanentPowerBonus:opts.outcome==='tie'?20:opts.outcome==='lose'?(p.ownerPlayerId==='p1'?0:30):(p.ownerPlayerId==='p1'?30:0)};
 processAbilityEvent(s,{id:'fake:win:p1',type:'after_controller_wins_battle',playerId:'p1',resultId:'fake',battlefieldId:'shinto',
    battleResult:{winners:['p1'],loserIds:['p2']},battleEventPrintedVp:[1,1,1]});
 expect(s.players[0]!.vp).toBe(0);
 for(let steps=0;steps<19&&s.round.activePhase==='battle';steps++){
  const move=m.passPriority(m.projectToClientState().priorityPlayerId!);
  expect(move.ok,JSON.stringify(move.rejection)).toBe(true);
 }
 expect(m.state.round.activePhase).toBe('round_end');
 return m;
}
const vp=(m:ReturnType<typeof play>)=>m.state.players[0]!.vp;
const revealed=(m:ReturnType<typeof play>)=>m.state.abilityRuntime!.cardExposureLedger?.some(row=>row.instanceId==='adventure'&&row.scope==='public');
const result=(m:ReturnType<typeof play>)=>Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(b=>b.battlefieldId==='shinto')!;

it.each([
 [[low,low2,high],2],[[low2,low3,neutral],4],[[high,high2],-4],[[neutral],0],[[],0],
] as const)('gives only the personal net delta for the actual printed awards (%j)',(rows,delta)=>{
 const m=play([...rows]), control=play([...rows],{zone:'discard'});
 expect(vp(m)-vp(control)).toBe(delta);
 expect(revealed(m)??false).toBe(delta!==0);
 expect(m.state.players[1]!.vp).toBe(control.state.players[1]!.vp);
});

it('uses printed values, not the current scoring value or other locations, and works from hand',()=>{
 const m=play([{...low,victoryPoints:9},placement('resistance',4,'miyama_town')],{zone:'hand'});
 expect(result(m).battleEventPrintedVp).toEqual([1]);
 expect(revealed(m)).toBe(true);
 expect(JSON.stringify(m.projectToClientState())).not.toContain('battleEventPrintedVp');
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 expect(vp(restored)).toBe(vp(m));
 const b=result(restored);
 processAbilityEvent(restored.state,{...b,id:b.resultId+':win:p1',type:'after_controller_wins_battle',playerId:'p1'});
 expect(vp(restored)).toBe(vp(m));
 expect(vp(m)-vp(play([{...low,victoryPoints:9}],{zone:'discard'}))).toBe(2);
});
it.each(['win','tie','solo','lose'] as const)('applies to the official winner, including solo and tie (%s)',outcome=>{
 const m=play([low],{outcome}), control=play([low],{outcome,zone:'discard'});
 expect(result(m).winners.includes('p1')).toBe(outcome!=='lose');
 if(outcome==='lose')expect(revealed(m)??false).toBe(false);
 if(outcome==='tie')expect(result(m).winners).toHaveLength(2);
 if(outcome==='solo')expect(result(m).battleParticipantIds).toEqual(['p1']);
 expect(vp(m)-vp(control)).toBe(outcome==='lose'?0:2);
 expect(m.state.players[1]!.vp).toBe(control.state.players[1]!.vp);
});
it('does not activate from a different player’s copy',()=>{
 expect(vp(play([low],{other:true}))).toBe(vp(play([low],{zone:'discard'})));
});
it('restore rejects impossible negative printed values in a battle result',()=>{
 const m=play([low]);
 expect(()=>restoreMatchSession(m.serializeSession(),cfg)).not.toThrow();
 m.battleHistory.find(b=>b.battlefieldId==='shinto')!.battleEventPrintedVp=[-1];
 expect(()=>restoreMatchSession(m.serializeSession(),cfg)).toThrow();
});
it('rejects player-zone mixing or non-winner formulas at authoring',()=>{
 for(const mixed of [true,false]){
  const bad=structuredClone(draft);
  const a=bad.cards[1].abilities[0];
  if(mixed)a.effects[0].amount.args[0].args[1].zone='discard';
  else a.activation.trigger='after_controller_loses_battle';
  expect(loadAuthoringJson(bad).report).toEqual(expect.arrayContaining([
    expect.objectContaining({reason:expect.stringContaining('Scored event count requires')}),
  ]));
 }
});
