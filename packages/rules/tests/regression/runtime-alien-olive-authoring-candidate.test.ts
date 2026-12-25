import { expect, it } from 'vitest';
import { loadAuthoringJson } from '../../src/ability/loader';
import { MatchSession } from '../../src/match-session';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { oliveBranchSource } from '../../src/ability/olga-olive-branch';
import { finishOpening, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

it('keeps the authenticated Olive Branch consistent with formal play and grants it once by real Shakespeare', async()=>{
  const {default:archive}=await import('../../../../data/authoring/sideboards/olive-branch.candidate.json');
  const master=archive.id;
  const id=master+'.skill.ascension';
  const authored=loadAuthoringJson(archive);
  expect(authored.report).toEqual([]);
  const definition=authored.cards[id];
  expect(definition).toMatchObject({name:'橄榄枝',cardType:'master_skill',ascensionSkill:true,mode:'automatic',initialPlacement:'outside_game'});
  const shakespeare='servant.shakespeare';
  const session=new MatchSession({seed:17,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:[master,...referenceSevenMasters.filter(m=>m!==master)],
    startingServantIds:[shakespeare,...referenceSevenServants.slice(0,6)]});
  finishOpening(session);
  const state=session.state, player=state.players[0]!, runtime=state.abilityRuntime!;
  expect(runtime.pack.cards[id]).toMatchObject({ ownerId: master, name: definition?.name, cardType: definition?.cardType });
  expect(oliveBranchSource(state,player.id)).toBeUndefined();
  const source=state.cards.find(card=>card.ownerPlayerId===player.id&&
    card.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  expect(source).toBeDefined();
  advanceAbilityPhase(state,'action',3);
  state.round.prioritySeat=player.seat;
  player.locationId='miyama_town';
  const command={type:'activate_ability' as const,cardInstanceId:source.instanceId,abilityId:'sc-shakespeare-2.role-reversal'};
  expect(session.dispatchPlayerAction(player.id,command).ok).toBe(true);
  expect(oliveBranchSource(state,player.id)).toMatchObject({generatedBy:source.instanceId,zone:'skill'});
  expect(session.dispatchPlayerAction(player.id,command).ok).toBe(false);
  expect(state.cards.filter(card=>card.definitionId===id)).toHaveLength(1);
  const granted='master-ascension:'+player.id+':'+id;
  for(const viewer of [player.id,state.players.find(p=>p.id!==player.id)!.id,'spectator:olive-fixture'])
    expect(session.getClientProjection(viewer).view.cards.some(c=>c.instanceId===granted&&c.definitionId===id)).toBe(true);
});
