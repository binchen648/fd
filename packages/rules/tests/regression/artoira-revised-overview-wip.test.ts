import {expect,it,vi} from 'vitest';
vi.mock('../../../../data/generated/fd-playtest-v1.content-library.json',async()=>{
 const {compileArtoiraRevisedOverviewWip}=await import('../fixtures/artoira-revised-overview-wip');
 return {default:compileArtoiraRevisedOverviewWip()};
});
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,calculateCardPower} from '../../src/ability/interpreter';
import {projectCurrentPlayerPowerBreakdowns} from '../../src/core/combat-resolver';
import {dispatch,finishOpening,humans,playPair,type Session} from '../acceptance/seven-roster-test-helpers';
import {isClimaxRound} from '../../src/core/rule-overrides';
import {immuneToEffectDefeat} from '../../src/ability/effect-defeat';

const MASTER='master.artoira',OVERVIEW=MASTER+'.skill.s1',OPENING='artoira.revised.opening-luck';
const auth={persistenceSecret:'artoira-revised-wip',persistenceScope:'artoira-revised-wip'};
function create(){
 const g=createMatchSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,offlineReplaySnapshots:'none',seed:17,preserveRosterOrder:true,humanPlayerIds:humans,manualAiSteps:true,eventPoolId:'event-set.midsummer',
  startingMasterIds:['master.artoira','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(g);return g;
}
const restore=(g:Session)=>restoreMatchSession(g.serializeSession(),auth);
const generatedLuck=(g:Session)=>g.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.generatedBy==='p1-'+OVERVIEW&&c.definitionId==='basic.luck')!;
function boundedPlayField(g:Session){
 const s=g.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{currentSituationIsClimax:false,closedLocations:[],cardPlayForbids:[]});
 const p=s.players[0]!;p.mana=16;p.locationId='miyama_town';
 advanceAbilityPhase(s,'action',s.round.roundNumber);s.round.prioritySeat=p.seat;
}
it('adds one canonical physical Luck at native game start, keeps combined membership and signed restore',()=>{
 let g=create();const s=g.state,physical=generatedLuck(g);
 expect(physical).toBeDefined();
 expect(s.abilityRuntime!.pack.cards[physical.definitionId]).toMatchObject({cardType:'basic_attack',cardFace:{cost:0,basePower:4,attributes:['\u7279\u6b8a']}});
 expect(s.cards.filter(c=>c.ownerPlayerId==='p1'&&['deck','hand'].includes(c.zone))).toHaveLength(13);
 const receipts=s.abilityRuntime!.events.filter(e=>e.abilityId===OPENING&&e.type==='visual_card_transition_committed');
 expect(receipts).toHaveLength(1);expect(receipts[0]).toMatchObject({playerId:'p1',sourceCardId:'p1-'+OVERVIEW,cardInstanceId:physical.instanceId,visibility:'p1',fromZone:'outside_game',toZone:'deck'});
 expect(g.getPlayerView('p2').cards.some(c=>c.instanceId===physical.instanceId)).toBe(false);
 g=restore(g);expect(generatedLuck(g).instanceId).toBe(physical.instanceId);
 expect(g.state.abilityRuntime!.events.filter(e=>e.abilityId===OPENING&&e.type==='visual_card_transition_committed')).toHaveLength(1);
 g.state.abilityRuntime!.events.push(structuredClone(receipts[0]!));expect(()=>restore(g)).toThrow();
},15000);
it('native generated Luck uses common basic attack +1, while the printed face remains 4; climax adds +4 total only while source valid',()=>{
 let g=create();boundedPlayField(g);const s=g.state,luck=generatedLuck(g),source=s.cards.find(c=>c.instanceId==='p1-'+OVERVIEW)!;
 // Bound the actual hand only, without generating or forging a play/activation proof.
 if(luck.zone==='deck'){luck.zone='hand';luck.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 dispatch(g,'p1',{type:'skip_normal_move'});playPair(g,'p1',luck.instanceId);
 expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===luck.instanceId&&f.playerId==='p1')).toBe(true);
 expect(calculateCardPower(s,luck.instanceId,0).value).toBe(5);
 expect(s.abilityRuntime!.pack.cards[luck.definitionId]?.cardFace.basePower).toBe(4);
 const before=projectCurrentPlayerPowerBreakdowns(s,['p1']).p1!;
 expect(isClimaxRound(s)).toBe(false);
 s.currentSituationCardId='situation.fate_night';s.modeState!.currentSituationIsClimax=true;
 const after=projectCurrentPlayerPowerBreakdowns(s,['p1']).p1!;
 expect(isClimaxRound(s)).toBe(true);expect(after.effectivePower-before.effectivePower).toBe(4);
 expect(after.modifiers.some(m=>m.value===4&&m.label.includes('artoira'))).toBe(true);
 // A cloned invalid physical source cannot continue to grant current benefits.
 const detached=structuredClone(s);detached.cards.find(c=>c.instanceId===source.instanceId)!.zone='removed_from_game';
 expect(calculateCardPower(detached,luck.instanceId,0).value).toBe(4);
 expect(projectCurrentPlayerPowerBreakdowns(detached,['p1']).p1!.effectivePower).toBeLessThan(after.effectivePower);
 advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=s.players[0]!.seat;
 dispatch(g,'p1',{type:'activate_ability',cardInstanceId:luck.instanceId,abilityId:'basic.luck.immune-to-defeat'});
 expect(immuneToEffectDefeat(s,'p1','miyama_town')).toBe(true);
},15000);
