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
