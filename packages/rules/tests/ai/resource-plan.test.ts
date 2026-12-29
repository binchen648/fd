import { buildTacticalProfile } from '../../src/ai/tactical-profile';
import { expect, it } from 'vitest';
import { createAiPublicMemory, HeuristicPolicy } from '../../src/ai';
import type { AbilityCommand } from '../../src/ability/types';
import { createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';

const ai = new HeuristicPolicy();
function decide(session: Session, id: string, paired=false, archetype:'balanced'|'builder'='balanced') {
  const matchView = session.getClientProjection(id);
  const seat = matchView.view.players.find(p=>p.id===id)!.seat;
  const pack=session.state.abilityRuntime!.pack;
  const player=session.state.players.find(p=>p.id===id)!;
  const profile=(key:string)=>buildTacticalProfile(pack.characters![key]!,pack.cards);
  return ai.decide({ ...(paired?{ownMaster:profile(player.masterCardId),ownServant:profile(player.servantCardId)}:{}),playerId:id, seat, seed:1, config:{ difficulty:'standard',archetype },
    memory:createAiPublicMemory(matchView), view:matchView.view, matchView });
}
function fire(session: Session, id:string, command:AbilityCommand) {
  const result=session.dispatchPlayerAction(id,command);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
}
function setup(master:string, phase:'advance'|'action', servant?:string) {
  const masters=[master,...referenceSevenMasters.filter(m=>m!==master)].slice(0,7);
  const servants=servant?[servant,...referenceSevenServants.filter(s=>s!==servant)].slice(0,7):[...referenceSevenServants];
  const s=createPostOpeningSession({seed:20260904,humanPlayerIds:humans,startingMasterIds:masters,startingServantIds:servants,preserveRosterOrder:true});
  const state=s.state;
  const pairing=s.pairings.find(p=>p.master.id===master)!;
  const actor=state.players.find(p=>p.id===pairing.playerId)!;
  const rival=state.players.find(p=>p.id!==actor.id)!;
  state.round.activePhase=phase;state.round.prioritySeat=actor.seat;
  for(const p of state.players) p.locationId=[actor.id,rival.id].includes(p.id)?'shinto':'magic_workshop';
  state.eventPlacements=[];state.currentSituationModifiers=[];
  delete state.currentSituationCardId;
  state.modeState={...state.modeState,cardPlayForbids:[],closedLocations:[],
    actionTurns:{version:1,round:state.round.roundNumber,byPlayer:Object.fromEntries(state.players.map(p=>[
      p.id,{movement:'skipped',regularPlay:p.id===actor.id?'pending':'complete'},
    ]))}};
  for(const c of state.cards.filter(c=>c.zone==='hand'&&c.controllerPlayerId===actor.id)) c.zone='deck';
  actor.commandSpells=3;
  const add=(instanceId:string,definitionId:string,zone:'hand'|'attack_area'='hand')=>{
    const owner=zone==='hand'?actor.id:rival.id;
    state.cards.push({instanceId,definitionId,ownerPlayerId:owner,controllerPlayerId:owner,zone,
      visibility:zone==='hand'?{scope:'owner_only',ownerPlayerId:owner}:{scope:'public'}});
    if(zone==='attack_area')state.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  };
  return {s,state,actor,rival,add};
}
const hand=(s:Session,id:string)=>s.state.cards.filter(c=>c.zone==='hand' && c.controllerPlayerId===id);
const actorMana=(s:Session,id:string)=>s.state.players.find(p=>p.id===id)!.mana;

it('Waver pays 1 for two draws when short but keeps his 8 mana with a stocked hand',()=>{
  const {s,state,actor,add}=setup('master.waver','advance','servant.artoria-alt');
  actor.mana=8;
  const low=decide(s,actor.id);
  expect(low).toMatchObject({reasonCode:'resource.draw',command:{type:'activate_ability',abilityId:'waver.strategic-deployment'}});
  state.cards.reverse();
  expect(decide(s,actor.id)).toMatchObject({command:low.command,reasonCode:low.reasonCode});
  state.cards.reverse();
  fire(s,actor.id,low.command as AbilityCommand);
  expect(hand(s,actor.id)).toHaveLength(2);
  expect(actorMana(s,actor.id)).toBe(7);
  const loaded=setup('master.waver','advance','servant.artoria-alt');
  loaded.actor.mana=8;
  loaded.add('kept-a','basic.strength.5');
  loaded.add('kept-b','basic.agility.4');
  const noDraw=decide(loaded.s,loaded.actor.id);
  expect(noDraw.command).not.toMatchObject({type:'activate_ability',abilityId:'waver.strategic-deployment'});
  expect(actorMana(loaded.s,loaded.actor.id)).toBe(8);
});

it('Irisviel converts only expendable hand cards that open a real skill, not a good hand',()=>{
  const {s,actor,add}=setup('master.irisviel','advance','servant.artoria-alt');
  actor.mana=6;
  add('weak1','basic.agility.1'); add('weak2','basic.agility.1');
  const move=decide(s,actor.id);
  expect(decide(s,actor.id,true).command).toEqual(move.command);
  expect(move).toMatchObject({reasonCode:'resource.convert',command:{type:'activate_ability',abilityId:'conversion-magic.preparation'}});
  fire(s,actor.id,move.command as AbilityCommand);
  expect(actorMana(s,actor.id)).toBe(8);
  expect(hand(s,actor.id)).toHaveLength(0);
  expect(s.state.cards.filter(c=>['weak1','weak2'].includes(c.instanceId)).every(c=>c.zone==='discard')).toBe(true);
  const loaded=setup('master.irisviel','advance','servant.artoria-alt');
  loaded.actor.mana=6;
  loaded.add('strong1','basic.strength.5');loaded.add('strong2','basic.agility.4');
  expect(decide(loaded.s,loaded.actor.id).command).not.toMatchObject({type:'activate_ability',abilityId:'conversion-magic.preparation'});
});

it('Kayneth draws his own free supply before the compulsory play instead of passing an empty regular window',()=>{
  const {s,actor}=setup('master.kayneth','action');
  actor.mana=2;
  const offer=decide(s,actor.id);
  expect(offer).toMatchObject({reasonCode:'resource.side-draw',command:{type:'activate_ability',abilityId:'alchemist.draw-volumen'}});
  fire(s,actor.id,offer.command as AbilityCommand);
  expect(hand(s,actor.id).map(c=>c.definitionId)).toEqual([expect.stringMatching(/^master[.]kayneth[.]deck[.]volumen-hydrargyrum/)]);
  expect(actorMana(s,actor.id)).toBe(2);
});

it('uses exactly one ordinary seal to unlock the 8-mana play, but keeps it if the opponent is already out of reach',()=>{
  const {s,actor,state,add}=setup('master.olga-marie','action','servant.artoria-alt');
  actor.mana=4;
  add('ordinary','basic.agility.1');
  add('rival-power','basic.strength.5','attack_area');
  const before=s.getPlayerView(actor.id);
  expect(before.playDiagnostics?.some(c=>!c.faceDown&&c.reasonCode==='skill_zone_mana_at_least')).toBe(true);
  const charge=decide(s,actor.id);
  expect(charge).toMatchObject({reasonCode:'resource.unlock-play',command:{type:'activate_ability',abilityId:'command-spell.gain-mana'}});
  fire(s,actor.id,charge.command as AbilityCommand);
  expect(actorMana(s,actor.id)).toBe(8);
  expect(state.players.find(p=>p.id===actor.id)!.commandSpells).toBe(2);
  expect(s.getPlayerView(actor.id).legalActions.some(a=>a.type==='stage_attack_card'&&!a.faceDown&&before.playDiagnostics?.some(
    c=>c.cardInstanceId===a.cardInstanceId&&!c.faceDown&&c.reasonCode==='skill_zone_mana_at_least'))).toBe(true);
  expect(decide(s,actor.id).command).not.toMatchObject({type:'activate_ability',abilityId:'command-spell.gain-mana'});
  for(let i=0;i<3;i++) fire(s,actor.id,decide(s,actor.id).command as AbilityCommand);
  expect(s.getPlayerView(actor.id).players.find(p=>p.id===actor.id)?.totalPower).toBeGreaterThan(5);
  expect(s.getPlayerView(actor.id).players.find(p=>p.id===actor.id)?.commandSpells).toBe(2);
  const hopeless=setup('master.olga-marie','action','servant.artoria-alt');
  hopeless.actor.mana=4;
  hopeless.add('ordinary','basic.agility.1');
  for(let i=0;i<5;i++)hopeless.add('leader'+i,'basic.strength.5','attack_area');
  expect(decide(hopeless.s,hopeless.actor.id).command).not.toMatchObject({type:'activate_ability',abilityId:'command-spell.gain-mana'});
});

it('does not buy banked mana after the regular window even with zero blue',()=>{
  const {s,actor,state,add}=setup('master.olga-marie','action','servant.artoria-alt');
  actor.mana=0;
  add('opponent','basic.strength.2','attack_area');
  fire(s,actor.id,{type:'complete_empty_regular_play'});
  const view=s.getPlayerView(actor.id);
  expect(view.actionTurn?.regularPlay).toBe('complete');
  expect(view.legalActions.some(a=>a.type==='activate_ability' && a.abilityId==='command-spell.gain-mana')).toBe(true);
  expect(decide(s,actor.id).command).not.toMatchObject({type:'activate_ability',abilityId:'command-spell.gain-mana'});
  expect(state.players.find(p=>p.id===actor.id)!.commandSpells).toBe(3);
});

it('keeps a mana seal when the current ordinary pair already beats the finished opponent',()=>{
  const {s,actor,add}=setup('master.olga-marie','action','servant.artoria-alt');
  actor.mana=4;
  add('cheap-one','basic.agility.2'); add('cheap-two','basic.strength.2');
  add('finished-rival','basic.strength.3','attack_area');
  const view=s.getPlayerView(actor.id);
  expect(view.players.find(p=>p.id!==actor.id && p.locationId==='shinto')?.totalPower).toBe(3);
  expect(view.legalActions.some(a=>a.type==='activate_ability' && a.abilityId==='command-spell.gain-mana')).toBe(true);
  const decision=decide(s,actor.id);
  expect(decision.command.type).toBe('stage_attack_card');
  for(let i=0;i<3;i++) fire(s,actor.id,decide(s,actor.id).command as AbilityCommand);
  expect(actorMana(s,actor.id)).toBe(4);
  expect(s.getPlayerView(actor.id).players.find(p=>p.id===actor.id)?.commandSpells).toBe(3);
  expect(s.getPlayerView(actor.id).players.find(p=>p.id===actor.id)?.totalPower).toBe(4);
});

it.each(['','-zero'])('Kayneth evaluates the actual refill before staging (%s)',suffix=>{
  const {s,state,actor,add}=setup('master.kayneth','action','servant.artoria-alt');
  actor.mana=2;
  for(const c of state.cards) if(c.controllerPlayerId===actor.id && c.zone==='skill' && c.definitionId.startsWith('servant.')) c.zone='deck';
  add('initial-a','basic.agility.1'); add('initial-b','basic.strength.1');
  add('rival-power','basic.strength.2','attack_area');
  const top=state.cards.find(c=>c.ownerPlayerId===actor.id&&c.zone==='independent_deck')!;
  expect(top).toBeDefined();
  top.definitionId='master.kayneth.deck.volumen-hydrargyrum'+suffix;
  const projection=s.getClientProjection(actor.id);
  expect(projection.view.cards.some(c=>c.instanceId===top.instanceId)).toBe(false);
  const decision=decide(s,actor.id);
  expect(decision.command).toMatchObject({type:'activate_ability',abilityId:'alchemist.draw-volumen'});
  fire(s,actor.id,decision.command as AbilityCommand);
  expect(s.getPlayerView(actor.id).cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('hand');
  const staged:string[]=[];
  for(let i=0;i<2;i++){
    const next=decide(s,actor.id).command;
    if(next.type!=='stage_attack_card') throw Error(JSON.stringify(next));
    staged.push(next.cardInstanceId);
    fire(s,actor.id,next);
  }
  fire(s,actor.id,decide(s,actor.id).command as AbilityCommand);
  expect(staged.includes(top.instanceId)).toBe(!suffix);
  expect(actorMana(s,actor.id)).toBe(2);
});

it('does not keep fishing when the separate deck is exhausted',()=>{
  const {s,state,actor}=setup('master.kayneth','action');
  actor.mana=2;
  for(const c of state.cards.filter(c=>c.ownerPlayerId===actor.id && c.zone==='independent_deck')) c.zone='outside_game';
  const projection=s.getClientProjection(actor.id);
  expect(projection.zones.find(z=>z.id==='independent_deck')?.count ?? 0).toBe(0);
  expect(decide(s,actor.id).command).not.toMatchObject({type:'activate_ability',abilityId:'alchemist.draw-volumen'});
});

it('reserves the eight-mana burst when Waver has a strong fallback, draws with one spare',()=>{
  const {s,actor,add}=setup('master.waver','advance','servant.artoria-alt');
  actor.mana=8;
  add('fallback','basic.strength.5');
  expect(decide(s,actor.id,true).command).not.toMatchObject({abilityId:'waver.strategic-deployment'});
  actor.mana=9;
  const move=decide(s,actor.id,true);
  expect(move.reasonCode).toBe('resource.draw');
  fire(s,actor.id,move.command as AbilityCommand);
  expect(actorMana(s,actor.id)).toBe(8);
  expect(hand(s,actor.id)).toHaveLength(3);
});

it('looks for a better original attack for Musashi without spending through the gate',()=>{
  const {s,actor,add}=setup('master.waver','advance','servant.musashi');
  add('light','basic.strength.2');
  add('other','basic.agility.3');
  actor.mana=9;
  expect(decide(s,actor.id,false,'builder').command).not.toMatchObject({abilityId:'waver.strategic-deployment'});
  const move=decide(s,actor.id,true,'builder');
  expect(move.reasonCode).toBe('resource.draw');
  fire(s,actor.id,move.command as AbilityCommand);
  expect(actorMana(s,actor.id)).toBe(8);
  expect(hand(s,actor.id)).toHaveLength(4);
});

it('does not sacrifice the hand for already affordable ungated Kintoki attacks',()=>{
  const {s,actor,add}=setup('master.irisviel','advance','servant.kintoki');
  actor.mana=6;
  add('weak1','basic.agility.1');
  add('weak2','basic.agility.1');
  const projection=s.getClientProjection(actor.id);
  expect(projection.view.legalActions).toContainEqual(expect.objectContaining({abilityId:'conversion-magic.preparation'}));
  expect(decide(s,actor.id,true).command).not.toMatchObject({abilityId:'conversion-magic.preparation'});
});
