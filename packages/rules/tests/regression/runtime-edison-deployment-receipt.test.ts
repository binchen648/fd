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
    startingMasterIds:['master.kayneth','master.bazett','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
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

it('freezes automatic source face and owner/controller only for authorized recipients across signed restore', () => {
  const m=createPostOpeningSession({...auth,seed:23122,humanPlayerIds:humans,preserveRosterOrder:true,
    startingServantIds:['servant.edison',...referenceSevenServants.slice(1)]});
  const s=m.state;for(const p of s.players)p.locationId='shinto';
  s.eventPlacements=[];s.currentSituationModifiers=[];advanceAbilityPhase(s,'action',2);s.round.prioritySeat=1;s.players[0]!.mana=8;
  const card=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===definition)!;
  dispatch(m,'p1',{type:'skip_normal_move'});dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:card.instanceId});
  const next=getLegalActions(s,'p1').find(a=>a.type==='stage_attack_card'&&a.cardInstanceId!==card.instanceId)!.cardInstanceId!;
  dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:next});dispatch(m,'p1',{type:'confirm_staged_attack'});
  const live=m.state;live.round.activePhase='advance';live.round.prioritySeat=2;delete live.players[1]!.locationId;
  live.players[0]!.mana=4;live.players[1]!.mana=2;
  dispatch(m,'p2',{type:'deploy_player',locationId:'magic_workshop'});
  const read=(subject:MatchSession,viewer:string)=>subject.projectToClientState(viewer).logs.flatMap(l=>
      Array.isArray(l.payload?.automaticFacts)?l.payload.automaticFacts:[]).filter(f=>f.source?.abilityId===ability&&f.change?.resource==='mana');
  const restored=restoreMatchSession(m.serializeSession(),auth);
  for(const viewer of ['p1','p2','spectator:contract']){
    const facts=read(m,viewer);
    if(viewer!=='p1')expect(facts).toEqual([]);
    else {
      expect(facts.map(f=>f.affectedPlayerIds)).toEqual([['p2'],['p1']]);
      for(const f of facts)expect(f).toMatchObject({sourceCardName:s.abilityRuntime!.pack.cards[definition]!.name,
        sourceOwnerPlayerId:'p1',sourceControllerPlayerId:'p1'});
      expect(facts.map(f=>f.change.after-f.change.before)).toEqual([1,-3]);
    }
    expect(read(restored,viewer)).toEqual(facts);
  }
});
