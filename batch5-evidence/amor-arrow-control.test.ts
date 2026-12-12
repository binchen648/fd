import {MatchSession} from '../packages/rules/src/match-session';
import {restoreTrustedAuthoringFixtureSession} from '../packages/rules/tests/trusted-authoring-fixture';
import {initializeActionTurns} from '../packages/rules/src/ability/interpreter';
import {expect,it} from 'vitest';
import {arrowScene} from './amor-arrow-scene';
it('without Golden Arrow the ordinary seal offers one branch and two locations; only the actual recipient is recorded',()=>{
 const {s,choose,history}=arrowScene(false);initializeActionTurns(s);const session=new MatchSession({humanPlayerIds:['p1','p2','p3','p4']});session.state=s;
 expect(()=>restoreTrustedAuthoringFixtureSession(session.serializeSession()),'initial inactive Arrow').not.toThrow();
 expect(choose('move','lock_movement').ok).toBe(false);
 expect(choose('move').ok).toBe(true);expect(choose('p2').ok).toBe(true);
 expect(s.abilityRuntime!.pendingDecision?.candidates).toEqual(expect.arrayContaining(['shinto','miyama_town']));
 expect(choose('shinto').ok).toBe(true);
 expect(s.players[1]!.locationId).toBe('shinto');expect(history('p2')).toBe(s.round.roundNumber);
 expect(history('p3')).toBeUndefined();
 expect(s.abilityRuntime!.rulerSealBindings.filter(b=>b.spent)).toHaveLength(1);
});

it('climax ordinary seal offers only an open destination, including after restore',()=>{
 const {s,choose}=arrowScene(false);
 s.round.roundNumber=10;
 initializeActionTurns(s);
 s.modeState={...s.modeState,closedLocations:['shinto','recon']};
 expect(choose('move').ok).toBe(true);
 expect(choose('p2').ok).toBe(true);
 const move=s.abilityRuntime!.pendingDecision!;
 expect(move.candidates).toEqual(['miyama_town']);
 const session=new MatchSession({humanPlayerIds:['p1','p2','p3','p4']}); session.state=s;
 const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession());
 expect(restored.getPlayerView('p1').pendingDecision?.candidates).toEqual(['miyama_town']);
 expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:move.id,selectedIds:['shinto']}).ok).toBe(false);
 expect(restored.state.players[1]!.locationId).toBe('recon');
 expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:move.id,selectedIds:['miyama_town']}).ok).toBe(true);
 expect(restored.state.players[1]!.locationId).toBe('miyama_town');
});
it('ordinary seal cannot spend the move branch when none of its destinations is legal',()=>{
 const {s,choose}=arrowScene(false);
 s.round.roundNumber=11;
 s.modeState={...s.modeState,closedLocations:['shinto','recon']};
 s.players[1]!.locationId='miyama_town';s.players[2]!.locationId='miyama_town';
 expect(choose('move').ok).toBe(false);
 expect(s.abilityRuntime!.rulerSealBindings.every(b=>!b.spent)).toBe(true);
});
