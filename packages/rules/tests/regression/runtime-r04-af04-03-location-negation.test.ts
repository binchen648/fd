import {expect,it} from 'vitest';
import {referenceSevenMasters,referenceSevenServants} from '../acceptance/seven-roster-test-helpers';
import {afterKiritsuguSetup} from '../../src/__tests__/kiritsugu-fixture-opening';
import {advanceAbilityPhase,getLegalActions} from '../../src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import type {LocationId} from '../../src/schema/location';

it.each([[undefined,true],['magic_workshop',true],['miyama_town',false]] as const)(
  'R04 AF04-03 evaluates Maiya’s explicit not-at-battlefield prerequisite at %s', (location,available)=>{
    const auth={persistenceSecret:'p10-r04-af04-03',persistenceScope:'p10:r04-af04-03'};
    const room=afterKiritsuguSetup(createMatchSession({...auth,startingMasterIds:referenceSevenMasters,
      startingServantIds:referenceSevenServants,humanPlayerId:'p1',humanPlayerIds:['p1','p2'],seed:20261128}));
    const s=room.state;
    const maiya=s.players.find(p=>p.masterCardId==='master.maiya')!;
    s.round={roundNumber:1,activePhase:'advance',prioritySeat:1,startingSeat:1};
    advanceAbilityPhase(s,'advance',1);
    s.round.prioritySeat=maiya.seat;
    delete maiya.locationId;
    if(location!==undefined){
      const deployed=room.dispatchPlayerAction(maiya.id,{type:'deploy_player',locationId:location as LocationId});
      expect(deployed.ok,JSON.stringify(deployed.rejection)).toBe(true);
      s.round.prioritySeat=maiya.seat;
    }
    maiya.mana=4;
    const source=s.cards.find(c=>c.ownerPlayerId===maiya.id&&c.definitionId==='master.maiya.skill.military')!;
    const act={type:'activate_ability' as const,cardInstanceId:source.instanceId,abilityId:'military.attach-support-shot'};
    const has=()=>getLegalActions(s,maiya.id).some(a=>a.type===act.type&&a.cardInstanceId===act.cardInstanceId&&a.abilityId===act.abilityId);
    expect(has()).toBe(available);
    const result=room.dispatchPlayerAction(maiya.id,act);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(available);
    if(!available){expect(s.abilityRuntime!.pendingDecision).toBeUndefined();return;}
    const pending=s.abilityRuntime!.pendingDecision!;
    expect(pending.controllerId).toBe(maiya.id);
    const restored=restoreMatchSession(room.serializeSession(),auth);
    expect(restored.getPlayerView(maiya.id).pendingDecision?.id).toBe(pending.id);
    expect(restored.dispatchPlayerAction(maiya.id,{type:'choose_target',decisionId:pending.id,selectedIds:[pending.candidates[0]!]}).ok).toBe(true);
    expect(restored.state.players.find(p=>p.id===maiya.id)?.locationId).toBe(location);
    expect(restored.getPlayerView(maiya.id).pendingDecision).toBeUndefined();
  });
