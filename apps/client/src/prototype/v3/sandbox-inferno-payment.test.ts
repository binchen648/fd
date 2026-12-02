import {expect,it} from 'vitest';
import {advanceAbilityPhase} from '@fd/rules/ability-interpreter';
import {projectSevenAuthoringSessionFixture} from '../../state/seven-authoring-smoke-fixture';
import {fixture,playPair,activate} from '../../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
it('labels each authoritative deployment option with its exact VP payment',()=>{
 const f=fixture('servant.tomoe.skill.sc-tomoe-2');playPair(f.session,f.playerId,f.sourceId);activate(f.session,f.playerId,f.sourceId,'sc-tomoe-2.inferno-fire');
 advanceAbilityPhase(f.session.state,'advance',2);for(const p of f.session.state.players)delete p.locationId;
 const actor=f.session.state.players.find(p=>p.id!==f.playerId&&p.masterCardId!=='master.kayneth')!;actor.vp=8;f.session.state.round.prioritySeat=actor.seat;
 const projected=projectSevenAuthoringSessionFixture(f.session,actor.id);
 const actions=projected.availableActions.filter(a=>a.backendCommand?.type==='deploy_player'&&a.backendCommand.locationId==='miyama_town');
 expect(actions.length).toBeGreaterThan(1);
 for(const action of actions){const bid=action.backendCommand?.type==='deploy_player'?action.backendCommand.terrainBid:undefined;expect(action.label).toContain(`支付 ${bid} 战果`);}
});
