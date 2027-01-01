import { describe, expect, it } from 'vitest';
import { createMatchRoom, restoreMatchRoom } from '../../src/match-room';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, currentEffectiveServantId, initializeActionTurns } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { ARASH, ARASH_STELLA, isArashServantDead } from '../../src/ability/arash-stella';
import { finishOpening, humans, dispatch, playPair } from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'owner-servant-overview-regression',persistenceScope:'owner-servant-overview-regression'};
function roomFixture(){
  const r=createMatchRoom({roomId:'owner-servant-overview',hostClientId:'host',seed:20270101,preserveRosterOrder:true,manualAiSteps:true,
    startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.astolfo','servant.ereshkigal','servant.tomoe','servant.artoria-alt']});
  r.selectSeat('host',1);r.joinRoom({clientId:'guest',displayName:'guest'});r.selectSeat('guest',2);
  r.joinRoom({clientId:'observer',displayName:'observer',role:'spectator'});r.startMatch('host');return r;
}

function verifyRoom(r:ReturnType<typeof createMatchRoom>){
  const expected={host:'servant.artoriac',guest:'servant.drake'};
  for(const who of ['host','guest','observer'] as const){
    r.authenticateClient(who,r.getIssuedCredential(who));
    const wire=JSON.parse(JSON.stringify({type:'server:projection',projection:r.getProjection(who)})).projection as ReturnType<typeof r.getProjection>;
    expect(wire.match!.view.players.find(p=>p.id==='p1')?.servantPackage).toBeUndefined();
    expect(wire.match!.view.players.find(p=>p.id==='p2')?.servantPackage).toBeUndefined();
    if(who==='observer')expect(wire.match!.ownServantOverview).toBeUndefined();
    else expect(wire.match!.ownServantOverview).toEqual({playerId:wire.viewer.playerId,servantId:expected[who],name:expect.any(String)});
  }
}

describe('owner-only live servant overview',()=>{
  it('projects private current identities in authenticated separate room wire views before true-name release and after signed room restore',()=>{
    const room=roomFixture();verifyRoom(room);
    const signed=room.serializeRoom(false);
    expect(JSON.stringify(signed)).not.toContain('ownServantOverview');
    verifyRoom(restoreMatchRoom(signed));
  });
  it('recomputes the exact live servant after genuine Stella death and later Book replacement, including signed restore',()=>{
    const session=createMatchSession({...auth,seed:20261291,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
      startingMasterIds:['master.shinji','master.sakura','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.arash','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
    finishOpening(session);
    function action(round:number){
      const s=session.state;advanceAbilityPhase(s,'action',round);s.round.prioritySeat=1;s.round.startingSeat=1;
      s.eventPlacements=[];s.currentSituationModifiers=[];Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
      s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
      for(const p of s.players){p.vp=p.id==='p2'?35:13;p.locationId='magic_workshop';}
      s.players[0]!.locationId='miyama_town';s.players[0]!.mana=20;if(round===7)s.players[0]!.commandSpells=1;
      initializeActionTurns(s);
    }
    expect(session.projectToClientState('p1').ownServantOverview?.servantId).toBe(ARASH);
    action(6);session.state.players[1]!.locationId='miyama_town';
    const stella=session.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===ARASH_STELLA)!;
    dispatch(session,'p1',{type:'skip_normal_move'});playPair(session,'p1',stella.instanceId);
    session.state.round.activePhase='battle';(session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    for(let i=0;i<20;i++){
      const r=session.state.abilityRuntime!;if(!r.pendingDecision&&!r.responseWindows.length)break;
      const res=r.pendingDecision?session.dispatchPlayerAction(r.pendingDecision.controllerId,{type:'choose_target',decisionId:r.pendingDecision.id,selectedIds:r.pendingDecision.candidates.slice(0,r.pendingDecision.min)}):session.dispatchPlayerAction(r.responseWindows[0]!.controllerId,{type:'decline_this_window',windowId:r.responseWindows[0]!.id});
      expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
    }
    expect(isArashServantDead(session.state,'p1')).toBe(true);
    expect(session.projectToClientState('p1').ownServantOverview).toBeUndefined();
    expect(restoreMatchSession(session.serializeSession(),auth).projectToClientState('p1').ownServantOverview).toBeUndefined();
    action(7);dispatch(session,'p1',{type:'activate_ability',cardInstanceId:'p1-master.shinji.command-spell',abilityId:'command-spell.gain-mana'});
    Object.assign(session.state.round,{activePhase:'battle',startingSeat:1,prioritySeat:7});
    for(const p of session.state.players)p.locationId='magic_workshop';
    expect(session.passPriority('p7').ok).toBe(true);
    const replacement=currentEffectiveServantId(session.state,'p1');expect(replacement).toBeDefined();expect(replacement).not.toBe(ARASH);
    const restored=restoreMatchSession(session.serializeSession(),auth);
    for(const s of [session,restored]){
      expect(s.projectToClientState('p1').ownServantOverview).toMatchObject({playerId:'p1',servantId:replacement});
      expect(s.projectToClientState('p2').ownServantOverview?.playerId).toBe('p2');
      expect(s.projectToClientState('spectator:overview').ownServantOverview).toBeUndefined();
    }
  },15_000);
});
