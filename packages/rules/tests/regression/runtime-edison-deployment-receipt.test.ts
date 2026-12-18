import { expect,it } from 'vitest';
import { restoreMatchSession, type MatchSession } from '../../src/match-session';
import { advanceAbilityPhase, getLegalActions } from '../../src/ability/interpreter';
import { createPostOpeningSession, dispatch, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const ability = 'sc-edison-2.mass-production';
const definition = 'servant.edison.skill.sc-edison-2';
const auth={persistenceSecret:'stage-2c-edison-proof',persistenceScope:'stage-2c-edison'};

it.each([
  { place:'magic_workshop', input:2, suppressed:false, final:5, ownerMana:8 },
  { place:'magic_workshop', input:2, suppressed:false, final:5, ownerMana:4 },
  { place:'magic_workshop', input:12, suppressed:false, final:12, ownerMana:8 },
  { place:'magic_workshop', input:2, suppressed:true, final:2, ownerMana:8 },
  { place:'miyama_town', input:2, suppressed:false, final:2, ownerMana:8 },
] as const)('records Mass Production actual mana at $place from $input (suppressed: $suppressed)',
  ({place,input,suppressed,final,ownerMana})=>{
  const session=createPostOpeningSession({...auth,seed:23122,humanPlayerIds:humans,preserveRosterOrder:true,
    startingServantIds:['servant.edison',...referenceSevenServants.slice(1)]});
  const s=session.state,owner=s.players[0]!,entrant=s.players[1]!;
  for (const p of s.players) p.locationId='shinto';
  s.eventPlacements=[];s.currentSituationModifiers=[];
  advanceAbilityPhase(s,'action',2);
  s.round.prioritySeat=owner.seat;
  owner.mana=8;
  const source=s.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId===definition)!;
  dispatch(session,owner.id,{type:'skip_normal_move'});
  dispatch(session,owner.id,{type:'stage_attack_card',cardInstanceId:source.instanceId});
  const second=getLegalActions(s,owner.id).find(a=>a.type==='stage_attack_card'&&a.cardInstanceId!==source.instanceId)?.cardInstanceId;
  expect(second).toBeDefined();
  dispatch(session,owner.id,{type:'stage_attack_card',cardInstanceId:second!});
  dispatch(session,owner.id,{type:'confirm_staged_attack'});

  const live=session.state;
  const liveOwner=live.players.find(player=>player.id===owner.id)!;
  const liveEntrant=live.players.find(player=>player.id===entrant.id)!;
  live.round.activePhase='advance';
  live.round.prioritySeat=liveEntrant.seat;
  delete liveEntrant.locationId;
  liveOwner.mana=ownerMana;
  liveEntrant.mana=input;
  if(suppressed) live.abilityRuntime!.manaGainBlocked.push(entrant.id);
  const result=session.dispatchPlayerCommand(entrant.id,{type:'deploy_player',locationId:place});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  const triggers=place==='magic_workshop';
  expect(session.state.players.find(p=>p.id===owner.id)!.mana).toBe(triggers?ownerMana-3:ownerMana);
  expect(session.state.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe(triggers&&ownerMana===4?'skill':'attack_area');
  expect(session.state.players.find(p=>p.id===entrant.id)!.mana).toBe(final);
  const rows=(subject:MatchSession,viewer:string)=>subject.projectToClientState(viewer).logs
    .flatMap(log=>Array.isArray(log.payload?.automaticFacts)?log.payload.automaticFacts:[])
    .filter(row=>row.source.abilityId===ability&&row.change.resource==='mana');
  const restored=triggers&&!suppressed&&input===2?restoreMatchSession(session.serializeSession(),auth):undefined;
  for(const viewer of [owner.id,entrant.id,'spectator:edison-stage2c']){
    const closed=triggers&&ownerMana===4;
    const audience=closed?'owner':'public';
    const maySee=triggers&&(!closed||viewer===owner.id);
    const expected=maySee?[expect.objectContaining({stage:'deployment',playerId:owner.id,audience,
      source:{kind:'ability',id:source.instanceId,abilityId:ability}, change:{kind:'resource',resource:'mana',before:ownerMana,after:ownerMana-3,delta:-3}})]:[];
    if(maySee&&!suppressed&&input!==12)expected.unshift(expect.objectContaining({stage:'deployment',playerId:entrant.id,audience,
      source:{kind:'ability',id:source.instanceId,abilityId:ability}, change:{kind:'resource',resource:'mana',before:4,after:5,delta:1}}));
    const initial=rows(session,viewer);
    expect(initial).toEqual(expected);
    if(restored) expect(rows(restored,viewer)).toEqual(initial);
  }
});
