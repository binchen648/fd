import { expect, it } from 'vitest';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { createPostOpeningSession, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const commanders = ['ortlinde','hildr','thrud'].map(name => 'card.x-commander'+name);
function start() {
  const m = createPostOpeningSession({seed:3, preserveRosterOrder:true, humanPlayerIds:humans,
    startingMasterIds:['master.waver','master.kayneth','master.shinji','master.maiya','master.irisviel','master.olga-marie','master.gatou'],
    startingServantIds:['servant.valkyrie','servant.sasaki',...referenceSevenServants.slice(2)]});
  const own=(def:string)=>m.state.cards.find(c=>c.ownerPlayerId==='p1' && c.definitionId===def)!;
  advanceAbilityPhase(m.state,'advance',1);
  m.state.round.prioritySeat=1;
  m.state.players[0]!.mana=7;
  m.state.players[0]!.locationId='miyama_town';
  m.state.currentSituationModifiers=[];m.state.eventPlacements=[];
  expect(m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:own('servant.valkyrie.skill.sc-valkyrie-1').instanceId,
    abilityId:'sc-valkyrie-1.maiden-descent'}).ok).toBe(true);
  const d=m.getPlayerView('p1').pendingDecision!;
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:commanders.map(id=>id+'::attack_area')}).ok).toBe(true);
  advanceAbilityPhase(m.state,'battle',1);
  m.state.round.prioritySeat=1;
  const activate=(id:string)=>m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:own(id).instanceId,abilityId:id+'.temporary-combat-residual'});
  return {m,own,activate};
}
function settle(m:ReturnType<typeof start>['m']) {
  m.state.players.forEach((p,i)=>p.locationId=i<2?'miyama_town':'magic_workshop');
  for(let n=0;n<40 && m.state.round.activePhase==='battle';n++){
    const r=m.state.abilityRuntime!, w=r.responseWindows[0],d=r.pendingDecision;
    if(w)expect(m.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
    else if(d){const a=m.getPlayerView(d.controllerId).legalActions.find(a=>a.type==='choose_target')!;
      expect(a.type==='choose_target' && m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:a.decisionId,selectedIds:a.candidates.slice(0,a.min)}).ok).toBe(true);}
    else m['resolveBattlePhase']();
  }
  expect(m.state.round.activePhase).toBe('round_end');
}
it.each(commanders)('retains the winning %s physical card for one cleanup only',id=>{
  const {m,own,activate}=start();
  expect(activate(id).ok).toBe(true);
  expect(activate(commanders.find(other=>other!==id)!).ok).toBe(false);
  settle(m);
  expect(m.battleHistory[0]?.winnerPlayerIds).toEqual(['p1']);
  for(const other of commanders){
    expect(own(other).zone).toBe(other===id?'attack_area':'discard');
    expect(m.state.abilityRuntime!.cardState[own(other).instanceId]!.active).toBe(other===id);
  }
  expect(m['startNextRound']()).toBe(true);
  expect(own(id).zone).toBe('attack_area');
  expect(m.getPlayerView('p2').cards.find(c=>c.instanceId===own(id).instanceId)?.residual).toBeUndefined();
  for (let n = 0; n < 20; n++) {
    const r = m.state.abilityRuntime!;
    if (r.responseWindows[0]) {
      expect(m.dispatchPlayerAction(r.responseWindows[0].controllerId, { type: 'decline_this_window', windowId: r.responseWindows[0].id }).ok).toBe(true);
    } else if (r.pendingDecision) {
      const a = m.getPlayerView(r.pendingDecision.controllerId).legalActions.find(x => x.type === 'choose_target')!;
      expect(a?.type === 'choose_target' && m.dispatchPlayerAction(r.pendingDecision.controllerId, { type: 'choose_target', decisionId: a.decisionId, selectedIds: a.candidates.slice(0, a.min) }).ok).toBe(true);
    } else break;
  }
  advanceAbilityPhase(m.state,'battle',2);m.state.round.prioritySeat=1;
  expect(m.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability' && a.abilityId===id+'.temporary-combat-residual')).toBe(true);
  settle(m); // No renewal.
  expect(own(id).zone).toBe('discard');
});
it('never retains an undeclared or closed source',()=>{
  const {m,own,activate}=start(),id=commanders[0]!;
  expect(activate(id).ok).toBe(true);
  const state=m.state.abilityRuntime!.cardState[own(id).instanceId]!;
  state.active=false;state.faceDown=true;
  settle(m);
  expect(commanders.map(c=>own(c).zone)).toEqual(['discard','discard','discard']);
});
it('removes even the declared commander on real battle loss',()=>{
  const {m,own,activate}=start();
  expect(activate(commanders[0]!).ok).toBe(true);
  // Seed the opposing attack area with its actual starting basic attacks.
  for(const c of m.state.cards.filter(c=>c.ownerPlayerId==='p2' && c.definitionId.startsWith('card.card') && ['deck','hand'].includes(c.zone))){
    c.zone='attack_area';c.visibility={scope:'public'};m.state.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:1};
  }
  settle(m);
  expect(m.battleHistory[0]?.winnerPlayerIds).toEqual(['p2']);
  expect(commanders.map(id=>own(id).zone)).toEqual(['removed_from_game','removed_from_game','removed_from_game']);
});
