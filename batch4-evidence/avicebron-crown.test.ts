import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,initializeActionTurns,advanceAbilityPhase,calculateCardPower,getLegalActions,projectAbilityState} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
const raw=JSON.parse(readFileSync(new URL('./avicebron-crown.partial.json',import.meta.url),'utf8'));
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-crown',persistenceScope:'batch4:crown'};
const stage={type:'stage_attack_card',cardInstanceId:'crown'} as const;
function start(mana:number){
 const session=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=session.state,base=s.abilityRuntime!.pack;
 const draft=structuredClone(raw);
 draft.cards.push({...raw.cards[0],id:'fixture.crown.manual-close',name:'Closure test harness',cardType:'servant_deck_card',
  playRequirements:[],cardFace:{cost:0,basePower:1,attributes:['力量']},abilities:[{
   id:'fixture.close',kind:'phase_action',activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},
   effects:[{type:'close_cards',selection:'all',cardIds:[raw.cards[0].id]}],execution:{mode:'automatic',allowedOperations:[]},
  }]});
 const loaded=loadAuthoringJson(draft);
 expect(loaded.report).toEqual([]);
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1,startingSeat:1};
 s.players[0]!.mana=mana;s.players[0]!.servantCardId=raw.id;s.players[0]!.locationId='shinto';s.players[1]!.locationId='shinto';
 const add=(instanceId:string,definitionId:string,zone:string)=>({instanceId,definitionId,zone,
  ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only' as const,ownerPlayerId:'p1'}});
 s.cards=[add('crown',raw.cards[0].id,'skill'),add('pair','basic.luck','hand'),add('closer','fixture.crown.manual-close','deck')];
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 initializeActionTurns(s);
 return session;
}
function act(m:ReturnType<typeof start>,c:Parameters<typeof m.dispatchPlayerAction>[1],expected=true){
 const result=m.dispatchPlayerAction('p1',c);expect(result.ok,JSON.stringify({c,rejection:result.rejection,diagnostics:projectAbilityState(m.state,'p1').playDiagnostics,phase:m.state.round.activePhase})).toBe(expected);
 return result;
}
it('Crown cannot stage with 9 mana, and neither reveals nor spends any use',()=>{
 const m=start(9);
 act(m,{type:'skip_normal_move'});
 act(m,stage,false);
 expect(m.state.players[0]!.mana).toBe(9);
 expect(m.state.abilityRuntime!.revealedServants).not.toContain('p1');
 expect(m.state.abilityRuntime!.abilityUsage['play:crown:sc-avicebron-2.reveal']).toBeUndefined();
});
it('actual 10-mana play reveals, leaves 9-power residual across cleanup, and a true close removes it',()=>{
 const m=start(10);
 act(m,{type:'skip_normal_move'});act(m,stage);act(m,{type:'stage_attack_card',cardInstanceId:'pair'});
 expect(m.state.abilityRuntime!.revealedServants).not.toContain('p1');
 act(m,{type:'confirm_staged_attack'});
 expect(m.state.players[0]!.mana).toBe(0);
 expect(m.state.abilityRuntime!.revealedServants).toContain('p1');
 expect(m.state.abilityRuntime!.abilityUsage['play:crown:sc-avicebron-2.reveal']).toBe(1);
 expect(calculateCardPower(m.state,'crown').value).toBe(9);
 advanceAbilityPhase(m.state,'round_end');
 advanceAbilityPhase(m.state,'action',2);m.state.round.prioritySeat=1;initializeActionTurns(m.state);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 const s=restored.state;
 expect(s.cards.find(c=>c.instanceId==='crown')?.zone).toBe('attack_area');
 expect(calculateCardPower(s,'crown').value).toBe(9);
 expect(s.abilityRuntime!.abilityUsage['play:crown:sc-avicebron-2.reveal']).toBe(1);
 // Deliberate fixture relocation tests the persisted use limiter independently of the removal zone.
 const limitProbe=restoreMatchSession(m.serializeSession(),cfg);
 limitProbe.state.cards.find(c=>c.instanceId==='crown')!.zone='skill';
 limitProbe.state.abilityRuntime!.cardState.crown!.active=false;
 limitProbe.state.players[0]!.mana=20;
 act(limitProbe,{type:'skip_normal_move'});
 expect(projectAbilityState(limitProbe.state,'p1').playDiagnostics).toEqual(expect.arrayContaining([expect.objectContaining({cardInstanceId:'crown',faceDown:false,reasonCode:'card_limit_reached'})]));
 act(limitProbe,stage,false);
 expect(limitProbe.state.players[0]!.mana).toBe(20);
 // The test-only support asks generic close_cards to close the legally active original.
 const closer=s.cards.find(c=>c.instanceId==='closer')!;
 closer.zone='attack_area';closer.visibility={scope:'public'};
 s.abilityRuntime!.cardState.closer={active:true,faceDown:false,playedRound:2};
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 act(restored,{type:'activate_ability',cardInstanceId:'closer',abilityId:'fixture.close'});
 expect(s.cards.find(c=>c.instanceId==='crown')?.zone).toBe('removed_from_game');
 expect(restoreMatchSession(restored.serializeSession(),cfg).state.cards.find(c=>c.instanceId==='crown')?.zone).toBe('removed_from_game');
 expect(getLegalActions(s,'p1')).not.toContainEqual(stage);
});
