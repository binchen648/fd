import {expect,it} from 'vitest';
import {recordCardExposure} from '../../src/ability/interpreter';
import {fixture,dispatch} from '../acceptance/seven-roster-test-helpers';

it('does not link a newly dark attack to a previous public exposure in raw visual projections',()=>{
 const {session,playerId,sourceId}=fixture('servant.drake.skill.sc-drake-2');
 dispatch(session,playerId,{type:'stage_attack_card',cardInstanceId:sourceId});
 const action=session.getPlayerView(playerId).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown);
 expect(action?.type).toBe('stage_attack_card');
 if(action?.type!=='stage_attack_card')throw new Error('missing dark stage');
 const hidden=action.cardInstanceId;
 recordCardExposure(session.state,hidden,'public',[],true);
 const opponent=session.state.players.find(p=>p.id!==playerId)!.id;
 const spectator='spectator:dark-visual';
 const prefix=session.projectToClientState(spectator).latestVisualEventSeq??0;
 dispatch(session,playerId,{type:'stage_attack_card',cardInstanceId:hidden,faceDown:true});
 dispatch(session,playerId,{type:'confirm_staged_attack'});
 expect(session.state.abilityRuntime?.cardState[hidden]?.faceDown).toBe(true);
 const owner=session.projectToClientState(playerId);
 const fresh=(rows:typeof owner.recentVisualEvents)=>rows?.filter(row=>row.seq>prefix);
 expect(fresh(owner.recentVisualEvents)).toContainEqual(expect.objectContaining({kind:'card_zone_transition',cardInstanceId:hidden,toZone:'attack_area'}));
 for(const viewer of [opponent,spectator]){
  const view=session.projectToClientState(viewer);
  expect(Object.values(view.view.exposedIntelByPlayer??{}).flat()).toContainEqual(expect.objectContaining({instanceId:hidden,scope:'public'}));
  expect(JSON.stringify(fresh(view.recentVisualEvents))).not.toContain(hidden);
  expect(fresh(view.recentVisualEvents)).toContainEqual(expect.objectContaining({kind:'card_played'}));
 }
 const original=fresh(session.projectToClientState(spectator).recentVisualEvents)?.find(e=>
  e.kind==='card_zone_transition'&&e.cardInstanceId===sourceId&&e.toZone==='attack_area');
 expect(original).toBeDefined();
 // A later concealed state must not rewrite the identity of that already-public visual.
 const shown=session.state.cards.find(c=>c.instanceId===sourceId)!;
 shown.visibility={scope:'owner_only',ownerPlayerId:playerId};
 session.state.abilityRuntime!.cardState[sourceId]!.faceDown=true;
 expect(session.projectToClientState(spectator).recentVisualEvents).toContainEqual(original);
});

it('freezes a legitimate public discard return without publishing a later dark return of that card',()=>{
 const {session,playerId}=fixture('servant.drake.skill.sc-drake-2');
 const s=session.state,r=s.abilityRuntime!;
 const physical=s.cards.find(c=>c.ownerPlayerId===playerId&&c.zone==='hand')!;
 const id=physical.instanceId;
 recordCardExposure(s,id,'public',[],true);
 const port=session as unknown as {flushCardMovementVisuals(state:typeof s):void;visualEvents:Array<{eventId:string;_publicCardIds?:string[]}>};
 port.flushCardMovementVisuals(s);
 const prefix=session.projectToClientState(playerId).latestVisualEventSeq??0;
 const makeReturn=(dark:boolean)=>{
  physical.zone='deck';
  physical.visibility={scope:'owner_only',ownerPlayerId:playerId};
  r.cardState[id]={active:false,faceDown:dark,playedRound:s.round.roundNumber};
  r.events.push({type:'visual_card_transition_committed',playerId,cardInstanceId:id,visibility:'public',
    fromZone:'discard',toZone:'deck',details:{transitionKind:'return_to_deck'}});
  port.flushCardMovementVisuals(s);
 };
 makeReturn(false);
 const spectator='spectator:dark-visual';
 const old=session.projectToClientState(spectator).recentVisualEvents?.find(e=>
  e.seq>prefix&&e.kind==='card_zone_transition'&&e.cardInstanceId===id);
 expect(old).toBeDefined();
 makeReturn(true);
 expect(session.projectToClientState(playerId).recentVisualEvents?.filter(e=>e.seq>prefix&&e.cardInstanceId===id)).toHaveLength(2);
 for(const viewer of [s.players.find(p=>p.id!==playerId)!.id,spectator]){
  expect(session.projectToClientState(viewer).recentVisualEvents?.filter(e=>e.seq>prefix&&e.cardInstanceId===id)).toEqual([old]);
 }
 expect(port.visualEvents.find(e=>e.eventId===old?.eventId)?._publicCardIds).toEqual([id]);
});
