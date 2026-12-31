import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase,initializeActionTurns } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { finishOpening,humans,dispatch,playPair } from '../acceptance/seven-roster-test-helpers';
import { targetNativeLateServant } from '../acceptance/late-servant-seed';
import { clean } from './roche-draw-test-helpers';
import { readPhysicalEventDeck,writePhysicalEventDeck } from '../../src/ability/borrowed-event-identity';
import { validLionKingRemovalHistory,validLionKingBlessingHistory,LIONKING_NP } from '../../src/ability/lionking-removal-history';
import { situationById } from '../../src/core/match-situations';
import { getEventPrintedReward } from '../../src/ability/event-printed-reward';
const auth={persistenceSecret:'lionking-book-history',persistenceScope:'lionking-book-history'};
function boundedAction(r:ReturnType<typeof createMatchSession>,round:number){
 const s=r.state;advanceAbilityPhase(s,'action',round);s.round.prioritySeat=1;s.round.startingSeat=1;
 s.currentSituationModifiers=[];
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.vp=p.id==='p2'?35:13;p.locationId='magic_workshop';}
 s.players[0]!.locationId='miyama_town';s.players[0]!.mana=20;if(round===7)s.players[0]!.commandSpells=1;
 initializeActionTurns(s);
}
function settle(r:ReturnType<typeof createMatchSession>){
 const s=r.state;Object.assign(s.round,{activePhase:'battle',startingSeat:1,prioritySeat:7});
 for(const p of s.players)p.locationId='magic_workshop';
 expect(r.passPriority('p7').ok).toBe(true);expect(r.state.round.activePhase).toBe('round_end');
}
it('Book actual replacement enrolls Lion King slots and allows paid Rhongomyniad to physically retire a real event with strict signed history',()=>{
 let r=targetNativeLateServant('servant.lionking',77,seed=>{
  const room=createMatchSession({...auth,seed,preserveRosterOrder:true,humanPlayerIds:humans,randomizeInitialSeats:false,
   startingMasterIds:['master.shinji','master.sakura','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
  finishOpening(room);boundedAction(room,7);dispatch(room,'p1',{type:'activate_ability',cardInstanceId:'p1-master.shinji.command-spell',abilityId:'command-spell.gain-mana'});return room;
 },settle);
 expect(r.state.players[0]!.servantCardId).toBe('servant.lionking');
 const source=r.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===LIONKING_NP)!;expect(source.instanceId).toMatch(/^servant-replace-skill-[1-9][0-9]*$/);
 r=restoreMatchSession(r.serializeSession(),auth);const s=r.state;
 const deck=readPhysicalEventDeck(s),pack=s.abilityRuntime!.pack;
 const index=deck.findIndex(row=>getEventPrintedReward(pack,row.eventCardId).kind==='fixed'&&!pack.eventCatalog?.[row.eventCardId]?.returnsToEventDeck&&!pack.eventCatalog?.[row.eventCardId]?.forbiddenAttributes?.length);
 expect(index).toBeGreaterThanOrEqual(0);const draw=deck[index]!;writePhysicalEventDeck(s,[draw,...deck.filter((_,i)=>i!==index)]);
 const situations=s.situationDeck!,at=situations.findIndex(id=>{const d=situationById.get(id);return d&&!d.extraEvents?.length&&!d.closedLocations?.length&&!d.forbidAttributes?.length;});
 expect(at).toBeGreaterThanOrEqual(0);s.situationDeck=[situations[at]!,...situations.filter((_,i)=>i!==at)];
 expect((r as unknown as {startNextRound():boolean}).startNextRound()).toBe(true);
 for(let i=0;i<16&&s.round.activePhase==='round_start';i++){clean(r);r.advanceToNextDecision();}clean(r);
 expect(s.eventPlacements.some(e=>e.eventCardId===draw.eventCardId&&e.locationId==='miyama_town')).toBe(true);
 advanceAbilityPhase(s,'advance',8);s.round.prioritySeat=s.players[0]!.seat;
 const blessing=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.lionking.skill.sc-lionking-1')!;
 dispatch(r,'p1',{type:'activate_ability',cardInstanceId:blessing.instanceId,abilityId:'sc-lionking-1.blessing-of-world-end'});
 expect(validLionKingBlessingHistory(s)).toBe(true);
 boundedAction(r,8);s.players[1]!.locationId='miyama_town';dispatch(r,'p1',{type:'skip_normal_move'});
 playPair(r,'p1',source.instanceId);clean(r);
 s.round.activePhase='battle';(r as unknown as {resolveBattlePhase():void}).resolveBattlePhase();clean(r);
 expect(s.eventOutsideGame).toContain(draw.eventCardId);
 r=restoreMatchSession(r.serializeSession(),auth);expect(validLionKingRemovalHistory(r.state)).toBe(true);expect(validLionKingBlessingHistory(r.state)).toBe(true);
 const receipt=r.state.abilityRuntime!.events.find(e=>e.type==='servant_replaced'&&e.details?.servantDefinitionId==='servant.lionking')!;
 expect(receipt.roundNumber).toBe(7);expect(JSON.parse(receipt.details!.skillInstances!)[2]).toEqual([source.instanceId,LIONKING_NP]);
 const slots=JSON.parse(receipt.details!.skillInstances!);slots[2][0]='servant-replace-skill-999999';receipt.details!.skillInstances=JSON.stringify(slots);
 expect(validLionKingRemovalHistory(r.state)).toBe(false);
});
