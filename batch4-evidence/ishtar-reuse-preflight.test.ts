
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime} from '../packages/rules/src/ability/interpreter';
import {matchesLuckName} from '../packages/rules/src/ability/andersen-story';
import {immuneToEffectDefeat} from '../packages/rules/src/ability/effect-defeat';
import {deriveBattleParticipantsFromState,resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
const raw=()=>JSON.parse(readFileSync(new URL('./verified-common-skills/servant.ishtar.json',import.meta.url),'utf8'));
it('does not treat arbitrary Special skills as Luck or grant defeat immunity from the class card',()=>{
 const a=raw(), print=a.cards[0], special={...print,id:'fixture-ishtar-special',cardFace:{...print.cardFace,attributes:['特殊']},abilities:[]};
 const normalLuck={...special,id:'basic.luck'};
 a.cards=[special,normalLuck];
 const pack=loadAuthoringJson(a);
 expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2,3]});s.round.activePhase='battle';
 for(const p of s.players.slice(0,3)) p.locationId='shinto';
 initializeAbilityRuntime(s,pack);
 s.cards=[{instanceId:'x',definitionId:special.id,controllerPlayerId:'p1',ownerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}}];
 s.abilityRuntime!.cardState.x={active:true,faceDown:false};
 expect(matchesLuckName(s,'x',special.id)).toBe(false);
 expect(matchesLuckName(s,'genuine-luck',normalLuck.id)).toBe(true);
 expect(immuneToEffectDefeat(s,'p1','shinto')).toBe(false);
});
it('a player set aside is not a native battlefield participant or eligible to displace the winner',()=>{
 const a=raw(),print=a.cards[0];
 const pack=loadAuthoringJson(a);
 expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.round.activePhase='battle';s.eventPlacements=[];s.currentSituationModifiers=[];
 delete s.players[0]!.locationId;
 s.players[1]!.locationId='shinto';s.players[2]!.locationId='shinto';
 initializeAbilityRuntime(s,pack);
 s.cards=[{instanceId:'x',definitionId:print.id,controllerPlayerId:'p1',ownerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}}];
 s.abilityRuntime!.cardState.x={active:true,faceDown:false,permanentPowerBonus:50};
 expect(deriveBattleParticipantsFromState(s,'shinto').map(p=>p.playerId)).toEqual(['p2','p3']);
 const next=resolveBattlefield(s,{battlefieldId:'shinto',participants:[
   {playerId:'p2',totalPower:10},{playerId:'p3',totalPower:4},
 ]}).nextState;
 expect(next.battleResults[0]!.winnerPlayerIds).toEqual(['p2']);
 expect(next.battleResults[0]!.participantBreakdowns?.map(p=>p.playerId)).not.toContain('p1');
});
