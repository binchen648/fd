import { expect,it } from 'vitest';
import {createMatchSession} from '../src/match-session';
import {advanceAbilityPhase} from '../src/ability/interpreter';
import {listEventRuleCandidates,moveEventRuleCandidates} from '../src/ability/event-rule';
import {WITCH_RANK_EVENT,witchRankTerrain} from '../src/ability/event-witch-rank';
import {deriveBattleParticipantsFromState} from '../src/core/combat-resolver';

it('a Moon-merged battle with one player at each site pays both real participants',()=>{
 const game=createMatchSession({seed:73});
 const s=game.state;
 for(let i=0;i<12;i++){
  const r=s.abilityRuntime!;
  const d=r.pendingDecision,w=r.responseWindows[0];if(!d&&!w)break;
  const result=d?game.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):game.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 }
 const r=s.abilityRuntime!;
 expect(r.pendingDecision).toBeUndefined();
 expect(r.responseWindows).toHaveLength(0);
 for(const p of s.players) {p.mana=4; p.vp=p.seat<=2?0:10; p.locationId=p.seat===1?'shinto':p.seat===2?'moon_holy_grail':'magic_workshop';}
 s.locationConfig.enabledLocationIds.push('moon_holy_grail');
 s.currentSituationModifiers=[];
 s.eventPlacements=[];
 Object.assign(s.modeState!,{closedLocations:[],moonMerge:{round:s.round.roundNumber,other:'shinto',source:'review-fixture'}});
 s.eventDeck.unshift(WITCH_RANK_EVENT);
 const source=listEventRuleCandidates(s,r.pack,['event_deck']).find(c=>c.eventCardId===WITCH_RANK_EVENT)!;
 moveEventRuleCandidates(s,r.pack,[source.token],'event_battlefield',{locationId:'shinto',visibility:'hidden_until_trigger'});
 expect(deriveBattleParticipantsFromState(s,'shinto').map(p=>p.playerId)).toEqual(['p1']);
 expect(deriveBattleParticipantsFromState(s,'moon_holy_grail').map(p=>p.playerId)).toEqual(['p2']);
 advanceAbilityPhase(s,'battle');
 expect({visible:s.eventPlacements[0]?.visibility.scope,mana:s.players.slice(0,2).map(p=>p.mana)})
    .toEqual({visible:'public',mana:[7,7]});
 expect(witchRankTerrain(s,'shinto','p1')).toBe(3);
 expect(witchRankTerrain(s,'shinto','p2')).toBe(3);
 expect(witchRankTerrain(s,'shinto','p3')).toBe(0);
});
