import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../../data/generated/fd-playtest-v1.content-library.json', async () => {
  const { execFileSync }=await import('node:child_process');
  // Preserve both the formal manifest and generated library. The fixture promotes
  // only the candidate definition in its in-memory compiler input.
  const text=execFileSync(process.execPath,['--import','tsx','--input-type=module','-e',`
    import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
    import { tmpdir } from 'node:os';
    import { join } from 'node:path';
    import { compileLoadedPlaytestPack,loadPlaytestContentPack } from './packages/content/src/playtest-pack-loader.ts';
    import { compileExecutableCardPack } from './packages/rules/src/ability/executable-card-pack.ts';
    const manifest=JSON.parse(readFileSync('data/packs/fd-playtest-v1/pack.json','utf8'));
    manifest.authoringMasterFiles.push('data/authoring-candidates/master-ryuunosuke/master.ryuunosuke.json');
    const root=mkdtempSync(join(tmpdir(),'fd-ryuunosuke-test-'));
    const file=join(root,'manifest.json');
    try {
      writeFileSync(file,JSON.stringify(manifest));
      const library=compileLoadedPlaytestPack(loadPlaytestContentPack(file,{workspaceRoot:process.cwd()})).library;
      process.stdout.write(JSON.stringify({...library,rules:compileExecutableCardPack(library)}));
    } finally { rmSync(file,{force:true}); }
  `],{encoding:'utf8',maxBuffer:32*1024*1024});
  return { default:JSON.parse(text) };
});
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { initializeActionTurns, processAbilityEvent } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import sourceArchive from '../../../../data/authoring-candidates/master-ryuunosuke/master.ryuunosuke.json';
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

function setup() {
  const session=createMatchSession({ ...auth, seed:73, eventPoolId:pool, humanPlayerId:'p7', humanPlayerIds:['p7'], maxActionsPerPlayer:1,
    aiSeatConfigs:{},manualAiSteps:true,autoSkipAiHostDirectives:true, preserveRosterOrder:true,
    startingMasterIds:[RYUUNOSUKE,...referenceSevenMasters.slice(1)], startingServantIds:referenceSevenServants });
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
  deploy(s, owner, 'magic_workshop');
  expect(art(s)).toHaveLength(1);
  expect(art(s)[0]).toMatchObject({ instanceId: original, zone: 'field' });
  const restored = restoreMatchSession(s.serializeSession(), auth);
  expect(active(restored)).toBe(true);
  expect(art(restored)).toEqual(art(s));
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

import { retainTerrainBase, terrainSlots } from '../../src/ability/terrain-state';
const siphon='ryuunosuke.art.life-siphon';
const field='miyama_town';
const accept=(s:Session,command:Parameters<Session['dispatchPlayerAction']>[1],by=owner)=>{
  const result=s.dispatchPlayerAction(by,command);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
};
const restore=(s:Session)=>restoreMatchSession(JSON.parse(JSON.stringify(s.serializeSession())),auth);
const vp=(s:Session)=>s.state.players[0]!.vp;
function board(values:number[], options:{mana?:number;cap?:number;event?:boolean;retained?:boolean}={}) {
  const s=setup(); prep(s); deploy(s,owner,'magic_workshop');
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