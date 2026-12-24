import { expect,it } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/index';
import { active, activate, choose, createPostOpeningSession, dispatch, humans, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const role='servant.ushiwakamaru';
const exchange='sc-ushiwakamaru-1.exchange', castle='sc-ushiwakamaru-2.castle', replay='sc-ushiwakamaru-2.replay';
function setup() {
  const m=createPostOpeningSession({seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true,
    startingServantIds:[role,'servant.mordred','servant.billy',...referenceSevenServants.slice(3)]});
  const s=m.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.round,{activePhase:'action',prioritySeat:1});
  for(const p of s.players){p.locationId=p.id==='p1'?'shinto':p.id==='p2'?'miyama_town':p.id==='p3'?'recon':'magic_workshop';p.mana=12;}
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  const ships=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===role+'.skill.sc-ushiwakamaru-1')!;
  const ice=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===role+'.skill.sc-ushiwakamaru-2')!;
  initializeActionTurns(s); dispatch(m,'p1',{type:'skip_normal_move'});
  // Bounded Gate B checkpoint: ice is already played via an earlier effect. Definitions and entities remain formal.
  active(m,ice.instanceId);
  dispatch(m,'p1',{type:'stage_attack_card',cardInstanceId:ships.instanceId,faceDown:false});
  const other=m.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown)!;
  expect(other).toBeDefined();dispatch(m,'p1',other);dispatch(m,'p1',{type:'confirm_staged_attack'});
  return {m,s,ships,ice};
}
import { assignDeploymentTerrain, terrainIndexes, retainTerrainBase, retainedTerrainValue } from '../../src/ability/terrain-state';
import { currentDeploymentBonus } from '../../src/core/terrain-advantage';
import { installRulerSealMovementLock } from '../../src/core/rule-overrides';
it('Eight Ships exchanges exact terrain positions within the same battlefield (formal +1/+3)',()=>{
  const {m,s,ships}=setup();
  const field=s.map.locations.find(l=>l.terrainBonuses?.includes(1)&&l.terrainBonuses.includes(3))!;
  expect(field,'formal board field with +1/+3').toBeDefined();
  s.players[0]!.locationId=field.id;s.players[1]!.locationId=field.id;
  // Use ordinary assignment gate to establish the two existing physical terrain slots.
  const low=field.terrainBonuses!.indexOf(1), high=field.terrainBonuses!.indexOf(3);
  expect(assignDeploymentTerrain(s,'p1',field.id,[low])).toBe(low);
  expect(assignDeploymentTerrain(s,'p2',field.id,[high])).toBe(high);
  expect(terrainIndexes(s,'p1',field.id)).toEqual([low]);
  expect(terrainIndexes(s,'p2',field.id)).toEqual([high]);
  console.info('terrain before',field.id,field.terrainBonuses,terrainIndexes(s,'p1',field.id),terrainIndexes(s,'p2',field.id),currentDeploymentBonus(s,'p1'),currentDeploymentBonus(s,'p2'));
  const moveCount=s.abilityRuntime!.movementDistanceThisRound.p1??0;
  activate(m,'p1',ships.instanceId,exchange);choose(m,'p1',['p2']);
  console.info('terrain after',terrainIndexes(s,'p1',field.id),terrainIndexes(s,'p2',field.id),currentDeploymentBonus(s,'p1'),currentDeploymentBonus(s,'p2'));
  expect(terrainIndexes(s,'p1',field.id)).toEqual([high]);
  expect(terrainIndexes(s,'p2',field.id)).toEqual([low]);
  expect(s.abilityRuntime!.movementDistanceThisRound.p1??0).toBe(moveCount);
});
it('Eight Ships preserves the exchanged exact site slots across different battlefields',()=>{
  const {m,s,ships}=setup();
  expect(assignDeploymentTerrain(s,'p1','shinto',[0])).toBe(0);
  expect(assignDeploymentTerrain(s,'p2','miyama_town',[1])).toBe(1);
  activate(m,'p1',ships.instanceId,exchange);choose(m,'p1',['p2']);
  expect(s.players[0]!.locationId).toBe('miyama_town');
  expect(s.players[1]!.locationId).toBe('shinto');
  console.info('different terrain after',terrainIndexes(s,'p1','miyama_town'),terrainIndexes(s,'p2','shinto'));
  expect(terrainIndexes(s,'p1','miyama_town')).toEqual([1]);
  expect(terrainIndexes(s,'p2','shinto')).toEqual([0]);
});

it('Eight Ships swaps an occupied slot with an ordinary unclaimed position without inventing a slot',()=>{
  const {m,s,ships}=setup();
  const field='miyama_town';
  s.players[0]!.locationId=field;s.players[1]!.locationId=field;
  expect(assignDeploymentTerrain(s,'p2',field,[0])).toBe(0);
  activate(m,'p1',ships.instanceId,exchange);choose(m,'p1',['p2']);
  expect(terrainIndexes(s,'p1',field)).toEqual([0]);
  expect(terrainIndexes(s,'p2',field)).toEqual([]);
});
it.each(['p1','p2'])('Eight Ships cannot transfer either body position if %s is movement-locked',locked=>{
  const {m,s,ships}=setup();
  expect(assignDeploymentTerrain(s,'p1','shinto',[0])).toBe(0);
  expect(assignDeploymentTerrain(s,'p2','miyama_town',[1])).toBe(1);
  installRulerSealMovementLock(s,locked);
  const before=structuredClone(s.modeState!.terrainAssignments);
  activate(m,'p1',ships.instanceId,exchange);choose(m,'p1',['p2']);
  expect(s.players[0]!.locationId).toBe('shinto');expect(s.players[1]!.locationId).toBe('miyama_town');
  expect(s.modeState!.terrainAssignments).toEqual(before);
});
it('personal retained terrain does not transfer to the other body in a same-site exchange',()=>{
  const {m,s,ships}=setup();
  const field='miyama_town';
  s.players[0]!.locationId=field;s.players[1]!.locationId=field;
  expect(assignDeploymentTerrain(s,'p1',field,[1])).toBe(1);
  expect(assignDeploymentTerrain(s,'p2',field,[0])).toBe(0);
  retainTerrainBase(s,'p1',field,7);
  activate(m,'p1',ships.instanceId,exchange);choose(m,'p1',['p2']);
  expect(terrainIndexes(s,'p1',field)).toEqual([0]);
  expect(terrainIndexes(s,'p2',field)).toEqual([1]);
  expect(retainedTerrainValue(s,'p1',field)).toBe(7);
  expect(retainedTerrainValue(s,'p2',field)).toBeUndefined();
});
it('does not redistribute a special dual-body-slot position pending a rule on one-to-two swaps',()=>{
  const {m,s,ships}=setup();
  // Bounded checkpoint using production two-slot terrain representation as created by Bellerophon.
  s.modeState!.terrainAssignments={shinto:['p1'],miyama_town:['p2','p2']};
  const before=structuredClone(s.modeState!.terrainAssignments);
  activate(m,'p1',ships.instanceId,exchange);choose(m,'p1',['p2']);
  expect(s.players[0]!.locationId).toBe('shinto');expect(s.players[1]!.locationId).toBe('miyama_town');
  expect(s.modeState!.terrainAssignments).toEqual(before);
});

it('Eight Ships swaps complete positions with two different players via the existing Castle replay, not a third ordinary use',()=>{
  const {m,s,ships,ice}=setup();
  s.players[2]!.locationId='shinto';
  expect(assignDeploymentTerrain(s,'p1','shinto',[0])).toBe(0);
  expect(assignDeploymentTerrain(s,'p2','miyama_town',[1])).toBe(1);
  expect(assignDeploymentTerrain(s,'p3','shinto',[1])).toBe(1);
  activate(m,'p1',ships.instanceId,exchange);choose(m,'p1',['p2']);
  expect(terrainIndexes(s,'p1','miyama_town')).toEqual([1]);
  expect(terrainIndexes(s,'p2','shinto')).toEqual([0]);
  expect(terrainIndexes(s,'p3','shinto')).toEqual([1]);
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
  activate(m,'p1',ice.instanceId,castle);
  expect(m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:ships.instanceId,abilityId:exchange}).ok).toBe(false);
  activate(m,'p1',ice.instanceId,replay);
  // Use authoritative legal action: separate Castle pending-decision projection bug is not fixed here.
  const offer=m.getPlayerView('p1').legalActions.find(a=>a.type==='choose_target')!;
  const key=JSON.stringify([ships.instanceId,exchange]);
  expect(offer.candidates).toContain(key);
  dispatch(m,'p1',{type:'choose_target',decisionId:offer.decisionId,selectedIds:[key]});
  choose(m,'p1',['p3']);
  expect(terrainIndexes(s,'p1','shinto')).toEqual([1]);
  expect(terrainIndexes(s,'p2','shinto')).toEqual([0]);
  expect(terrainIndexes(s,'p3','miyama_town')).toEqual([1]);
  for(const viewer of ['p1','p2','spectator:probe']){
    const board=m.projectToClientState(viewer).view.boardLocations!;
    expect(board.shinto?.terrain?.map(slot=>slot.occupantId)).toEqual(['p2','p1']);
    expect(board.miyama_town?.terrain?.[1]?.occupantId).toBe('p3');
  }
  expect(m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:ships.instanceId,abilityId:exchange}).ok).toBe(false);
  expect(m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:ice.instanceId,abilityId:replay}).ok).toBe(false);
});
