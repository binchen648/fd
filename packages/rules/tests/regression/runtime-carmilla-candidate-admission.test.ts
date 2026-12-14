import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { initializeActionTurns, advanceAbilityPhase } from '../../src/ability/interpreter';
import { isCarmillaVampirism, CARMILLA_VAMPIRISM } from '../../src/ability/carmilla-vampirism';
import { isCarmillaDeploymentSource, CARMILLA_DEPLOYMENT_ABILITY } from '../../src/ability/carmilla-deployment-choice';

const actorDef = 'servant.carmilla';
const roster = [actorDef,'servant.sasaki','servant.darius','servant.stheno','servant.hassan','servant.melusine','servant.artoriac'];
const humans = ['p1','p2','p3','p4','p5','p6','p7'];
const saves = { persistenceSecret:'carmilla-preview-native',persistenceScope:'carmilla-preview-native' };

it('a production-format seven-seat Carmilla has all printed cards, exact compiled markers and can natively resume an opaque dark choice', () => {
  let room=afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters, ...saves, startingServantIds:roster, humanPlayerIds:humans, seed:9002 }));
  for (let i=0; i<20 && room.state.round.activePhase==='round_start'; i++){
    const w=room.state.abilityRuntime!.responseWindows[0]!;
    expect(room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
  }
  expect(room.state.round.activePhase).toBe('preparation');
  expect(room.state.players).toHaveLength(7);
  const owner=room.state.players.find(p=>p.servantCardId===actorDef)!.id;
  const rival=room.state.players.find(p=>p.id!==owner)!.id;
  const lookup=(n:number)=>actorDef+'.skill.sc-carmilla-'+n;
  const skills=[1,2,3].map(n=>room.state.cards.find(c=>c.ownerPlayerId===owner && c.definitionId===lookup(n))!);
  expect(skills.every(c=>c.zone==='skill')).toBe(true);
  expect(room.state.cards.filter(c=>c.ownerPlayerId===owner&&['hand','deck'].includes(c.zone))).toHaveLength(12);
  const pack=room.state.abilityRuntime!.pack;
  expect(pack.cards[lookup(1)]!.abilities.some(a=>a.id===CARMILLA_VAMPIRISM && isCarmillaVampirism(a))).toBe(true);
  expect(pack.cards[lookup(1)]!.abilities.some(a=>a.id.endsWith('.bloodbath-rebirth'))).toBe(true);
  expect(isCarmillaDeploymentSource(pack.cards[lookup(2)])).toBe(true);
  expect(pack.cards[lookup(2)]!.abilities.some(a=>a.id===CARMILLA_DEPLOYMENT_ABILITY)).toBe(true);
  expect(pack.cards[lookup(3)]!.abilities.some(a=>a.printedClause?.includes('你无法偷取'))).toBe(true);

  const seat=(id:string)=>room.state.players.find(p=>p.id===id)!.seat;
  for(const p of room.state.players) {
    p.locationId=p.id===owner||p.id===rival?'miyama_town':'shinto';
    p.mana=20;
  }
  room.state.eventPlacements=[];
  room.state.currentSituationModifiers=[];
  const mode=room.state as typeof room.state & {modeState?:{cardPlayForbids?: unknown[]}};
  if(mode.modeState)mode.modeState.cardPlayForbids=[];
  room.state.round.activePhase='action';
  room.state.round.prioritySeat=seat(owner);
  initializeActionTurns(room.state);
  const assertOk=(r:ReturnType<typeof room.dispatchPlayerAction>)=>expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
  const battleBasics=(player:string)=>room.state.cards.filter(c=>c.ownerPlayerId===player&&['hand','deck'].includes(c.zone)&&
    room.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack' &&
    Number(room.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower)>0);
  const [ownerCompanion]=battleBasics(owner);
  const [hidden,rivalCompanion]=battleBasics(rival);
  expect(ownerCompanion && hidden && rivalCompanion).toBeDefined();
  for(const c of [ownerCompanion!,hidden!,rivalCompanion!])c.zone='hand';
  assertOk(room.dispatchPlayerAction(owner,{type:'skip_normal_move'}));
  for(const c of [skills[1]!,ownerCompanion!])assertOk(room.dispatchPlayerAction(owner,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false}));
  assertOk(room.dispatchPlayerAction(owner,{type:'confirm_staged_attack'}));
  room.state.round.prioritySeat=seat(rival);
  assertOk(room.dispatchPlayerAction(rival,{type:'skip_normal_move'}));
  assertOk(room.dispatchPlayerAction(rival,{type:'stage_attack_card',cardInstanceId:hidden!.instanceId,faceDown:true}));
  assertOk(room.dispatchPlayerAction(rival,{type:'stage_attack_card',cardInstanceId:rivalCompanion!.instanceId,faceDown:false}));
  assertOk(room.dispatchPlayerAction(rival,{type:'confirm_staged_attack'}));
  advanceAbilityPhase(room.state,'battle',room.state.round.roundNumber);
  room.state.round.prioritySeat=seat(owner);
  const actualCombat=room.getPlayerView(owner).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===lookup(2)+'.activate-opponent-dark-attack');
  expect(actualCombat).toBeDefined();
  assertOk(room.dispatchPlayerAction(owner,actualCombat!));
  room=restoreMatchSession(room.serializeSession(),saves);
  const pick=room.getPlayerView(owner).legalActions.find(a=>a.type==='choose_target')!;
  expect(pick.candidates).toHaveLength(1);
  expect(pick.candidates[0]).toMatch(/^hidden-field-/);
  expect(room.getPlayerView(rival).legalActions.some(a=>a.type==='choose_target')).toBe(false);
  assertOk(room.dispatchPlayerAction(owner,{type:'choose_target',decisionId:pick.decisionId,selectedIds:pick.candidates}));
  expect(room.state.cards.find(c=>c.instanceId===hidden!.instanceId)).toMatchObject({
    ownerPlayerId:rival,controllerPlayerId:owner,visibility:{scope:'public'},
  });
  room=restoreMatchSession(room.serializeSession(),saves);
  expect(room.state.cards.find(c=>c.instanceId===hidden!.instanceId)?.controllerPlayerId).toBe(owner);
});