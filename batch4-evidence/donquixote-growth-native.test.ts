import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {advanceAbilityPhase,calculateCardPower,cardManaCost,initializeAbilityRuntime,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';

const draft=JSON.parse(readFileSync(new URL('./donquixote-lance.candidate.json',import.meta.url),'utf8'));
const lance=draft.cards[0].id;
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-don-growth',persistenceScope:'batch4:don-growth-native'};
function board(bonus:number, opponentBonus=30, sourceState:'active'|'inactive'|'face_down'='active'){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack,compiled=loadAuthoringJson(draft);
 expect(compiled.report).toEqual([]);
 s.round={roundNumber:1,activePhase:'battle',prioritySeat:1,startingSeat:1};
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.players.forEach((p,i)=>{p.locationId=i<=1?'shinto':'magic_workshop'; p.mana=20;});
 s.players[0]!.servantCardId=draft.id;
 s.cards=[
   {instanceId:'lance',definitionId:lance,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:sourceState==='inactive'?'skill':'attack_area',visibility:{scope:'public'}},
   {instanceId:'rival',definitionId:'card.carda1',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'attack_area',visibility:{scope:'public'}},
 ];
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...compiled.cards},characters:{...base.characters,...compiled.characters}});
 s.abilityRuntime!.cardState.lance={active:sourceState==='active',faceDown:sourceState==='face_down',playedRound:sourceState==='inactive'?0:1,permanentPowerBonus:bonus};
 s.abilityRuntime!.cardState.rival={active:true,faceDown:false,playedRound:1,permanentPowerBonus:opponentBonus};
 // A plausible-looking incomplete outcome is not a current Session battle result.
 processAbilityEvent(s,{id:'probe-unsigned-loss',type:'after_controller_loses_battle',playerId:'p1',resultId:'untrusted',
   battleResult:{winners:['p2'],loserIds:['p1']}});
 expect(s.abilityRuntime!.cardState.lance!.permanentPowerBonus).toBe(bonus);
 for(let steps=0;steps<19&&s.round.activePhase==='battle';steps++){
   const priority=m.projectToClientState().priorityPlayerId!;
   const pass=m.passPriority(priority);
   expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
 }
 expect(s.round.activePhase).toBe('round_end');
 return m;
}
const loss=(m:ReturnType<typeof board>)=>Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(r=>r.battlefieldId==='shinto')?.loserIds;
const powerBonus=(m:ReturnType<typeof board>)=>m.state.abilityRuntime!.cardState.lance?.permanentPowerBonus;

it.each([[0,3],[9,12],[12,12]])('one physical growth value raises both cost and power with a +12 cap (%s → %s)',(before,after)=>{
 const m=board(before);
 expect(loss(m)).toContain('p1');
 expect(powerBonus(m)).toBe(after);
 expect(cardManaCost(m.state,'lance')).toBe(after);
 expect(powerBonus(restoreMatchSession(m.serializeSession(),cfg))).toBe(after);
});

it('other player losing does not grow this source',()=>{
 const m=board(0,0);
 expect(loss(m)).not.toContain('p1');
 expect(powerBonus(m)).toBe(0);
});

it('native replay after close and reload pays grown cost, and retains grown power',()=>{
 let m=board(0);
 m=restoreMatchSession(m.serializeSession(),cfg);
 expect(powerBonus(m)).toBe(3);
 const s=m.state;
 expect(s.cards.find(c=>c.instanceId==='lance')?.zone).toBe('skill');
 s.cards.push({instanceId:'pair',definitionId:'basic.luck',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',
   visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 advanceAbilityPhase(s,'action',2);s.round.prioritySeat=1;initializeActionTurns(s);
 for(const c of [{type:'skip_normal_move'},{type:'stage_attack_card',cardInstanceId:'lance'},{type:'stage_attack_card',cardInstanceId:'pair'},{type:'confirm_staged_attack'}] as const){
  const r=m.dispatchPlayerAction('p1',c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 }
 expect(calculateCardPower(s,'lance').value).toBe(9);
 expect(powerBonus(m)).toBe(3);
 expect(m.state.abilityRuntime!.cardState.lance!.paidManaOnPlay).toBe(3);
 expect(cardManaCost(m.state,'lance')).toBe(3);
});


it.each(['inactive','face_down'] as const)('an actual loss does not grow an %s lance',status=>{
 const m=board(0,30,status);
 expect(loss(m)).toContain('p1');
 expect(powerBonus(m)).toBe(0);
});
it('restore rejects signed but structurally impossible bonus amounts on the actual lance',()=>{
 const m=board(0);
 m.state.abilityRuntime!.cardState.lance!.permanentPowerBonus=15;
 expect(()=>restoreMatchSession(m.serializeSession(),cfg)).toThrow();
});
it('loader rejects changing the declared active-only scope',()=>{
 const bad=structuredClone(draft);
 delete bad.cards[0].abilities.at(-1).activation.requiresSourceState;
 expect(loadAuthoringJson(bad).report).toEqual(expect.arrayContaining([
   expect.objectContaining({reason:'Unsupported exact active-lance growth contract'}),
 ]));
});
