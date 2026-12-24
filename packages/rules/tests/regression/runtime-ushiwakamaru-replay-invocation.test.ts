import { expect,it } from 'vitest';
import { restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/index';
import { active, activate, choose, createPostOpeningSession, dispatch, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const role='servant.ushiwakamaru';
const auth={persistenceSecret:'castle-formal-replay',persistenceScope:'castle-formal-replay'};
const exchange='sc-ushiwakamaru-1.exchange', castle='sc-ushiwakamaru-2.castle', replay='sc-ushiwakamaru-2.replay';
function setup() {
  const m=createPostOpeningSession({seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true,...auth,
    startingServantIds:[role,'servant.mordred','servant.billy',...referenceSevenServants.slice(3)]});
  const s=m.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.round,{activePhase:'action',prioritySeat:1});
  for(const p of s.players){p.locationId=p.id==='p1'?'shinto':p.id==='p2'?'miyama_town':p.id==='p3'?'recon':'magic_workshop';p.mana=12;}
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  const ships=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===role+'.skill.sc-ushiwakamaru-1')!;
  const ice=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===role+'.skill.sc-ushiwakamaru-2')!;
  initializeActionTurns(s); dispatch(m,'p1',{type:'skip_normal_move'});
  // Bounded Gate B checkpoint: ice is already played via an earlier effect. Definitions and entities remain formal.
  active(m,ice.instanceId);
  dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:ships.instanceId,faceDown:false});
  const other=m.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown)!;
  expect(other).toBeDefined();dispatch(m,'p1',other);dispatch(m,'p1',{type:'confirm_staged_attack'});
  return {m,s,ships,ice};
}
function combat(s:ReturnType<typeof setup>['s']){advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;}
const cmd=(cid:string,id:string)=>({type:'activate_ability' as const,cardInstanceId:cid,abilityId:id});
it('real played Eight Ships compares higher and rejects self/duplicate; Castle allows a separate replay',()=>{
  const {m,s,ships,ice}=setup();
  const mana=s.players[0]!.mana;
  activate(m,'p1',ships.instanceId,exchange);
  const d=m.getPlayerView('p1').pendingDecision!;
  expect(d.candidates).not.toContain('p1');
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['p1']}).ok).toBe(false);
  choose(m,'p1',['p2']);
  expect(s.players[0]!.locationId).toBe('miyama_town');
  expect(s.players[1]!.locationId).toBe('shinto');
  expect(s.players[0]!.mana).toBe(mana);
  expect(m.dispatchPlayerAction('p1',cmd(ships.instanceId,exchange)).ok).toBe(false);
  combat(s);
  activate(m,'p1',ice.instanceId,castle);
  expect(m.dispatchPlayerAction('p1',cmd(ships.instanceId,exchange)).ok).toBe(false);
  activate(m,'p1',ice.instanceId,replay);
  const pending=m.getPlayerView('p1').pendingDecision!;
  expect(pending.candidates).toEqual(s.abilityRuntime!.pendingDecision!.candidates);
  expect(pending.candidates).toContain(JSON.stringify([ships.instanceId,exchange]));
  expect(pending.candidates).not.toContain(JSON.stringify([ice.instanceId,replay]));
  expect(m.getPlayerView('p2').pendingDecision?.candidates??[]).toEqual([]);
  choose(m,'p1',[JSON.stringify([ships.instanceId,exchange])]);
  choose(m,'p1',['p3']);
  expect(s.players[0]!.locationId).toBe('recon');
  expect(s.players[0]!.mana).toBe(mana);
  expect(m.dispatchPlayerAction('p1',cmd(ice.instanceId,replay)).ok).toBe(false);
  expect(s.abilityRuntime!.cardState[ice.instanceId]?.active).toBe(true);
});
it('Castle grants unused action only after declaring, and no replay on inactive source',()=>{
  const {m,s,ships,ice}=setup();combat(s);
  expect(m.dispatchPlayerAction('p1',cmd(ships.instanceId,exchange)).ok).toBe(false);
  activate(m,'p1',ice.instanceId,castle);
  activate(m,'p1',ships.instanceId,exchange);choose(m,'p1',['p2']);
  s.abilityRuntime!.cardState[ships.instanceId]!.active=false;
  const replayCmd=cmd(ice.instanceId,replay);
  dispatch(m,'p1',replayCmd);
  expect(m.getPlayerView('p1').pendingDecision!.candidates).toEqual([JSON.stringify([ice.instanceId,castle])]);
});

it('raw legal route repeats an actual committed exchange, rejects recursive/self/player, and hides options from others',()=>{
  const {m,s,ships,ice}=setup();
  const mana=s.players[0]!.mana;
  activate(m,'p1',ships.instanceId,exchange);choose(m,'p1',['p2']);
  combat(s);activate(m,'p1',ice.instanceId,castle);activate(m,'p1',ice.instanceId,replay);
  const raw=s.abilityRuntime!.pendingDecision!, key=JSON.stringify([ships.instanceId,exchange]);
  expect(raw.candidates).toContain(key);
  const legal=m.getPlayerView('p1').legalActions.find(a=>a.type==='choose_target')!;
  expect(legal.candidates).toEqual(raw.candidates);
  expect(m.getPlayerView('p2').pendingDecision?.candidates??[]).toEqual([]);
  expect(m.getPlayerView('spectator:probe').pendingDecision?.candidates??[]).toEqual([]);
  expect(m.dispatchPlayerAction('p2',{type:'choose_target',decisionId:raw.id,selectedIds:[key]}).ok).toBe(false);
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:raw.id,selectedIds:[JSON.stringify([ice.instanceId,replay])]}).ok).toBe(false);
  dispatch(m,'p1',{type:'choose_target',decisionId:raw.id,selectedIds:[key]});
  choose(m,'p1',['p3']);
  expect(s.players[0]!.locationId).toBe('recon');
  expect(s.players[0]!.mana).toBe(mana);
  expect(m.dispatchPlayerAction('p1',cmd(ice.instanceId,replay)).ok).toBe(false);
});
it('raw replay may choose the committed first effect on the same Castle attack',()=>{
  const {m,s,ships,ice}=setup();
  combat(s);activate(m,'p1',ice.instanceId,castle);activate(m,'p1',ships.instanceId,exchange);choose(m,'p1',['p2']);
  s.abilityRuntime!.cardState[ships.instanceId]!.active=false;
  activate(m,'p1',ice.instanceId,replay);
  const raw=s.abilityRuntime!.pendingDecision!, key=JSON.stringify([ice.instanceId,castle]);
  expect(raw.candidates).toEqual([key]);
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:raw.id,selectedIds:[JSON.stringify([ships.instanceId,exchange])]}).ok).toBe(false);
  dispatch(m,'p1',{type:'choose_target',decisionId:raw.id,selectedIds:[key]});
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(s.abilityRuntime!.abilityUsage['castle-combat:p1']).toBe(s.round.roundNumber);
  expect(s.abilityRuntime!.cardState[ice.instanceId]?.active).toBe(true);
  expect(m.dispatchPlayerAction('p1',cmd(ice.instanceId,replay)).ok).toBe(false);
});
function masterAttackSetup() {
  const m=createPostOpeningSession({seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true,...auth,
    startingMasterIds:['master.kayneth','master.maiya','master.kiritsugu','master.shinji','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:[role,'servant.mordred','servant.billy',...referenceSevenServants.slice(3)]});
  const s=m.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];Object.assign(s.round,{activePhase:'advance',prioritySeat:2});
  for(const p of s.players){p.locationId=p.id==='p1'?'miyama_town':p.id==='p2'?'recon':'magic_workshop';p.mana=12;}
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  const ice=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===role+'.skill.sc-ushiwakamaru-2')!;
  const military=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='master.maiya.skill.military')!;
  const shot=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='master.maiya.deck.support-shot')!;
  expect(shot,'formal Maiya support-shot').toBeDefined();
  activate(m,'p2',military.instanceId,'military.attach-support-shot');choose(m,'p2',['p1']);
  expect(shot.instanceId).toBe(m.state.cards.find(c=>c.definitionId===shot.definitionId&&c.controllerPlayerId==='p1')?.instanceId);
  active(m,ice.instanceId); // already played Castle checkpoint
  Object.assign(s.round,{activePhase:'action',prioritySeat:1});
  s.players[0]!.vp=8;
  initializeActionTurns(s);dispatch(m,'p1',{type:'skip_normal_move'});
  return {m,s,ice,shot};
}
it.each([true,false])('Castle includes own formal non-servant Master attack (already used=%s)',used=>{
  const {m,s,ice,shot}=masterAttackSetup();
  if(used)activate(m,'p1',shot.instanceId,'support-shot.suppress');
  combat(s);
  activate(m,'p1',ice.instanceId,castle); // gives a legal existing replay option for baseline
  activate(m,'p1',ice.instanceId,replay);
  const key=JSON.stringify([shot.instanceId,'support-shot.suppress']);

  expect(s.abilityRuntime!.pendingDecision!.candidates).toContain(key);
  expect(m.getPlayerView('p1').pendingDecision!.candidates).toContain(key);
  const before=s.players[0]!.vp, owner=s.players[1]!.vp;
  choose(m,'p1',[key]);
  expect(s.players[0]!.vp).toBe(before-2);expect(s.players[1]!.vp).toBe(owner+2);
});
import { assignDeploymentTerrain } from '../../src/ability/terrain-state';
import { currentDeploymentBonus } from '../../src/core/terrain-advantage';
import { resolveBattlefield } from '../../src/core/combat-resolver';
function remoteSetup(opponent='servant.mordred'){
  const m=createPostOpeningSession({seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true,...auth,
    startingServantIds:[role,opponent,'servant.billy',...referenceSevenServants.slice(3)]});
  const s=m.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];Object.assign(s.round,{activePhase:'action',prioritySeat:1});
  for(const p of s.players){p.locationId=p.id==='p1'?'miyama_town':'magic_workshop';p.mana=12;}
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  const ice=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===role+'.skill.sc-ushiwakamaru-2')!;
  const remote=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='basic.preparation'&&['deck','hand'].includes(c.zone))!;
  expect(remote).toBeDefined();if(remote.zone==='deck')remote.zone='hand';
  active(m,ice.instanceId); // bounded checkpoint, native attack
  initializeActionTurns(s);dispatch(m,'p1',{type:'skip_normal_move'});
  expect(assignDeploymentTerrain(s,'p1','miyama_town',[0])).toBe(0);
  dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:remote.instanceId,faceDown:false});
  const other=m.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&a.cardInstanceId!==remote.instanceId)!;
  expect(other).toBeDefined();dispatch(m,'p1',other);dispatch(m,'p1',{type:'confirm_staged_attack'});
  return {m,s,ice,remote};
}
it.each(['action','combat'])('the same formal Preparation attack genuinely resolves twice via Castle: %s',which=>{
  const {m,s,ice,remote}=remoteSetup();
  const aid=which==='action'?'basic.preparation.ranged-operation':'basic.preparation.win-bonus';
  if(which==='combat')combat(s);
  activate(m,'p1',remote.instanceId,aid);
  if(which==='action')expect(currentDeploymentBonus(s,'p1')).toBe(6);
  const bonus=()=>resolveBattlefield(s,{battlefieldId:'miyama_town'}).nextState.battleResults.at(-1)!.vpAdjustments?.filter(x=>x.label==='basic.preparation.win_bonus').reduce((n,x)=>n+x.delta,0)??0;
  if(which==='combat')expect(bonus()).toBe(2);
  if(which==='action')combat(s);
  activate(m,'p1',ice.instanceId,replay);
  const offer=m.getPlayerView('p1').legalActions.find(a=>a.type==='choose_target')!;
  const key=JSON.stringify([remote.instanceId,aid]);
  expect(offer.candidates).toContain(key);
  dispatch(m,'p1',{type:'choose_target',decisionId:offer.decisionId,selectedIds:[key]});
  if(which==='action')expect(currentDeploymentBonus(s,'p1')).toBe(12);else expect(bonus()).toBe(4);
  expect(s.abilityRuntime!.abilityUsage['phase_action:'+s.round.roundNumber+':'+remote.instanceId+':'+aid]).toBe(1);
  expect(m.dispatchPlayerAction('p1',cmd(remote.instanceId,aid)).ok).toBe(false);
  expect(m.dispatchPlayerAction('p1',cmd(ice.instanceId,replay)).ok).toBe(false);
  // Signed recovery retains both actual installations without replaying either use.
  const restored=restoreMatchSession(m.serializeSession(),auth);
  if(which==='action')expect(currentDeploymentBonus(restored.state,'p1')).toBe(12);
  else expect(resolveBattlefield(restored.state,{battlefieldId:'miyama_town'}).nextState.battleResults.at(-1)!.vpAdjustments?.filter(x=>x.label==='basic.preparation.win_bonus')).toEqual([expect.objectContaining({delta:4})]);
  s.abilityRuntime!.cardState[remote.instanceId]!.active=false;
  if(which==='action')expect(currentDeploymentBonus(s,'p1')).toBe(3);else expect(bonus()).toBe(0);
});

it('Castle repeats the borrowed formal Maiya VP payment as a distinct actual transfer',()=>{
  const {m,s,ice,shot}=masterAttackSetup();
  const ownerBefore=s.players[1]!.vp;
  activate(m,'p1',shot.instanceId,'support-shot.suppress');
  expect(s.players[0]!.vp).toBe(6);expect(s.players[1]!.vp).toBe(ownerBefore+2);
  combat(s);activate(m,'p1',ice.instanceId,replay);
  const offer=m.getPlayerView('p1').legalActions.find(a=>a.type==='choose_target')!;
  const key=JSON.stringify([shot.instanceId,'support-shot.suppress']);
  expect(offer.candidates).toContain(key);
  dispatch(m,'p1',{type:'choose_target',decisionId:offer.decisionId,selectedIds:[key]});
  expect(s.players[0]!.vp).toBe(4);expect(s.players[1]!.vp).toBe(ownerBefore+4);
  const receipts=s.abilityRuntime!.events.filter(e=>e.sourceCardId===shot.instanceId&&e.abilityId==='support-shot.suppress'&&e.resource==='victory_points');
  expect(receipts.filter(e=>e.details?.vpSemantic==='cost').map(e=>[e.before,e.after,e.delta])).toEqual([[8,6,-2],[6,4,-2]]);
  expect(receipts.filter(e=>e.details?.vpSemantic==='transfer').map(e=>e.delta)).toEqual([2,2]);
  const restored=restoreMatchSession(m.serializeSession(),auth);
  expect(restored.state.players[0]!.vp).toBe(4);expect(restored.state.players[1]!.vp).toBe(ownerBefore+4);
  expect(restored.dispatchPlayerAction('p1',cmd(ice.instanceId,replay)).ok).toBe(false);
});

it('Castle preserves an unused ordinary ability count when the independent repeat is selected first',()=>{
  const {m,s,ice,remote}=remoteSetup();combat(s);
  const aid='basic.preparation.win-bonus',key=JSON.stringify([remote.instanceId,aid]);
  activate(m,'p1',ice.instanceId,replay);
  expect(m.getPlayerView('p1').pendingDecision!.candidates).toContain(key);
  choose(m,'p1',[key]);
  expect(s.abilityRuntime!.abilityUsage['phase_action:'+s.round.roundNumber+':'+remote.instanceId+':'+aid]).toBeUndefined();
  activate(m,'p1',remote.instanceId,aid);
  expect(s.abilityRuntime!.abilityUsage['phase_action:'+s.round.roundNumber+':'+remote.instanceId+':'+aid]).toBe(1);
  expect(resolveBattlefield(s,{battlefieldId:'miyama_town'}).nextState.battleResults.at(-1)!.vpAdjustments?.filter(x=>x.label==='basic.preparation.win_bonus')).toEqual([expect.objectContaining({delta:4})]);
  expect(m.dispatchPlayerAction('p1',cmd(remote.instanceId,aid)).ok).toBe(false);
});
it('Castle pending candidate projection has Chinese labels and rechecks closed targets across a signed restore',()=>{
  const {m,s,ships,ice}=setup();
  activate(m,'p1',ships.instanceId,exchange);choose(m,'p1',['p2']);
  combat(s);activate(m,'p1',ice.instanceId,castle);activate(m,'p1',ice.instanceId,replay);
  const d=m.getPlayerView('p1').pendingDecision!, ship=JSON.stringify([ships.instanceId,exchange]), own=JSON.stringify([ice.instanceId,castle]);
  const ui=m.projectToClientState('p1').interactionWindows.find(w=>w.id===d.id)!;
  const label=ui.candidates!.find(c=>c.id===ship)!.label;
  expect(label).toContain('坛之浦');expect(label).toContain('行动阶段');expect(label).not.toContain('sc-ushiwakamaru');
  for(const viewer of ['p2','spectator:probe']){
    const view=m.projectToClientState(viewer);
    expect(view.interactionWindows.find(w=>w.id===d.id)).toBeUndefined();
  }
  s.abilityRuntime!.cardState[ships.instanceId]!.active=false;
  const snap=m.serializeSession();
  const forged=structuredClone(snap);forged.state.abilityRuntime!.pendingDecision!.candidates.pop();
  expect(()=>restoreMatchSession(forged,auth)).toThrow();
  const unsigned=structuredClone(snap);delete unsigned.deferredRuntimeStateSeal;
  expect(()=>restoreMatchSession(unsigned,auth)).toThrow();
  let restored=restoreMatchSession(snap,auth);
  expect(restored.getPlayerView('p1').pendingDecision!.candidates).toEqual([own]);
  const illegal=restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[ship]});
  expect(illegal.ok).toBe(false);
  expect(restored.getPlayerView('p1').legalActions.find(a=>a.type==='choose_target')!.candidates).toEqual([own]);
  choose(restored,'p1',[own]);expect(restored.getPlayerView('p1').pendingDecision).toBeUndefined();
  restored=restoreMatchSession(restored.serializeSession(),auth);
  expect(restored.dispatchPlayerAction('p1',cmd(ice.instanceId,replay)).ok).toBe(false);
});

function playOpponentSkill(m:ReturnType<typeof setup>['m'],defId:string){
  const s=m.state;
  s.players[1]!.locationId=s.players[0]!.locationId;s.round.prioritySeat=2;
  dispatch(m,'p2',{type:'skip_normal_move'});
  const skill=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId===defId)!;
  dispatch(m,'p2',{type:'stage_attack_card',cardInstanceId:skill.instanceId,faceDown:false});
  const other=m.getPlayerView('p2').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown)!;
  expect(other).toBeDefined();dispatch(m,'p2',other);dispatch(m,'p2',{type:'confirm_staged_attack'});
  return skill.instanceId;
}
it('before Castle is declared, real Sasaki phase silence denies both abilities and forced commands',()=>{
  const {m,s,ice}=remoteSetup('servant.sasaki');
  const bladeId=playOpponentSkill(m,'servant.sasaki.skill.sc-sasaki-2');
  activate(m,'p2',bladeId,'sc-sasaki-2.same-battlefield-silence');
  combat(s);
  for(const aid of [castle,replay]){
    const command=cmd(ice.instanceId,aid);
    expect(m.getPlayerView('p1').legalActions).not.toContainEqual(command);
    expect(m.dispatchPlayerAction('p1',command).ok).toBe(false);
  }
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(s.abilityRuntime!.abilityUsage['castle-group:p1']).toBeUndefined();
});
it('Castle does not grant authority over another player’s physically played active attack',()=>{
  const {m,s,ice,remote}=remoteSetup();
  const opponentId=playOpponentSkill(m,'servant.mordred.skill.sc-mordred-1');
  combat(s);activate(m,'p1',ice.instanceId,replay);
  const offer=m.getPlayerView('p1').pendingDecision!;
  const other=JSON.stringify([opponentId,'servant.mordred.skill.sc-mordred-1.hide-name']);
  expect(offer.candidates).not.toContain(other);
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:offer.id,selectedIds:[other]}).ok).toBe(false);
  const own=JSON.stringify([remote.instanceId,'basic.preparation.win-bonus']);
  expect(offer.candidates).toContain(own);choose(m,'p1',[own]);
});

it('Castle opens only on an actual declaration; a live offer cannot be cancelled, all expired offers can end once',()=>{
  const {m,s,ice,remote}=remoteSetup();combat(s);
  expect(m.getPlayerView('p1').pendingDecision).toBeUndefined();
  expect(s.abilityRuntime!.abilityUsage['castle-group:p1']).toBeUndefined();
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:'castle-repeat-1',selectedIds:[]}).ok).toBe(false);
  activate(m,'p1',ice.instanceId,replay);
  const d=m.getPlayerView('p1').pendingDecision!,key=JSON.stringify([remote.instanceId,'basic.preparation.win-bonus']);
  expect(d.candidates).toContain(key);
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[]}).ok).toBe(false);
  // All source attacks have been closed since the authenticated offer.
  s.abilityRuntime!.cardState[remote.instanceId]!.active=false;
  s.abilityRuntime!.cardState[ice.instanceId]!.active=false;
  const restored=restoreMatchSession(m.serializeSession(),auth);
  expect(restored.getPlayerView('p1').pendingDecision).toMatchObject({id:d.id,candidates:[],min:0,max:0});
  expect(restored.getPlayerView('p1').legalActions).toContainEqual({type:'choose_target',decisionId:d.id,candidates:[],min:0,max:0});
  expect(restored.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:[]}).ok).toBe(false);
  expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[key]}).ok).toBe(false);
  const before=restored.state.players[0]!.mana;
  dispatch(restored,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[]});
  expect(restored.getPlayerView('p1').pendingDecision).toBeUndefined();
  expect(restored.state.players[0]!.mana).toBe(before);
  expect(restored.state.abilityRuntime!.abilityUsage['castle-group:p1']).toBe(s.round.roundNumber);
  expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[]}).ok).toBe(false);
  // A later reactivation of the source cannot refund the already consumed unique use.
  restored.state.abilityRuntime!.cardState[ice.instanceId]!.active=true;
  restored.state.abilityRuntime!.cardState[remote.instanceId]!.active=true;
  expect(restored.dispatchPlayerAction('p1',cmd(ice.instanceId,replay)).ok).toBe(false);
});

it('the win reward reader does not count a duplicate ordinary or repeat installation twice',()=>{
  const {m,s,ice,remote}=remoteSetup();combat(s);
  const aid='basic.preparation.win-bonus',key=JSON.stringify([remote.instanceId,aid]);
  const bonus=()=>resolveBattlefield(s,{battlefieldId:'miyama_town'}).nextState.battleResults.at(-1)!.vpAdjustments?.filter(x=>x.label==='basic.preparation.win_bonus').reduce((sum,row)=>sum+row.delta,0)??0;
  activate(m,'p1',remote.instanceId,aid);
  const ordinary=s.abilityRuntime!.ongoingEffects.find(o=>o.sourceCardId===remote.instanceId&&o.abilityId===aid)!;
  s.abilityRuntime!.ongoingEffects.push(structuredClone(ordinary)); // corrupt duplicate legacy installation, same authoritative use
  expect(bonus()).toBe(2);
  activate(m,'p1',ice.instanceId,replay);choose(m,'p1',[key]);
  const repeat=s.abilityRuntime!.ongoingEffects.find(o=>o.sourceCardId===remote.instanceId&&o.abilityId===aid&&o.id!==ordinary.id)!;
  expect(repeat).toBeDefined();expect(bonus()).toBe(4);
  s.abilityRuntime!.ongoingEffects.push(structuredClone(repeat));
  expect(bonus()).toBe(4);
});
it('a replay selected into a real nested Eight Ships target resumes after signed restore without using the ordinary count again',()=>{
  const {m,s,ships,ice}=setup();
  activate(m,'p1',ships.instanceId,exchange);choose(m,'p1',['p2']);
  combat(s);activate(m,'p1',ice.instanceId,replay);
  choose(m,'p1',[JSON.stringify([ships.instanceId,exchange])]);
  const saved=restoreMatchSession(m.serializeSession(),auth);
  expect(saved.getPlayerView('p1').pendingDecision!.candidates).toContain('p3');
  choose(saved,'p1',['p3']);
  expect(saved.state.players[0]!.locationId).toBe('recon');
  expect(saved.state.abilityRuntime!.abilityUsage['phase_action:'+s.round.roundNumber+':'+ships.instanceId+':'+exchange]).toBe(1);
  expect(saved.dispatchPlayerAction('p1',cmd(ice.instanceId,replay)).ok).toBe(false);
});

it.each([true,false])('Castle never charges a newly unaffordable or originally unoffered borrowed attack after balance changes: %s',hadBalance=>{
  const {m,s,ice,shot}=masterAttackSetup();
  s.players[0]!.vp=hadBalance?2:1;
  combat(s);activate(m,'p1',ice.instanceId,replay);
  const offer=m.getPlayerView('p1').pendingDecision!,key=JSON.stringify([shot.instanceId,'support-shot.suppress']);
  expect(offer.candidates.includes(key)).toBe(hadBalance);
  s.players[0]!.vp=hadBalance?1:2;
  const saved=restoreMatchSession(m.serializeSession(),auth);
  expect(saved.getPlayerView('p1').pendingDecision!.candidates).not.toContain(key);
  expect(saved.getPlayerView('p1').legalActions.find(a=>a.type==='choose_target')!.candidates).not.toContain(key);
  const before=saved.state.players.map(p=>p.vp);
  expect(saved.dispatchPlayerAction('p1',{type:'choose_target',decisionId:offer.id,selectedIds:[key]}).ok).toBe(false);
  expect(saved.state.players.map(p=>p.vp)).toEqual(before);
  choose(saved,'p1',[JSON.stringify([ice.instanceId,castle])]);
  expect(saved.state.players.map(p=>p.vp)).toEqual(before);
});
it.each([false,true])('extra Action only: terrain 12, Battle winner reward exactly 0 or 2 (normal Battle declared=%s)',declareBattle=>{
  const {m,s,ice,remote}=remoteSetup(), actionId='basic.preparation.ranged-operation', battleId='basic.preparation.win-bonus';
  expect(currentDeploymentBonus(s,'p1')).toBe(3);
  activate(m,'p1',remote.instanceId,actionId);
  expect(currentDeploymentBonus(s,'p1')).toBe(6);
  combat(s);activate(m,'p1',ice.instanceId,replay);
  choose(m,'p1',[JSON.stringify([remote.instanceId,actionId])]);
  expect(currentDeploymentBonus(s,'p1')).toBe(12);
  expect(s.abilityRuntime!.usedAbilities[remote.instanceId+':'+battleId]).toBeUndefined();
  if(declareBattle)activate(m,'p1',remote.instanceId,battleId);
  expect(currentDeploymentBonus(s,'p1')).toBe(12);
  (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  const result=m.battleHistory.find(row=>row.battlefieldId==='miyama_town')!;
  expect(result.winnerPlayerIds).toEqual(['p1']);
  expect(result.vpAdjustments?.filter(row=>row.label==='basic.preparation.win_bonus').map(row=>row.delta)??[]).toEqual(declareBattle?[2]:[]);
});
it.each([false,true])('extra Battle only: winner reward 4, terrain stays 3 or 6 (normal Action declared=%s)',declareAction=>{
  const {m,s,ice,remote}=remoteSetup(), actionId='basic.preparation.ranged-operation', battleId='basic.preparation.win-bonus';
  if(declareAction)activate(m,'p1',remote.instanceId,actionId);
  expect(currentDeploymentBonus(s,'p1')).toBe(declareAction?6:3);
  combat(s);activate(m,'p1',remote.instanceId,battleId);
  activate(m,'p1',ice.instanceId,replay);
  choose(m,'p1',[JSON.stringify([remote.instanceId,battleId])]);
  expect(currentDeploymentBonus(s,'p1')).toBe(declareAction?6:3);
  (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  const result=m.battleHistory.find(row=>row.battlefieldId==='miyama_town')!;
  expect(result.winnerPlayerIds).toEqual(['p1']);
  expect(result.vpAdjustments?.filter(row=>row.label==='basic.preparation.win_bonus').map(row=>row.delta)).toEqual([4]);
});
