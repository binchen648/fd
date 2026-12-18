import { expect, it } from 'vitest';
import { createPostOpeningSession, dispatch, humans, playPair } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';

const auth={persistenceSecret:'p07-native-bloom-test',persistenceScope:'p07-native-bloom'};
const saber='servant.saber';
const alter='servant.artoria-alt';
const slots={
  [saber]:'servant.saber.skill.sc-saber-np',
  [alter]:'servant.artoria-alt.skill.sc-artoria-alt-1',
  'servant.medusa':'servant.medusa.skill.sc-medusa-np',
  'servant.iskandar':'servant.iskandar.skill.sc-iskandar-np',
  'servant.kintoki':'servant.kintoki.skill.sc-kintoki-1',
};

it.each([
  [saber,'servant.medusa',false,8,9,0],
  [saber,'servant.iskandar',true,8,8,2],
  [alter,'servant.iskandar',false,2,8,0],
  [alter,'servant.kintoki',true,2,0,1],
] as const)('%s Noble Bloom compares actual paid NPs inside this trusted battle (%s; remote high card: %s)',
  (hero,opponent,remote,ownCost,oppCost,reward)=>{
  // Formal card art: servant.saber.skill.sc-saber-1.png and servant.artoria-alt.skill.sc-artoria-alt-3.png:
  // 你战斗中魔力消耗最高 (with the extra point at four), not the actor's own maximum across the round.
  const table=createPostOpeningSession({...auth,seed:7331,humanPlayerIds:humans,
    startingServantIds:[saber,alter,'servant.medusa','servant.iskandar','servant.kintoki','servant.tomoe','servant.achilles']});
  const state=table.state;
  const actor=state.players.find(p=>p.servantCardId===hero)!.id;
  const rival=state.players.find(p=>p.servantCardId===opponent)!.id;
  const outside=remote?state.players.find(p=>p.servantCardId==='servant.medusa')!.id:undefined;
  const classId=hero===saber?'servant.saber.skill.sc-saber-1':'servant.artoria-alt.skill.sc-artoria-alt-3';
  const classSource=state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===classId)!.instanceId;
  const player=(id:string)=>state.players.find(p=>p.id===id)!;
  state.eventPlacements=[]; state.currentSituationModifiers=[];
  for(const p of state.players){
    p.mana=12;
    p.locationId=p.id===actor||p.id===rival?'miyama_town':p.id===outside?'shinto':'magic_workshop';
  }
  advanceAbilityPhase(state,'action',1);
  const stage=(who:string,definition:string,cost:number)=>{
    const src=state.cards.find(c=>c.ownerPlayerId===who&&c.definitionId===definition)!.instanceId;
    state.round.prioritySeat=player(who).seat;
    dispatch(table,who,{type:'skip_normal_move'});
    playPair(table,who,src);
    expect(state.abilityRuntime!.cardState[src]?.paidManaOnPlay).toBe(cost);
    expect(state.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId:src,playerId:who,faceDown:false}));
  };
  stage(actor,slots[hero],ownCost);
  stage(rival,slots[opponent],oppCost);
  if(outside) stage(outside,slots['servant.medusa'],9);
  advanceAbilityPhase(state,'battle',1);
  (table as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  let active=table;
  let restored=false;
  const seen:string[]=[];
  const bloom=hero===saber?'sc-saber-1.noble-bloom':'sc-artoria-alt-3.noble-bloom';
  for(let steps=0;steps<28;steps++){
    const r=active.state.abilityRuntime!;
    const d=r.pendingDecision;
    const win=r.responseWindows[0];
    if(d){
      dispatch(active,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
      continue;
    }
    if(!win)break;
    const reply=active.getPlayerView(win.controllerId).legalActions.find(a=>a.type==='resolve_response'&&
      a.cardInstanceId===classSource&&(a.abilityId===bloom||a.abilityId===bloom+'-extra-vp'));
    if(reply){
      expect(win.controllerId).toBe(actor);
      expect(win.event.battleParticipantIds).toContain(rival);
      if(outside) expect(win.event.battleParticipantIds).not.toContain(outside);
      if(!restored){
        active=restoreMatchSession(active.serializeSession(),auth);
        restored=true;
        continue;
      }
      seen.push(reply.abilityId!);
      dispatch(active,actor,{type:'resolve_response',windowId:reply.windowId!,cardInstanceId:classSource,abilityId:reply.abilityId!});
    }else{
      const action=active.getPlayerView(win.controllerId).legalActions.find(a=>a.type==='decline_this_window');
      if(!action)break;
      dispatch(active,win.controllerId,{type:'decline_this_window',windowId:win.id});
    }
  }
  const awards=active.state.abilityRuntime!.events.filter(e=>e.sourceCardId===classSource&&e.resource==='victory_points'&&
    (e.abilityId===bloom||e.abilityId===bloom+'-extra-vp'));
  expect.soft(seen.length).toBe(reward);
  expect(awards.reduce((sum,e)=>sum+Number(e.delta??0),0)).toBe(reward);
});
