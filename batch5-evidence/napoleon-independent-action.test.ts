import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createMatchSession} from '../packages/rules/src/match-session';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,initializeActionTurns,advanceAbilityPhase,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
const archive=JSON.parse(readFileSync('batch5-evidence/servant.napoleon.partial.json','utf8'));
const id='servant.napoleon.skill.sc-napoleon-3';
const source=archive.cards.find((c:{id:string})=>c.id===id);
function setup(startingSeat=1,mana=8){
 const loaded=loadAuthoringJson({...archive,cards:[source]});
 expect(loaded.report).toEqual([]);
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,pack=s.abilityRuntime!.pack;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.startingSeat=startingSeat;s.round.prioritySeat=1;
 for(const p of s.players){p.mana=p.id==='p1'?mana:8;p.locationId='shinto';p.vp=7;}
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['field','attack_area','hand','skill'].includes(c.zone));
 for(const [instanceId,definitionId,zone] of [['napoleon-s3',id,'skill'],['paired','basic.strength.3','hand']] as const)
   s.cards.push({instanceId,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone,visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...pack,cards:{...pack.cards,...loaded.cards}}); initializeActionTurns(s);
 return m;
}
type Match = ReturnType<typeof setup>;
type Action = Parameters<Match['dispatchPlayerAction']>[1];
function send(m:Match,action:Action){
 const result=m.dispatchPlayerAction('p1',action);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
}
const stage={type:'stage_attack_card',cardInstanceId:'napoleon-s3'} as const;
function play(m:Match){
 send(m,{type:'skip_normal_move'});send(m,stage);
 send(m,{type:'stage_attack_card',cardInstanceId:'paired'});send(m,{type:'confirm_staged_attack'});
}
function result(m:Match,loser:string){
 const battlePhaseResolutionId='battle-phase:'+m.state.round.roundNumber;
 const battlefieldId='shinto',battleId=battlePhaseResolutionId+':battle:'+battlefieldId+':1';
 const resultId=battleId+':result';
 processAbilityEvent(m.state,{type:'after_battle_result_determined',id:resultId,resultId,battleId,
   battlePhaseResolutionId,battlefieldId,locationId:battlefieldId,
   battleParticipantIds:['p1','p2'],battleResult:{winners:[loser==='p1'?'p2':'p1'],loserIds:[loser]}});
}
it('activates the actual card in the first half, granting three VP only once when used',()=>{
 const m=setup(6);
 play(m);
 expect(m.state.abilityRuntime!.cardState['napoleon-s3']).toMatchObject({active:true,faceDown:false});
 const before=m.state.players[0]!.vp;
 const key=id+'.gain-vp';
 const a=m.getPlayerView('p1').legalActions.find(action=>'abilityId' in action&&action.abilityId===key);
 expect(a).toBeDefined();
 send(m,a!);
 expect(m.state.players[0]!.vp).toBe(before+3);
 expect(m.dispatchPlayerAction('p1',a!).ok).toBe(false);
 expect(m.state.players[0]!.vp).toBe(before+3);
});
it.each([[5,8],[1,7]])('rejects a card outside the first half or under the normal skill-zone mana floor (%s, %s)',(startingSeat,mana)=>{
 const m=setup(startingSeat,mana);
 send(m,{type:'skip_normal_move'});
 expect(m.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining(stage));
 expect(m.dispatchPlayerAction('p1',stage).ok).toBe(false);
});
it.each(['loss','closed','removed','won','unplayed','floor'] as const)('applies exactly the printed battle loss (%s)',mode=>{
 const m=setup();
 if(mode!=='unplayed')play(m);
 advanceAbilityPhase(m.state,'battle');
 const s=m.state;
 if(mode==='closed')s.abilityRuntime!.cardState['napoleon-s3']!.active=false;
 if(mode==='removed'){
   s.abilityRuntime!.cardState['napoleon-s3']!.active=false;
   s.cards.find(c=>c.instanceId==='napoleon-s3')!.zone='removed_from_game';
 }
 if(mode==='floor')s.players[0]!.vp=2;
 s.abilityRuntime!.preventEffects=true;
 const before=s.players[0]!.vp;
 result(m,mode==='won'?'p2':'p1');
 const expected=mode==='won'||mode==='unplayed'?before:Math.max(0,before-5);
 expect(s.players[0]!.vp).toBe(expected);
 result(m,mode==='won'?'p2':'p1');
 expect(s.players[0]!.vp).toBe(expected);
});

it('deducts five through native Session battle resolution, not a hand-delivered result',()=>{
 const m=setup();
 play(m);
 const state=m.state;
 for(const p of state.players) if(!['p1','p2'].includes(p.id))p.locationId='magic_workshop';
 state.cards=state.cards.filter(c=>c.controllerPlayerId==='p1'||!['field','attack_area','skill'].includes(c.zone));
 state.cards.push({instanceId:'stronger',definitionId:'basic.strength.3',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'attack_area',visibility:{scope:'public'}});
 state.abilityRuntime!.cardState.stronger={active:true,faceDown:false,playedRound:state.round.roundNumber};
 const original=state.abilityRuntime!.pack.cards['basic.strength.3']!;
 state.abilityRuntime!.pack.cards['fixture.stronger']={...original,id:'fixture.stronger',cardFace:{...original.cardFace,basePower:30}};
 state.cards.find(c=>c.instanceId==='stronger')!.definitionId='fixture.stronger';
 advanceAbilityPhase(state,'battle');
 const before=m.state.players[0]!.vp;
 m.state.abilityRuntime!.preventEffects=true;
 for(let i=0;i<9&&m.state.round.activePhase==='battle';i++)m.advanceToNextDecision();
 expect(m.battleHistory.some(x=>x.battlefieldId==='shinto'&&x.winnerPlayerIds.includes('p2'))).toBe(true);
 expect(m.state.players[0]!.vp).toBe(before-5);
 expect(m.state.abilityRuntime!.events.filter(x=>x.type==='effect_resolved'&&x.abilityId===id+'.loss-penalty')).toHaveLength(1);
});
