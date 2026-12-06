import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadAuthoringJson } from '../packages/rules/src/ability/loader';
import { selectorPlayerIds } from '../packages/rules/src/ability/interpreter';
import { terminalBattleOpponentCount } from '../packages/rules/src/ability/play-alone-defeat-residual';

const archive = JSON.parse(readFileSync('batch3-evidence/robin-source-bound.json', 'utf8'));
const cardList = archive.cards ?? archive.skillCards;
const bow = cardList.find((c: { id: string }) => c.id === 'servant.robin.skill.sc-robin-3');
assert(bow);
const raw = {schemaVersion:'fd-card-authoring-v1', id:'servant.robin', cards:[bow]};
const actual = loadAuthoringJson(raw);
assert(!actual.report.some(x=>x.abilityId==='sc-robin-3.poison'), JSON.stringify(actual.report));
const prospective = structuredClone(raw);
const poison = prospective.cards[0].abilities.find((a:{id:string})=>a.id==='sc-robin-3.poison');
const target = (id:string) => ({id,type:'player',selection:'all',selector:'engaged_opponents_same_battlefield',count:{min:0,max:6}});
poison.targets = [{...target('already_poisoned'),constraints:[{type:'has_player_status', statusId:'poisoned'}]},target('opponents')];
poison.effects = [{type:'apply_defeat_status',targetRef:'already_poisoned'},
  {type:'apply_player_status',targetRef:'opponents',statusId:'poisoned',duration:'until_end_of_next_round'}];
const issues = loadAuthoringJson(prospective).report.filter(x=>x.abilityId==='sc-robin-3.poison');
assert(issues.some(x=>x.reason.includes('has_player_status')), JSON.stringify(issues));
assert(issues.some(x=>x.reason.includes('apply_player_status')), JSON.stringify(issues));
console.log('PASS Robin: stock poison loads; declarative comparison fails specifically at the two documented fields.');

const event = {id:'battle-phase:5:after_battle_ended', type:'after_battle_ended',
  battlePhaseResolutionId:'battle-phase:5',battleOutcomes:[{battlefieldId:'old',
    participantPlayerIds:['p1','p2','p3'],winnerPlayerIds:['p1']}]};
const state = {round:{roundNumber:5,activePhase:'battle'},players:[{id:'p1',locationId:'old',status:'active'},
  {id:'p2',locationId:'old',status:'active'},{id:'p3',locationId:'old',status:'active'},{id:'p4',locationId:'new',status:'active'}],
  abilityRuntime:{pendingBattleTerminalEvent:event}};
type State=Parameters<typeof terminalBattleOpponentCount>[0];
type Event=NonNullable<Parameters<typeof terminalBattleOpponentCount>[2]>;
const s=state as unknown as State;
const e=event as unknown as Event;
assert.equal(terminalBattleOpponentCount(s,'p1',e),2);
state.players[0]!.locationId='new';
assert.equal(terminalBattleOpponentCount(s,'p1',e),undefined);
assert.deepEqual(event.battleOutcomes[0]!.participantPlayerIds,['p1','p2','p3']);
console.log('PASS Cu: the frozen report retains both opponents after moving; the existing count consumer loses the result.');
