import { resolveExtendedEffect } from '../../src/ability/extended-effects';
import { climaxSituations, nonClimaxSituations, situationById } from '../../src/core/match-situations';
import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession, listPlayableStartingMasterIds } from '../../src/match-session';
import { MatchRoom } from '../../src/match-room';
import { ALIEN_CLIMAX_IDS, alienClimaxAtRound, oliveBranchSource, settleOlgaRoundEightReplacement } from '../../src/ability/olga-olive-branch';
import { advanceAbilityPhase, processAbilityEvent } from '../../src/ability/interpreter';
import { LOSTBELT_EVENT_IDS } from '../../src/core/alien-lostbelt-event-pile';
import { finishOpening } from '../acceptance/seven-roster-test-helpers';

const olga='master.olga-marie';
const olive=olga+'.skill.ascension';
const alien='master.u-olga-marie';

it('registers the authentic U-Olga as both a direct draft option and the Olive Branch identity',()=>{
  expect(pack.rules.characters[alien]).toMatchObject({id:alien,kind:'master',name:'U-奥尔加玛丽',
    publicInformation:{initialRoster:'starting',role:'alien_god'}});
  const profile=pack.masters.find(master=>master.id===alien);
  expect(profile?.source.imagePath).toMatch(/181535_018\.png$/);
  const expected=['muramasa','rasputin','douman'].map(key=>alien+'.skill.apostle-'+key);
  // The catalogue now also includes the locked ascension and its three upgrade definitions.
  // The direct-start session regression separately requires only the three base apostles in the skill zone.
  expect(profile?.skillCardIds).toEqual([
    ...expected, alien+'.skill.ascension',
    ...['muramasa','rasputin','douman'].map(key=>alien+'.skill.np-'+key),
  ]);
  for (const id of expected) expect(pack.rules.cards[id]).toMatchObject({initialPlacement:'outside_game'});
  expect(listPlayableStartingMasterIds()).toContain(alien);
  expect(()=>new MatchRoom({startingMasterIds:[alien,olga,'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya']})).not.toThrow();
});

it.each(['round-eight','round-nine','formal-incomplete-catalogue'] as const)('uses real unlocked Olive Branch for %s: replacement or elimination substitution',lane=>{
  const shakespeare='servant.shakespeare';
  const masters=[olga,'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
  const servants=[shakespeare,...Object.entries(pack.rules.decks).filter(([id,skills])=>id!==shakespeare&&skills.length===12).slice(0,6).map(([id])=>id)];
  const session=new MatchSession({seed:17,preserveRosterOrder:true,startingMasterIds:masters,startingServantIds:servants,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  finishOpening(session);
  const s=session.state;
  const p=s.players[0]!;
  const runtime=s.abilityRuntime!;
  const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===shakespeare+'.skill.sc-shakespeare-2')!;
  expect(runtime.pack.cards[olive]).toMatchObject({id:olive,ownerId:olga,initialPlacement:'outside_game'});
  advanceAbilityPhase(s,'action',8);
  s.round.prioritySeat=p.seat;
  p.locationId='miyama_town';
  const unlock=session.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  expect(unlock.ok,JSON.stringify(unlock.rejection)).toBe(true);
  if(lane==='formal-incomplete-catalogue'){
    expect(runtime.pack.characters?.[alien]?.publicInformation.initialRoster).toBe('starting');
    const restored=restoreMatchSession(session.serializeSession());
    expect(oliveBranchSource(restored.state,p.id)?.definitionId).toBe(olive);
    const rt=restored.state.abilityRuntime!;
    expect(LOSTBELT_EVENT_IDS.every(id=>rt.pack.eventRules?.[id])).toBe(true);
    // An incomplete candidate must still not enter the climax under the complete live test pack.
    const incompleteRules={...rt.pack.eventRules};
    delete incompleteRules[LOSTBELT_EVENT_IDS[0]];
    rt.pack={...rt.pack,eventRules:incompleteRules};
    restored.state.round={...restored.state.round,roundNumber:8,activePhase:'round_end'};
    (restored as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
    expect(restored.state.players[0]!.masterCardId).toBe(olga);
    expect(restored.state.lostbeltEventPile).toBeUndefined();
    expect(restored.state.situationDeck?.some(id=>ALIEN_CLIMAX_IDS.some(candidate=>candidate===id))).toBe(false);
    return;
  }
  if(lane==='round-eight'){
    const normal=climaxSituations.map(row=>row.id);
    const registry=situationById;
    s.situationDeck=['untouched',...normal];
    s.round={...s.round,roundNumber:8,activePhase:'round_end'};
    const cardsBefore=s.cards.map(c=>c.instanceId);
    expect(settleOlgaRoundEightReplacement(s,new Map(),normal)).toBeUndefined();
    expect(p.masterCardId).toBe(olga);
    expect(s.situationDeck).toEqual(['untouched',...normal]);
    expect(settleOlgaRoundEightReplacement(s,registry,normal)).toMatchObject({playerId:p.id,newCardId:alien});
    expect(s.players[0]!.masterCardId).toBe(alien);
    expect(s.situationDeck).toEqual(['untouched',...ALIEN_CLIMAX_IDS]);
    expect([9,10,11].map(round=>alienClimaxAtRound(s,round,registry))).toEqual(ALIEN_CLIMAX_IDS);
    expect(s.cards.filter(c=>c.definitionId!==alien+'.command-spell').map(c=>c.instanceId)).toEqual(cardsBefore);
    expect(s.cards.filter(c=>c.definitionId===alien+'.command-spell')).toHaveLength(1);
    expect(settleOlgaRoundEightReplacement(s,registry,normal)).toBeUndefined();
    return;
  }
  s.players[1]!.masterCardId=alien;
  s.players.forEach((q,i)=>q.vp=i+1);
  s.round={...s.round,roundNumber:9,activePhase:'round_end'};
  (session as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
  expect(s.players[0]!.status).toBe('active');
  expect(s.cards.find(c=>c.instanceId===`master-ascension:${p.id}:${olive}`)?.zone).toBe('removed_from_game');
  expect(s.players[2]!.status).toBe('eliminated');
});

it.each([0,2])('R8 keeps exact remaining ordinary seals (%d) and stops old Olga sources, not settled resources',seals=>{
  const shakespeare='servant.shakespeare';
  const masters=[olga,'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
  const servantIds=[shakespeare,...Object.entries(pack.rules.decks).filter(([id,skills])=>id!==shakespeare&&skills.length===12).slice(0,6).map(([id])=>id)];
  const session=new MatchSession({seed:17,preserveRosterOrder:true,startingMasterIds:masters,startingServantIds:servantIds,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  finishOpening(session);
  const s=session.state;
  advanceAbilityPhase(s,'action',8);
  const p=s.players[0]!;
  s.round.prioritySeat=p.seat;
  p.locationId='miyama_town';
  const shakespeareSource=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===shakespeare+'.skill.sc-shakespeare-2')!;
  const unlock=session.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:shakespeareSource.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  expect(unlock.ok,JSON.stringify(unlock.rejection)).toBe(true);

  const current=s.players[0]!;
  current.mana=5;current.vp=13;
  Object.assign(current,{commandSpells:seals});
  const old=s.cards.filter(c=>c.ownerPlayerId===p.id&&c.definitionId.startsWith(olga+'.'));
  expect(old.some(c=>c.definitionId===olive)).toBe(true);
  const oldIds=new Set(old.map(c=>c.instanceId));
  const grief=old.find(c=>c.definitionId===olga+'.skill.trismegistus-grief')!;
  grief.zone='field';grief.visibility={scope:'public'};
  const rt=s.abilityRuntime!;
  rt.cardState[grief.instanceId]={active:true,faceDown:false,playedRound:8};
  const soul=rt.pack.cards[grief.definitionId]!.abilities.find(a=>a.id==='trismegistus.soul-drag')!;
  resolveExtendedEffect(s,p.id,soul.effects[0]!,{sourceCardId:grief.instanceId,abilityId:soul.id});
  expect(rt.ongoingEffects.some(row=>row.sourceCardId===grief.instanceId)).toBe(true);
  (rt.transformedReturnSilenceSourceCardIds??=[]).push(grief.instanceId);
  const servantCardsBefore=s.cards.filter(c=>c.ownerPlayerId===p.id&&!oldIds.has(c.instanceId)).map(c=>({...c}));
  const normal=climaxSituations.map(row=>row.id);
  s.situationDeck=[nonClimaxSituations[0]!.id,...normal];
  s.round.activePhase='round_end';
  const replaced=settleOlgaRoundEightReplacement(s,situationById,normal);
  expect(replaced?.newCardId).toBe(alien);
  expect(s.players[0]).toMatchObject({mana:5,vp:13,commandSpells:seals,servantCardId:shakespeare});
  expect(s.cards.filter(c=>oldIds.has(c.instanceId)).every(c=>c.zone==='removed_from_game')).toBe(true);
  expect(rt.ongoingEffects.some(row=>oldIds.has(row.sourceCardId))).toBe(false);
  expect(rt.transformedReturnSilenceSourceCardIds?.includes(grief.instanceId)??false).toBe(false);
  expect(s.cards.filter(c=>servantCardsBefore.some(before=>before.instanceId===c.instanceId))).toEqual(servantCardsBefore);
  const uSeal='p1-'+alien+'.command-spell';
  expect(s.cards.filter(c=>c.instanceId===uSeal)).toHaveLength(1);
  expect(settleOlgaRoundEightReplacement(s,situationById,normal)).toBeUndefined();
  expect(s.cards.filter(c=>c.instanceId===uSeal)).toHaveLength(1);

  const restored=restoreMatchSession(session.serializeSession());
  const out=restored.state;
  advanceAbilityPhase(out,'action',9);
  out.round.prioritySeat=out.players[0]!.seat;
  out.players[0]!.locationId='miyama_town';
  // The old identity must not register its first loss, even after restoring the match.
  const probe=restoreMatchSession(session.serializeSession()).state;
  advanceAbilityPhase(probe,'battle',9);
  processAbilityEvent(probe,{type:'after_controller_first_loses_battle',id:'battle-phase:9:battle:miyama_town:1:result:first-loss:p1',
    playerId:p.id,lossOrdinal:1,battlefieldId:'miyama_town',battlePhaseResolutionId:'battle-phase:9',
    battleId:'battle-phase:9:battle:miyama_town:1',resultId:'battle-phase:9:battle:miyama_town:1:result',
    battleParticipantIds:[p.id,'p2'],battleResult:{winners:['p2'],loserIds:[p.id]}});
  expect(probe.abilityRuntime?.pendingDelayedActivations??[]).toEqual([]);
  expect(()=>advanceAbilityPhase(probe,'round_end',9)).not.toThrow();
  const grants=(restored.getPlayerView(p.id).legalActions??[]).filter(a=>a.type==='activate_ability');
  expect(grants.some(a=>oldIds.has(a.cardInstanceId))).toBe(false);
  expect(grants.some(a=>a.cardInstanceId===uSeal&&a.abilityId==='command-spell.gain-mana')).toBe(seals>0);
  const use=restored.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:uSeal,abilityId:'command-spell.gain-mana'});
  expect(use.ok,JSON.stringify(use.rejection)).toBe(seals>0);
  expect(out.players[0]).toMatchObject({commandSpells:Math.max(0,seals-1)});
});