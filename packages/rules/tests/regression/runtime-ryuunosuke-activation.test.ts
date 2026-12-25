import { describe, expect, it } from 'vitest';

import { createMatchRoomHub } from '../../src/match-room-hub';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { initializeActionTurns, processAbilityEvent } from '../../src/ability/interpreter';
import { grantMana, previewDeploymentMana } from '../../src/core/rule-overrides';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { loadAuthoringJson } from '../../src/ability/loader';
import sourceArchive from '../../../../data/authoring/masters/master.ryuunosuke.json';
import { finishOpening, referenceSevenMasters, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';

const RYUUNOSUKE='master.ryuunosuke', RYUUNOSUKE_ART=RYUUNOSUKE+'.skill.s2', RYUUNOSUKE_SERIAL=RYUUNOSUKE+'.skill.s1';
const auth={ persistenceSecret:'ryuunosuke-candidate-test',persistenceScope:'ryuunosuke-test' };
const owner='p1';
const pool='event-set.midsummer';
const art=(s:Session)=>s.state.cards.filter(c=>c.definitionId===RYUUNOSUKE_ART && c.ownerPlayerId===owner);
const serial=(s:Session)=>s.state.cards.find(c=>c.definitionId===RYUUNOSUKE_SERIAL&&c.ownerPlayerId===owner)!;
const runtime=(s:Session)=>s.state.abilityRuntime!;
const active=(s:Session)=>runtime(s).cardState[art(s)[0]!.instanceId]?.active;
const mana=(s:Session,id=owner)=>s.state.players.find(p=>p.id===id)!.mana;

function setup(shakespeare = false) {
  const session=createMatchSession({ ...auth, seed:73, eventPoolId:pool, humanPlayerId:'p7', humanPlayerIds:['p7'], maxActionsPerPlayer:1,
    aiSeatConfigs:{},manualAiSteps:true,autoSkipAiHostDirectives:true, preserveRosterOrder:true,
    startingMasterIds:[RYUUNOSUKE,...referenceSevenMasters.slice(1)], startingServantIds:shakespeare ? ['servant.shakespeare',...referenceSevenServants.filter(id=>id!=='servant.shakespeare').slice(1,7)] : referenceSevenServants });
  expect(session.pairings).toHaveLength(7);
  expect(session.pairings[0]?.master.id).toBe(RYUUNOSUKE);
  expect(art(session)).toHaveLength(1);
  return session;
}

function step(s:Session) {
  const result=s.stepAiOnce();
  if(result.acted) return;
  expect(result).toMatchObject({pauseReason:'human_input',playerId:'p7'});
  const view=s.getPlayerView('p7');
  const action=view.legalActions.find(a=>a.type==='decline_this_window');
  const target=view.legalActions.find(a=>a.type==='choose_target');
  const emitted= target ? s.dispatchPlayerAction('p7',{type:'choose_target',decisionId:target.decisionId,selectedIds:target.candidates.slice(0,target.min)})
    : action ? s.dispatchPlayerAction('p7',action) : s.passPriority('p7');
  expect(emitted.ok,JSON.stringify(emitted.rejection)).toBe(true);
}

function prep(s:Session) {
  finishOpening(s);
  for(let i=0;i<30 && s.state.round.activePhase==='preparation';i++) step(s);
  expect(s.state.round.activePhase).toBe('advance');
}

function deploy(s:Session, id:string, locationId:string) {
  const action=s.legalDeploymentActions(id).find(a=>a.type==='deploy_player' && a.locationId===locationId);
  expect(action,`${id} deployment at ${locationId}`).toBeDefined();
  if(action?.type!=='deploy_player')throw new Error('Missing deployment');
  const result=s.dispatchPlayerAction(id,action);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
}


it('uses the native deployment to activate one provisioned original and resumes without a duplicate', () => {
  const s = setup();
  prep(s);
  expect(active(s)).toBe(false);
  const original = art(s)[0]!.instanceId;
  const p=s.state.players.find(p=>p.id===owner)!;
  p.mana=4;
  const preview={...s.state,players:s.state.players.map(p=>p.id===owner?{...p,locationId:'magic_workshop' as const}:p)};
  expect(previewDeploymentMana(preview,owner,2)).toBe(0);
  deploy(s, owner, 'magic_workshop');
  expect(mana(s)).toBe(4);
  const award=s.logs.findLast(l=>l.type==='workshop_deployment_mana_awarded' && l.payload?.playerId===owner);
  expect(award?.payload).toMatchObject({appliedManaReward:0,overflowManaReward:0,automaticReceipts:[]});
  for (const viewer of [owner,'p2','spectator:ryuunosuke']) {
    const shown=s.getClientProjection(viewer).logs.find(l=>l.id===award!.id);
    expect(shown?.payload?.automaticFacts??[]).toEqual([]);
  }
  const missingSource={...preview,cards:preview.cards.filter(c=>c.instanceId!==serial(s).instanceId)};
  expect(previewDeploymentMana(missingSource,owner,2)).toBe(2);
  expect(art(s)).toHaveLength(1);
  expect(art(s)[0]).toMatchObject({ instanceId: original, zone: 'field' });
  const restored = restoreMatchSession(s.serializeSession(), auth);
  expect(active(restored)).toBe(true);
  expect(art(restored)).toEqual(art(s));
  expect(mana(restored)).toBe(4);
  expect(grantMana(restored.state,owner,1,{source:'event'}).actualAmount).toBe(1);
  expect(grantMana(restored.state,owner,1,{source:'generic'}).actualAmount).toBe(1);
  expect(grantMana(restored.state,owner,1,{source:'situation'}).actualAmount).toBe(1);
  expect(mana(restored)).toBe(7);
});
  it('ignores a forged win and ordinary entry; the native battle win later activates the same physical card',()=>{
    const s=setup();
    prep(s);
    deploy(s,owner,'miyama_town');
    const id=art(s)[0]!.instanceId;
    expect(active(s)).toBe(false);
    processAbilityEvent(s.state,{id:'fixture-fake-win',type:'after_controller_wins_battle',playerId:owner,battlefieldId:'miyama_town',battleResult:{winners:[owner],loserIds:[]}});
    processAbilityEvent(s.state,{id:'fixture-normal-move',type:'after_controller_enters_location',playerId:owner,locationId:'magic_workshop',locationChanged:true});
    expect(active(s)).toBe(false);
    // Bounded gate B board: restore back to a battle with an uncontested Shinto
    // win. Neither a forced outcome nor a synthetic win event is provided.
    s.state.eventPlacements=[];s.state.currentSituationModifiers=[];
    s.state.players.forEach(p=>{p.locationId=p.id===owner?'shinto':p.seat<5?'miyama_town':'recon'});
    s.state.round.activePhase='battle';s.state.round.prioritySeat=1;
    const restored=restoreMatchSession(s.serializeSession(),auth);
    for(let i=0;i<85 && !restored.logs.some(e=>e.type==='standard_round_end_resolved');i++){
      step(restored);
    }
    expect(restored.battleHistory.some(b=>b.battlefieldId==='shinto' && b.winnerPlayerIds.includes(owner))).toBe(true);
    expect(art(restored)[0]).toMatchObject({instanceId:id,zone:'field'});
    expect(active(restored)).toBe(true);
    expect(art(restored)).toHaveLength(1);
  });

import { projectAbilityFieldPower, resolveBattlefield } from '../../src/core/combat-resolver';
import { retainTerrainBase, terrainSlots } from '../../src/ability/terrain-state';
const siphon='ryuunosuke.art.life-siphon';
const field='miyama_town';
const accept=(s:Session,command:Parameters<Session['dispatchPlayerAction']>[1],by=owner)=>{
  const result=s.dispatchPlayerAction(by,command);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
};
const restore=(s:Session)=>restoreMatchSession(JSON.parse(JSON.stringify(s.serializeSession())),auth);
const vp=(s:Session)=>s.state.players[0]!.vp;
function board(values:number[], options:{mana?:number;cap?:number;event?:boolean;retained?:boolean;shakespeare?:boolean}={}) {
  const s=setup(options.shakespeare); prep(s); deploy(s,owner,'magic_workshop');
  expect(active(s)).toBe(true);
  const original=art(s)[0]!.instanceId;
  const state=s.state;
  Object.assign(state.round,{activePhase:'action',prioritySeat:1,startingSeat:1});
  const p=state.players[0]!;
  p.locationId=field;
  p.mana=options.mana??4;
  state.eventPlacements=[];
  state.currentSituationModifiers=[];
  delete state.currentSituationCardId;
  initializeActionTurns(state);
  const positions=state.map.locations.find(l=>l.id===field)!.terrainBonuses!;
  const slots:Array<string|null>=positions.map(value=>values.includes(value)?owner:null);
  expect(slots.filter(id=>id===owner)).toHaveLength(values.length);
  const spare=slots.indexOf(null);
  if(spare>=0) {
    state.players[1]!.locationId=field;
    slots[spare]='p2'; // losing p1's terrain must not touch another seat's existing slot
  }
  const mode=(state as typeof state & {modeState:Record<string,unknown>}).modeState;
  Object.assign(mode,{terrainAssignments:{[field]:slots},terrainStateVersion:1,cardPlayForbids:[],closedLocations:[]});
  if(options.retained) retainTerrainBase(state,owner,field,7);
  if(options.cap!==undefined)runtime(s).manaCaps[owner]=options.cap;
  if(options.event) {
    const eventCardId='event.midsummer.sea_flier';
    const i=state.eventDeck!.indexOf(eventCardId);
    if(i>=0) state.eventDeck!.splice(i,1);
    state.eventPlacements=[{eventCardId,locationId:field,victoryPoints:3,visibility:{scope:'public'}}];
  }
  return {s,original,slots};
}
const slotState=(s:Session)=>terrainSlots(s.state,field);
const activation=(s:Session)=>s.getPlayerView(owner).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===siphon);
function select(s:Session,ids:string[]) {
  const d=s.getPlayerView(owner).pendingDecision!;
  accept(s,{type:'choose_target',decisionId:d.id,selectedIds:ids});
}
function refused(s:Session,ids:string[],by=owner) {
  const d=s.getPlayerView(owner).pendingDecision!;
  const before=s.serializeSession();
  const result=s.dispatchPlayerAction(by,{type:'choose_target',decisionId:d.id,selectedIds:ids});
  expect(result.ok).toBe(false);
  expect(s.serializeSession().state).toEqual(before.state);
}
function open(s:Session) {
  const offer=activation(s);
  expect(offer).toBeDefined();
  if(offer?.type!=='activate_ability')throw new Error('missing Life Siphon');
  accept(s,offer);
  const d=s.getPlayerView(owner).pendingDecision!;
  expect(d).toMatchObject({abilityId:siphon,candidates:['victory_points','mana'],min:0,max:1});
  const opponent=s.getPlayerView('p2');
  expect(opponent.pendingDecision).toBeUndefined();
  expect(opponent.legalActions.some(a=>a.type==='choose_target'&&a.decisionId===d.id)).toBe(false);
  const spectator=s.getPlayerView('spectator:ryuunosuke');
  expect(spectator.pendingDecision).toBeUndefined();
  expect(spectator.legalActions.some(a=>a.type==='choose_target'&&a.decisionId===d.id)).toBe(false);
}

it('opens a private choice and restores a +6 mana reward for two printed slots before closing', () => {
  const { s } = board([3, 1], { retained: true });
  open(s);
  const restored = restore(s);
  const before = mana(restored);
  select(restored, ['mana']);
  expect(mana(restored)).toBe(before + 6);
  expect(slotState(restored)).not.toContain(owner);
  expect(active(restored)).toBe(false);
});
it('awards fixed two victory points once, and leaves the other seat’s slot alone', () => {
  const { s, slots } = board([3, 1]);
  open(s);
  refused(s, ['victory_points'], 'p2');
  const before = vp(s);
  const decisionId = s.getPlayerView(owner).pendingDecision!.id;
  select(s, ['victory_points']);
  const restored = restore(s);
  expect(vp(restored)).toBe(before + 2);
  expect(slotState(restored)).toEqual(slots.map(id => id === owner ? null : id));
  expect(restored.dispatchPlayerAction(owner, { type: 'choose_target', decisionId, selectedIds: ['victory_points'] }).ok).toBe(false);
  expect(vp(restored)).toBe(before + 2);
});

it('cancels without consuming the original card, resource or terrain, and ignores held-only terrain', () => {
  const { s, slots } = board([3], { retained: true });
  open(s);
  const before = mana(s);
  select(s, []);
  expect(active(s)).toBe(true);
  expect(mana(s)).toBe(before);
  expect(slotState(s)).toEqual(slots);
  expect(activation(board([], { retained: true }).s)).toBeUndefined();
});

it('rejects a stale choice after leaving the occupied battlefield, without paying terrain or granting mana', () => {
  const { s, slots } = board([3, 1]);
  open(s);
  const before = mana(s);
  s.state.players[0]!.locationId = 'shinto';
  refused(s, ['mana']);
  expect(mana(s)).toBe(before);
  expect(slotState(s)).toEqual(slots);
  expect(active(s)).toBe(true);
});
it('offers an actual local event as the only affordable printed-X Blasphemer target', () => {
  const { s }=board([3],{mana:12,shakespeare:true});
  const state=s.state;
  const unlock=state.cards.find(c=>c.ownerPlayerId===owner && c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  expect(unlock).toBeDefined();
  accept(s,{type:'activate_ability',cardInstanceId:unlock.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  state.players[0]!.mana=12;
  const source=state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===RYUUNOSUKE+'.skill.ascension')!;
  expect(source).toBeDefined();
  accept(s,{type:'skip_normal_move'});
  accept(s,{type:'stage_attack_card',cardInstanceId:source.instanceId});
  const pair=s.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown===true);
  if(pair?.type!=='stage_attack_card')throw new Error('No legal hand companion for the ascend attack');
  accept(s,pair);
  accept(s,{type:'confirm_staged_attack'});
  expect(state.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe('attack_area');
  const row=listEventRuleCandidates(state,runtime(s).pack,['event_deck']).find(e=>{ const x=runtime(s).pack.eventCatalog?.[e.eventCardId]?.printedReward; return typeof x==='number'&&x>0&&x<=6; })!;
  expect(row).toBeDefined();
  moveEventRuleCandidates(state,runtime(s).pack,[row.token],'event_battlefield',{locationId:field,visibility:'public'});
  const abilityId='ryuunosuke.ascension.blasphemer';
  const command=s.getPlayerView(owner).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===abilityId);
  expect(command?.type).toBe('activate_ability');
  if(command?.type!=='activate_ability')throw new Error('Blasphemer must offer a real source');
  accept(s,command);
  expect(s.getPlayerView(owner).pendingDecision).toMatchObject({abilityId,min:1,max:1,candidates:[expect.any(String)]});
  expect(s.getPlayerView('p2').pendingDecision).toBeUndefined();
  expect(s.getPlayerView('spectator:ryuunosuke').pendingDecision).toBeUndefined();
  const saved=restore(s);
  const d=saved.getPlayerView(owner).pendingDecision!;
  for (const stale of ['closed source','left battlefield','no longer affordable'] as const) {
    const m=restore(s);
    if(stale==='closed source') runtime(m).cardState[source.instanceId]!.active=false;
    if(stale==='left battlefield') m.state.players[0]!.locationId='shinto';
    if(stale==='no longer affordable') m.state.players[0]!.mana=0;
    const beforeStale={mana:mana(m),events:m.state.eventPlacements,discard:m.state.eventDiscardPile};
    expect(m.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates}).ok).toBe(false);
    expect({mana:mana(m),events:m.state.eventPlacements,discard:m.state.eventDiscardPile}).toEqual(beforeStale);
    runtime(m).cardState[source.instanceId]!.active=true;
    m.state.players[0]!.locationId=field;
    m.state.players[0]!.mana=mana(s);
  }
  const wanted=state.eventPlacements[0]!.ruleInstanceId;
  const printed=runtime(s).pack.eventCatalog![row.eventCardId]!.printedReward!;
  const before=mana(saved);
  accept(saved,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates});
  expect(mana(saved)).toBe(before-2*printed);
  expect(saved.state.eventPlacements.some(e=>e.ruleInstanceId===wanted)).toBe(false);
  expect(saved.state.eventDiscardPile?.some(e=>e.ruleInstanceId===wanted)).toBe(true);
  const restored=restore(saved);
  expect(restored.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates}).ok).toBe(false);
  expect(mana(restored)).toBe(before-2*printed);
  restored.state.round.activePhase='battle';
  const foe=restored.state.players[1]!;
  foe.vp=7;
  expect(terrainSlots(restored.state,field)).toContain(foe.id);
  const closed=restore(restored);
  runtime(closed).cardState[source.instanceId]!.active=false;
  closed.state.cards.find(c=>c.instanceId===source.instanceId)!.zone='skill';
  const closedRestored=restore(closed);
  const closedPreview=projectAbilityFieldPower(closedRestored.state,field,[foe.id]).get(foe.id)!;
  expect(closedPreview).toBeGreaterThan(projectAbilityFieldPower(restored.state,field,[foe.id]).get(foe.id)!);
  const closedOut=resolveBattlefield(closedRestored.state,{battlefieldId:field}).nextState;
  expect(closedOut.players[1]!.vp).toBe(7);
  expect(terrainSlots(closedOut,field)).toContain(foe.id);
  expect(closedOut.players[0]!.mana).toBe(before-2*printed);
  expect(closedOut.eventDiscardPile?.some(e=>e.ruleInstanceId===wanted)).toBe(true);
  const snapshot=restored;
  const preview=projectAbilityFieldPower(snapshot.state,field,[foe.id]).get(foe.id)!;
  expect(projectAbilityFieldPower(snapshot.state,field,[foe.id]).get(foe.id)).toBe(preview);
  expect(snapshot.state.players[1]!.vp).toBe(7);
  const out=resolveBattlefield(snapshot.state,{battlefieldId:field}).nextState;
  const receipt=out.battleResults.find(b=>b.battlefieldId===field)?.participantBreakdowns?.find(p=>p.playerId===foe.id)!;
  expect(receipt.effectivePower).toBe(preview);
  expect(receipt.modifiers.some(m=>m.payload?.targetTag==='terrain')).toBe(false);
  if (printed>0) expect(receipt.modifiers).toEqual(expect.arrayContaining([expect.objectContaining({label:'渎神者',value:-2*printed})]));
  expect(out.players[1]!.vp).toBe(Math.max(0,7-printed));
  expect(terrainSlots(out,field)).not.toContain(foe.id);
  expect(resolveBattlefield(out,{battlefieldId:field}).nextState.players[1]!.vp).toBe(Math.max(0,7-printed));
}, 30_000);
it('admits the canonical master and ordinary seal into a seven-seat room and preserves the same skill through restore',()=>{
  const hub=createMatchRoomHub();
  const roomId='ryuunosuke-formal-room';
  hub.createRoom({roomId,seed:73,preserveRosterOrder:true,hostClientId:'seat-1',
    startingMasterIds:[RYUUNOSUKE,...referenceSevenMasters.slice(1)],startingServantIds:referenceSevenServants,...auth});
  for(let seat=1;seat<=7;seat++){
    const clientId='seat-'+seat;
    if(seat>1) hub.joinRoom(roomId,{clientId,displayName:clientId,role:'player'});
    hub.selectSeat(roomId,clientId,seat);
  }
  hub.joinRoom(roomId,{clientId:'watcher',displayName:'watcher',role:'spectator'});
  hub.startMatch(roomId,'seat-1');
  const room=hub.getRoom(roomId);
  finishOpening(room.session!);
  const p1=hub.project(roomId,'seat-1').match!;
  expect(p1.view.players).toHaveLength(7);
  expect(p1.view.players[0]?.masterCardId).toBe(RYUUNOSUKE);
  expect(p1.view.cards.filter(c=>c.definitionId===RYUUNOSUKE_ART&&c.ownerPlayerId===owner)).toHaveLength(1);
  expect(p1.view.cards.some(c=>c.definitionId===RYUUNOSUKE+'.skill.ascension')).toBe(false);
  const seal=p1.view.cards.find(c=>c.definitionId===RYUUNOSUKE+'.command-spell');
  expect(seal?.commandSpell?.rulesText).toContain('4');
  for(const clientId of ['seat-2','watcher']){
    const view=hub.project(roomId,clientId).match!.view;
    expect(view.cards.some(c=>c.definitionId===RYUUNOSUKE+'.skill.ascension')).toBe(false);
    expect(view.cards.filter(c=>c.definitionId===RYUUNOSUKE_ART && c.zone==='skill')).toHaveLength(1);
    expect(view.legalActions.some(a=>'cardInstanceId' in a&&a.cardInstanceId===p1.view.cards.find(c=>c.definitionId===RYUUNOSUKE_ART)?.instanceId)).toBe(false);
  }
  hub.restoreRoom(roomId,JSON.parse(JSON.stringify(room.serializeRoom())));
  const after=hub.project(roomId,'seat-1').match!;
  expect(after.view.cards.find(c=>c.definitionId===RYUUNOSUKE_ART)?.instanceId).toBe(
    p1.view.cards.find(c=>c.definitionId===RYUUNOSUKE_ART)?.instanceId);
  expect(after.contentPack).toEqual(p1.contentPack);
});