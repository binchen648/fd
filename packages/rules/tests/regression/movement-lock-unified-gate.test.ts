import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { initializeActionTurns } from '../../src/ability/interpreter';
import { assignDeploymentTerrain, terrainIndexes } from '../../src/ability/terrain-state';
import {
  createPostOpeningSession,
  dispatch,
  humans,
  playPair,
} from '../acceptance/seven-roster-test-helpers';

const FIXED_SEVEN_MASTERS = [
  'master.kayneth',
  'master.shinji',
  'master.kiritsugu',
  'master.maiya',
  'master.gatou',
  'master.irisviel',
  'master.olga-marie',
];
const JAGUAR_OZY_SERVANTS = [
  'servant.jaguarman',
  'servant.ozymandias',
  'servant.astolfo',
  'servant.sasaki',
  'servant.artoriac',
  'servant.drake',
  'servant.achilles',
];
const HASSAN_OZY_SERVANTS = [
  'servant.hassanhf',
  'servant.ozymandias',
  'servant.astolfo',
  'servant.sasaki',
  'servant.artoriac',
  'servant.drake',
  'servant.achilles',
];

const PERSISTENCE_SECRET = 'movement-lock-unified-gate';
const PERSISTENCE_SCOPE = 'movement-lock-unified-gate';
const CLAW_DEF = 'servant.jaguarman.skill.sc-jaguarman-3';
const CLAW_PULL = 'sc-jaguarman-3.pull';
const TEMPLE_DEF = 'servant.ozymandias.skill.sc-ozymandias-1';
const TEMPLE_PLACE = `${TEMPLE_DEF}.place-temple`;
const HASSAN_RECON_DEF = 'servant.hassanhf.skill.sc-hassanhf-2';
const HASSAN_RECON = 'sc-hassanhf-2.recon';

function setupJaguarOzyRoom(options: { ozyStaysAtTemple: boolean; kitsyLand?: boolean }) {
  const m = createPostOpeningSession({
    persistenceSecret: PERSISTENCE_SECRET,
    persistenceScope: PERSISTENCE_SCOPE,
    seed: 20261229,
    preserveRosterOrder: true,
    humanPlayerIds: humans,
    startingMasterIds: FIXED_SEVEN_MASTERS,
    startingServantIds: JAGUAR_OZY_SERVANTS,
  });
  const s = m.state;
  Object.assign(s.round, { roundNumber: 3, activePhase: 'action', prioritySeat: 2, startingSeat: 2 });
  s.eventPlacements = options.kitsyLand
    ? [{
        eventCardId: 'event.witch_on_the_holy_night.kitsy_land',
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: 'kitsy-land-pull-guard',
      }]
    : [];
  s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], currentSituationIsClimax: false, terrainAssignments: {} });

  // P1 (Jaguar Man) & P2 (Ozymandias) at miyama_town; P3 alone (unengaged) at adjacent shinto; others at magic_workshop.
  for (const p of s.players) {
    p.mana = 20;
    p.vp = 10;
    p.locationId = p.id === 'p1' || p.id === 'p2' ? 'miyama_town' : p.id === 'p3' ? 'shinto' : 'magic_workshop';
  }
  initializeActionTurns(s);

  if (!options.kitsyLand) {
    const temple = s.cards.find(c => c.ownerPlayerId === 'p2' && c.definitionId === TEMPLE_DEF)!;
    expect(temple).toBeDefined();
    dispatch(m, 'p2', { type: 'activate_ability', cardInstanceId: temple.instanceId, abilityId: TEMPLE_PLACE });
    expect(s.abilityRuntime!.cardState[temple.instanceId]?.boardLocationId).toBe('miyama_town');
    if (!options.ozyStaysAtTemple) {
      // Ozymandias leaves the Temple location: movement lock no longer applies.
      s.players.find(p => p.id === 'p2')!.locationId = 'magic_workshop';
    }
  }

  s.round.prioritySeat = 1;
  const claw = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === CLAW_DEF)!;
  expect(claw).toBeDefined();
  dispatch(m, 'p1', { type: 'skip_normal_move' });
  playPair(m, 'p1', claw.instanceId);
  expect(s.cards.find(c => c.instanceId === claw.instanceId)?.zone).toBe('attack_area');
  return { m, clawId: claw.instanceId };
}

describe('Unified movement-lock gate (Ramesses Temple, Kitsy Land, and co-sourced movement checks)', () => {
  it('blocks Jaguar Man S3 from pulling a third-party opponent into Ramesses Temple while Ozymandias is there', () => {
    const { m, clawId } = setupJaguarOzyRoom({ ozyStaysAtTemple: true });
    dispatch(m, 'p1', { type: 'activate_ability', cardInstanceId: clawId, abilityId: CLAW_PULL });
    const d = m.state.abilityRuntime!.pendingDecision;
    // P3 must not be offered as a pullable candidate while Ozymandias stands at Ramesses Temple.
    expect(d?.candidates ?? []).not.toContain('p3');
    expect(m.state.players.find(p => p.id === 'p3')?.locationId).toBe('shinto');
  });

  it('allows Jaguar Man S3 to pull P3 into Ramesses Temple once Ozymandias has left the Temple location', () => {
    const { m, clawId } = setupJaguarOzyRoom({ ozyStaysAtTemple: false });
    dispatch(m, 'p1', { type: 'activate_ability', cardInstanceId: clawId, abilityId: CLAW_PULL });
    const d = m.state.abilityRuntime!.pendingDecision!;
    expect(d).toBeDefined();
    expect(d.candidates).toContain('p3');
    dispatch(m, 'p1', { type: 'choose_target', decisionId: d.id, selectedIds: ['p3'] });
    expect(m.state.players.find(p => p.id === 'p3')?.locationId).toBe('miyama_town');
  });

  it('blocks Jaguar Man S3 from pulling an opponent into a Kitsy Land movement-locked battlefield', () => {
    const { m, clawId } = setupJaguarOzyRoom({ ozyStaysAtTemple: false, kitsyLand: true });
    dispatch(m, 'p1', { type: 'activate_ability', cardInstanceId: clawId, abilityId: CLAW_PULL });
    const d = m.state.abilityRuntime!.pendingDecision;
    expect(d?.candidates ?? []).not.toContain('p3');
    expect(m.state.players.find(p => p.id === 'p3')?.locationId).toBe('shinto');
  });

  it('blocks Hassan of Hundred Faces S2 recon exit when trapped at Ramesses Temple with Ozymandias', () => {
    const m = createPostOpeningSession({
      persistenceSecret: PERSISTENCE_SECRET,
      persistenceScope: PERSISTENCE_SCOPE,
      seed: 20261230,
      preserveRosterOrder: true,
      humanPlayerIds: humans,
      startingMasterIds: FIXED_SEVEN_MASTERS,
      startingServantIds: HASSAN_OZY_SERVANTS,
    });
    const s = m.state;
    Object.assign(s.round, { roundNumber: 3, activePhase: 'action', prioritySeat: 2, startingSeat: 2 });
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], currentSituationIsClimax: false, terrainAssignments: {} });
    for (const p of s.players) {
      p.mana = 20;
      p.locationId = p.id === 'p1' || p.id === 'p2' ? 'miyama_town' : 'magic_workshop';
    }
    initializeActionTurns(s);
    const temple = s.cards.find(c => c.ownerPlayerId === 'p2' && c.definitionId === TEMPLE_DEF)!;
    dispatch(m, 'p2', { type: 'activate_ability', cardInstanceId: temple.instanceId, abilityId: TEMPLE_PLACE });

    const hassanCard = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === HASSAN_RECON_DEF)!;
    expect(hassanCard).toBeDefined();
    hassanCard.zone = 'attack_area';
    hassanCard.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[hassanCard.instanceId] = { active: true, faceDown: false, playedRound: 3 };
    s.round.activePhase = 'combat';
    s.round.prioritySeat = 1;

    const reconAction = m.getPlayerView('p1').legalActions.find(
      a => a.type === 'activate_ability' && a.cardInstanceId === hassanCard.instanceId && a.abilityId === HASSAN_RECON,
    );
    expect(reconAction).toBeUndefined();
  });

  it('static guard: isMovementEdgeForbidden enforces lockedBattlefieldIdsForMovement and co-sourced movement entries use it', () => {
    const src = readFileSync(resolve(__dirname, '../../src/ability/interpreter.ts'), 'utf8');
    const edgeFnMatch = src.match(/function isMovementEdgeForbidden\([\s\S]*?\n\}/);
    expect(edgeFnMatch, 'isMovementEdgeForbidden must exist in interpreter.ts').toBeTruthy();
    expect(
      edgeFnMatch![0],
      '位置：packages/rules/src/ability/interpreter.ts / isMovementEdgeForbidden\n原因：漏查 lockedBattlefieldIdsForMovement 会导致拉人与效果移动绕过大神殿、Kitsy Land 等移动锁\n替代：在 isMovementEdgeForbidden 内统一拦截 lockedBattlefieldIdsForMovement(s, playerId)',
    ).toContain('lockedBattlefieldIdsForMovement(s, playerId)');

    for (const [label, pattern] of [
      ['canMoveEncounteredOpponent', /function canMoveEncounteredOpponent\([\s\S]*?\n\}/],
      ["case 'exchange_if_higher_current_power'", /case 'exchange_if_higher_current_power':(?:(?!\n    case |\n    default:)[\s\S])*?if\(plan\.kind!=='exchange'\) (?:\{)/],
      ["case 'move_player'", /case 'move_player':(?:(?!\n    case |\n    default:)[\s\S])*?reject\('movement_locked', 'An event or card modifier forbids movement along this edge'\);/],
    ] as const) {
      const block = src.match(pattern)?.[0] ?? '';
      expect(
        block,
        `位置：packages/rules/src/ability/interpreter.ts / ${label}\n原因：仅检查 movementLockAt 会绕过大神殿、Kitsy Land 及边移动禁令\n替代：同步通过共享入口 isMovementEdgeForbidden(s, playerId, from, to) 校验`,
      ).toContain('isMovementEdgeForbidden(');
    }
  });
});

describe('Native movement consumers share the #998 battlefield lock',()=>{
  function setup(role:string, from:'miyama_town'|'shinto'|'magic_workshop', lock:'temple'|'kitsy'|'released'){
    const m=role==='servant.artoriac'
      ?createPostOpeningSession({seed:20261229,preserveRosterOrder:true,humanPlayerIds:humans,
        startingMasterIds:FIXED_SEVEN_MASTERS,
        startingServantIds:['servant.artoriac','servant.ozymandias','servant.astolfo','servant.sasaki',
          'servant.mordred','servant.drake','servant.achilles']})
      :createPostOpeningSession({seed:20261229,preserveRosterOrder:true,humanPlayerIds:humans,
        startingMasterIds:FIXED_SEVEN_MASTERS,
        startingServantIds:['servant.ushiwakamaru','servant.ozymandias','servant.astolfo','servant.sasaki',
          'servant.mordred','servant.drake','servant.achilles']});
    const s=m.state;
    Object.assign(s.round,{roundNumber:3,activePhase:'action',prioritySeat:2,startingSeat:2});
    s.eventPlacements=lock==='kitsy'?[{eventCardId:'event.witch_on_the_holy_night.kitsy_land',locationId:'miyama_town',
      visibility:{scope:'public'},ruleInstanceId:'native-path-kitsy'}]:[];
    s.currentSituationModifiers=[];
    Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],currentSituationIsClimax:false,terrainAssignments:{}});
    for(const p of s.players){
      p.mana=20;p.vp=10;
      p.locationId=p.id==='p1'?from:['p2','p3'].includes(p.id)?'miyama_town': 'magic_workshop';
    }
    initializeActionTurns(s);
    if(lock!=='kitsy'){
      const temple=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId===TEMPLE_DEF)!;
      dispatch(m,'p2',{type:'activate_ability',cardInstanceId:temple.instanceId,abilityId:TEMPLE_PLACE});
      expect(s.abilityRuntime!.cardState[temple.instanceId]?.boardLocationId).toBe('miyama_town');
      if(lock==='released')s.players.find(p=>p.id==='p2')!.locationId='shinto';
    }
    s.round.prioritySeat=1;
    dispatch(m,'p1',{type:'skip_normal_move'});
    const def=role==='servant.artoriac'?role+'.skill.sc-artoriac-4':role+'.skill.sc-ushiwakamaru-1';
    const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===def)!;
    expect(source).toBeDefined();
    // Bounded checkpoint: native Pilgrim's Call has already been drawn into hand.
    // Preserve the physical entity and printed production definition; use real staging/confirm below.
    if(role==='servant.artoriac'){
      source.zone='hand';source.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    }
    playPair(m,'p1',source.instanceId);
    return {m,s,source};
  }

  it.each(['temple','kitsy','released'] as const)('Caster S4 two-arrow path through Miyama: %s',lock=>{
    const {m,s,source}=setup('servant.artoriac','magic_workshop',lock);
    // Production board: Workshop -> Miyama -> Shinto, no direct edge.
    expect(s.map.locations.find(l=>l.id==='magic_workshop')?.movementLinks).toEqual(['miyama_town']);
    expect(s.map.locations.find(l=>l.id==='miyama_town')?.movementLinks).toContain('shinto');
    dispatch(m,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-artoriac-4.recon-gain-vp-and-move'});
    const d=s.abilityRuntime!.pendingDecision;
    if(lock==='released'){
      expect(d?.candidates).toContain('shinto');
      dispatch(m,'p1',{type:'choose_target',decisionId:d!.id,selectedIds:['shinto']});
      expect(s.players.find(p=>p.id==='p1')?.locationId).toBe('shinto');
    }else{
      expect(d?.candidates??[]).not.toContain('miyama_town');
      expect(d?.candidates??[]).not.toContain('shinto');
      if(d)expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']}).ok).toBe(false);
      expect(s.players.find(p=>p.id==='p1')?.locationId).toBe('magic_workshop');
    }
  });

  it.each(['temple','kitsy','released'] as const)('Eight Ships cross-field exchange: %s',lock=>{
    const {m,s,source}=setup('servant.ushiwakamaru','shinto',lock);
    expect(assignDeploymentTerrain(s,'p1','shinto',[0])).toBe(0);
    expect(assignDeploymentTerrain(s,'p3','miyama_town',[1])).toBe(1);
    dispatch(m,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-ushiwakamaru-1.exchange'});
    const d=s.abilityRuntime!.pendingDecision!;
    expect(d.candidates).toContain('p3');
    dispatch(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p3']});
    const moved=lock==='released';
    expect(s.players.find(p=>p.id==='p1')?.locationId).toBe(moved?'miyama_town':'shinto');
    expect(s.players.find(p=>p.id==='p3')?.locationId).toBe(moved?'shinto':'miyama_town');
    expect(terrainIndexes(s,'p1',moved?'miyama_town':'shinto')).toEqual([moved?1:0]);
    expect(terrainIndexes(s,'p3',moved?'shinto':'miyama_town')).toEqual([moved?0:1]);
  });
  it('Eight Ships exchanges distinct same-field terrain positions without crossing a battlefield edge',()=>{
    const {m,s,source}=setup('servant.ushiwakamaru','miyama_town','temple');
    expect(assignDeploymentTerrain(s,'p1','miyama_town',[1])).toBe(1);
    expect(assignDeploymentTerrain(s,'p3','miyama_town',[0])).toBe(0);
    dispatch(m,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-ushiwakamaru-1.exchange'});
    const d=s.abilityRuntime!.pendingDecision!;
    expect(d.candidates).toContain('p3');
    const before=s.abilityRuntime!.movementDistanceThisRound.p1??0;
    dispatch(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p3']});
    expect(terrainIndexes(s,'p1','miyama_town')).toEqual([0]);
    expect(terrainIndexes(s,'p3','miyama_town')).toEqual([1]);
    expect(s.abilityRuntime!.movementDistanceThisRound.p1??0).toBe(before);
  });
});