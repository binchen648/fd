import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { restoreMatchSession } from '../../src/match-session';
import { initializeActionTurns, initializeAbilityRuntime } from '../../src/ability/interpreter';
import { assertExecutableCardPack } from '../../src/ability/executable-card-pack';
import { isRedSkillCard } from '../../src/ability/skill-copy-stance';
import { fouReturnedSkill, recordFouSkillReturn } from '../../src/ability/permanent-skill-tuning-capability';
import { createSeededGameState } from '../../src/tools/seeded-state';
import {
  createPostOpeningSession,
  dispatch,
  playPair,
  choose,
  humans,
  player,
  referenceSevenMasters,
  referenceSevenServants,
} from '../acceptance/seven-roster-test-helpers';

const library = JSON.parse(
  readFileSync(new URL('../../../../data/generated/fd-playtest-v1.content-library.json', import.meta.url), 'utf8'),
);
const pack: unknown = library.rules;
assertExecutableCardPack(pack, library);

describe('PR 2: Astolfo & Fou red-skill gate closure (isRedSkillCard)', () => {
  it('Fou permanent-skill-tuning accepts red skills returning to skill zone and rejects non-red ability_only master skills', () => {
    const s = createSeededGameState({ activeSeats: [1, 2] });
    initializeAbilityRuntime(s, pack, { seed: 202 });
    const p1 = s.players[0]!;
    p1.masterCardId = 'master.fou';
    p1.servantCardId = 'servant.artoriac';

    const redServantDef = pack.cards['servant.artoriac.skill.sc-artoriac-1'];
    const redMasterDef = pack.cards['master.irisviel.skill.ascension'];
    const nonRedMasterDef = pack.cards['master.fou.skill.s1'];
    expect(isRedSkillCard(redServantDef)).toBe(true);
    expect(isRedSkillCard(redMasterDef)).toBe(true);
    expect(isRedSkillCard(nonRedMasterDef)).toBe(false);

    s.cards.push(
      {
        instanceId: 'p1-fou-provider',
        definitionId: 'master.fou.skill.s1',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'skill',
        visibility: { scope: 'public' },
      },
      {
        instanceId: 'p1-red-servant',
        definitionId: 'servant.artoriac.skill.sc-artoriac-1',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'skill',
        visibility: { scope: 'public' },
      },
      {
        instanceId: 'p1-red-master',
        definitionId: 'master.irisviel.skill.ascension',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'skill',
        visibility: { scope: 'public' },
      },
    );
    s.abilityRuntime!.cardState['p1-fou-provider'] = { active: false, faceDown: false, playedRound: 1 };
    s.abilityRuntime!.cardState['p1-red-servant'] = { active: false, faceDown: false, playedRound: 1 };
    s.abilityRuntime!.cardState['p1-red-master'] = { active: false, faceDown: false, playedRound: 1 };

    // Positive: red servant skill & red playable master skill returning to skill zone are recorded
    recordFouSkillReturn(s, 'p1-red-servant', 'attack_area');
    recordFouSkillReturn(s, 'p1-red-master', 'attack_area');
    expect(fouReturnedSkill(s, 'p1-red-servant', 'p1')).toBe(true);
    expect(fouReturnedSkill(s, 'p1-red-master', 'p1')).toBe(true);

    // Negative: non-red ability_only master_skill returning from field must NOT qualify for Fou tuning
    recordFouSkillReturn(s, 'p1-fou-provider', 'field');
    expect(fouReturnedSkill(s, 'p1-fou-provider', 'p1')).toBe(false);
    expect(s.abilityRuntime!.events.some((e) => e.cardInstanceId === 'p1-fou-provider')).toBe(false);
  });

  it('Astolfo S3 accepts a same-location active red skill and rejects a non-red ability_only master_skill', () => {
    const otherServants = referenceSevenServants.filter((s) => s !== 'servant.astolfo').slice(0, 6);
    const session = createPostOpeningSession({
      eventPoolId: 'event-set.moon_holy_grail',
      humanPlayerIds: humans,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: ['servant.astolfo', ...otherServants],
    });
    const s = session.state;
    const r = s.abilityRuntime!;
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [] });
    s.round.activePhase = 'battle';
    s.round.prioritySeat = player(session, 'p1').seat;
    for (const p of s.players) p.locationId = p.id === 'p1' || p.id === 'p2' ? 'miyama_town' : 'recon';
    player(session, 'p1').mana = 12;

    const astS3 = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === 'servant.astolfo.skill.sc-astolfo-3')!;
    expect(astS3).toBeDefined();
    astS3.zone = 'attack_area';
    astS3.visibility = { scope: 'public' };
    r.cardState[astS3.instanceId] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    r.revealedServants.push('p1', 'p2');

    // Place a red skill (p2's real servant skill) AND a non-red ability_only master_skill in p2's attack_area
    const p2RedSkill = s.cards.find((c) => c.ownerPlayerId === 'p2' && c.definitionId === 'servant.artoriac.skill.sc-artoriac-1')!;
    expect(p2RedSkill).toBeDefined();
    const redId = p2RedSkill.instanceId;
    p2RedSkill.zone = 'attack_area';
    p2RedSkill.visibility = { scope: 'public' };
    const nonRedId = 'p2-non-red-master-skill';
    s.cards.push({
      instanceId: nonRedId,
      definitionId: 'master.waver.skill.s1',
      ownerPlayerId: 'p2',
      controllerPlayerId: 'p2',
      zone: 'attack_area',
      visibility: { scope: 'public' },
    });
    r.cardState[redId] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    r.cardState[nonRedId] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };

    const act = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: astS3.instanceId,
      abilityId: 'servant.astolfo.skill.sc-astolfo-3.casseur-de-logistille',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const pending = session.state.abilityRuntime!.pendingDecision!;
    expect(pending).toBeDefined();
    expect(pending.candidates).toContain(redId);
    expect(pending.candidates).not.toContain(nonRedId);

    // Forced submission targeting non-red master_skill must be rejected
    const bad = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: pending.id,
      selectedIds: [nonRedId],
    });
    expect(bad.ok).toBe(false);

    // Valid submission targeting red skill succeeds
    const ok = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: pending.id,
      selectedIds: [redId],
    });
    expect(ok.ok, JSON.stringify(ok.rejection)).toBe(true);
  });
});

const astDef='servant.astolfo.skill.sc-astolfo-3';
const astAbility=astDef+'.casseur-de-logistille';
const signedAuth={persistenceSecret:'astolfo-fou-red-gate-test',persistenceScope:'astolfo-fou-red-gate-test',offlineReplaySnapshots:'none' as const};
function formalMasterChoice(targetMaster='master.caren'){
  const session=createPostOpeningSession({...signedAuth,seed:20261223,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:[referenceSevenMasters[0],targetMaster,...referenceSevenMasters.filter(id=>id!==referenceSevenMasters[0]&&id!==targetMaster).slice(0,5)],
    startingServantIds:['servant.astolfo','servant.shakespeare','servant.drake','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  const s=session.state;
  Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState,{cardPlayForbids:[],closedLocations:[]});
  for(const p of s.players){p.locationId=['p1','p2','p3'].includes(p.id)?'miyama_town':'magic_workshop';p.mana=12;p.vp=20;}
  initializeActionTurns(s);
  const own=(p:string,def:string)=>s.cards.find(c=>c.controllerPlayerId===p&&c.definitionId===def)!;
  const source=own('p1',astDef);
  dispatch(session,'p1',{type:'skip_normal_move'});
  playPair(session,'p1',source.instanceId);
  s.round.prioritySeat=2;
  dispatch(session,'p2',{type:'skip_normal_move'});
  const unlock=own('p2','servant.shakespeare.skill.sc-shakespeare-2');
  dispatch(session,'p2',{type:'activate_ability',cardInstanceId:unlock.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  const red=own('p2',targetMaster+'.skill.ascension');
  playPair(session,'p2',red.instanceId);
  Object.assign(s.round,{activePhase:'battle',prioritySeat:1});
  dispatch(session,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:astAbility});
  expect(session.getPlayerView('p1').pendingDecision!.candidates).toContain(red.instanceId);
  choose(session,'p1',[red.instanceId]);
  expect(session.getPlayerView('p1').pendingDecision!.candidates).toContain('pay_alone');
  return {session,source,red};
}
it('real red Irisviel ascension survives signed volunteer windows and closes atomically',()=>{
  let {session,source,red}=formalMasterChoice('master.irisviel');
  // The owner can switch to volunteers; the actual next helper commits one mana.
  session=restoreMatchSession(session.serializeSession(),signedAuth);
  choose(session,'p1',['ask_volunteers']);
  const d=session.state.abilityRuntime!.pendingDecision!;
  expect(d.controllerId).toBe('p2');
  session=restoreMatchSession(session.serializeSession(),signedAuth);
  const before=session.state.players.map(p=>({mana:p.mana,vp:p.vp}));
  choose(session,'p2',['pay_1']);
  session=restoreMatchSession(session.serializeSession(),signedAuth);
  const other=session.state.abilityRuntime!.pendingDecision!;
  expect(other.controllerId).toBe('p3');
  choose(session,'p3',['pay_1']);
  expect(session.state.cards.find(c=>c.instanceId===red.instanceId)?.zone).toBe('skill');
  expect(session.state.players.map(p=>({mana:p.mana,vp:p.vp}))).toEqual(before.map((p,i)=>i===1||i===2?{mana:p.mana-1,vp:p.vp+1}:p));
  const events=session.state.abilityRuntime!.events.filter(e=>e.type==='opponent_card_closed'&&e.sourceCardId===source.instanceId&&e.cardInstanceId===red.instanceId);
  expect(events).toHaveLength(1);
  const saved=restoreMatchSession(session.serializeSession(),signedAuth);
  expect(saved.state.abilityRuntime!.events.filter(e=>e.type==='opponent_card_closed'&&e.sourceCardId===source.instanceId&&e.cardInstanceId===red.instanceId)).toEqual(events);
  expect(saved.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:['pay_1']}).ok).toBe(false);
});
it.each(['target-became-nonred','target-closed','target-moved','source-closed'] as const)('volunteer submission rechecks the live source and target (%s)',mode=>{
  const {session,source,red}=formalMasterChoice();
  choose(session,'p1',['ask_volunteers']);
  const s=session.state,d=s.abilityRuntime!.pendingDecision!;
  // Bounded stale-window fixture. All preceding plays/declaration/funding windows are real;
  // a changed card or board state is injected only to exercise confirmation, not claimed as a legal player move.
  if(mode==='target-became-nonred')s.cards.find(c=>c.instanceId===red.instanceId)!.definitionId='master.caren.skill.s3';
  if(mode==='target-closed'){s.cards.find(c=>c.instanceId===red.instanceId)!.zone='skill';s.abilityRuntime!.cardState[red.instanceId]!.active=false;}
  if(mode==='target-moved')s.players.find(p=>p.id==='p2')!.locationId='shinto';
  if(mode==='source-closed'){s.cards.find(c=>c.instanceId===source.instanceId)!.zone='skill';s.abilityRuntime!.cardState[source.instanceId]!.active=false;}
  const before=structuredClone(s);
  const result=session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:['pay_1']});
  expect(result.ok).toBe(false);
  expect(s).toEqual(before);
});


it.each(['target-moved','source-closed'] as const)('signed volunteer continuation cannot restore a stale %s',mode=>{
  const {session,source}=formalMasterChoice('master.irisviel');
  choose(session,'p1',['ask_volunteers']);
  const s=session.state;
  // A deliberately stale but server-signed bounded fixture, not a naturally created invalid archive.
  if(mode==='target-moved')s.players.find(p=>p.id==='p2')!.locationId='shinto';
  else{s.cards.find(c=>c.instanceId===source.instanceId)!.zone='skill';s.abilityRuntime!.cardState[source.instanceId]!.active=false;}
  const old=session.serializeSession();
  const before=JSON.stringify(old);
  expect(()=>restoreMatchSession(old,signedAuth)).toThrow('Invalid MatchSession state container');
  expect(JSON.stringify(old)).toBe(before);
});
