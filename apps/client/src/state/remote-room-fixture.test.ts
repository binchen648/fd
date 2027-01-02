import contentLibrary from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { projectSevenAuthoringSessionFixture } from './seven-authoring-smoke-fixture';
import { referenceSevenServants, referenceSevenMasters } from '../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { referenceOpeningMasterIds } from '../test/reference-opening-masters';
import { finishOpening } from '../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup, afterRoomKiritsuguSetup } from '../../../../packages/rules/src/__tests__/kiritsugu-fixture-opening';
import {expect,it}from'vitest';
import {createMatchRoom,restoreMatchRoom}from'@fd/rules/match-room';
import {projectRemoteRoomFixture}from'./remote-room-fixture';
import {resolveCardImageUrl} from './fd-asset-registry';

it('projects revealed hand history and controlled attacks without changing ownership', () => {
  const projection = buildProjection();
  projection.match!.view.players.push({ ...projection.match!.view.players[0]!, id: 'p2', seat: 2 });
  projection.match!.view.cards = [{ instanceId: 'borrowed', definitionId: 'basic.luck', ownerPlayerId: 'p2', controllerPlayerId: 'p1', zone: 'attack_area', publiclyVisible: true }];
  projection.match!.view.lastHandReveal = { round: 1, controllerId: 'p1', cards: [{ cardId: 'borrowed', definitionId: 'basic.luck', ownerPlayerId: 'p2', controllerPlayerId: 'p2', name: '幸运' }] };
  const fixture = projectRemoteRoomFixture(projection)!;
  expect(fixture.self.attackArea).toContain('borrowed');
  expect(fixture.players.find(p => p.id === 'p1')!.publicRevealedCardIds).toContain('borrowed');
  expect(fixture.players.find(p => p.id === 'p2')!.publicRevealedCardIds).not.toContain('borrowed');
  expect(fixture.lastHandReveal).toEqual(projection.match!.view.lastHandReveal);
  expect(fixture.cards.find(c => c.instanceId === 'borrowed')!.ownerLabel).toBe('p2');
});

it('projects the actual reveal rules to all viewers and the bottom rules only to Olga', () => {
  const room = createMatchRoom({ seed: 20260907, hostClientId: 'seat-1', startingMasterIds: referenceOpeningMasterIds });
  for (let seat = 1; seat <= 7; seat++) {
    const id = `seat-${seat}`;
    if (seat > 1) room.joinRoom({ clientId: id, displayName: id });
    room.selectSeat(id, seat);
  }
  room.joinRoom({ clientId: 'watcher', displayName: 'Watcher', role: 'spectator' });
  room.startMatch('seat-1');
  afterRoomKiritsuguSetup(room);
  const owner = projectRemoteRoomFixture(room.getProjection('seat-2'))!;
  expect(owner.pendingReveal).toMatchObject({ id: 'situation.turning_point', rulesText: expect.stringContaining('增加一张正面事件牌') });
  const bottom = owner.zones!.find(zone => zone.id === 'situation_deck')!.bottomCard!;
  expect(bottom).toMatchObject({ id: 'situation.perfect_flow', rulesText: expect.stringContaining('魔术攻击') });
  for (const viewer of ['seat-1', 'watcher']) {
    const other = projectRemoteRoomFixture(room.getProjection(viewer))!;
    expect(other.pendingReveal).toEqual(owner.pendingReveal);
    expect(other.zones!.every(zone => !zone.bottomCard)).toBe(true);
    expect(other.availableActions).toEqual([]);
    expect(JSON.stringify(other)).not.toContain(bottom.id);
  }
});
it('renders distinct server-authorized deployment destinations in the outpost phase',()=>{
 const room=createMatchRoom({seed:20260904,hostClientId:'seat-1'});
 for(let seat=1;seat<=7;seat++){const id=`seat-${seat}`;if(seat>1)room.joinRoom({clientId:id,displayName:id,role:'player'});room.selectSeat(id,seat);}
 room.startMatch('seat-1');
  afterRoomKiritsuguSetup(room);
 for(let i=0;room.session!.state.round.activePhase==='round_start'&&i<12;i++){
  // The real owner may be answering out of phase priority (e.g. Rani's private opening choice).
  const responders=Array.from({length:7},(_,seat)=>'seat-'+(seat+1))
   .map(client=>({client,projection:room.getProjection(client)}))
   .filter(({projection})=>projection.match!.view.legalActions.some(action=>action.type==='choose_target'||action.type==='decline_this_window'));
  expect(responders).toHaveLength(1);
  const {client,projection:ownerProjection}=responders[0]!;
  const actions=ownerProjection.match!.view.legalActions;
  const target=actions.find(action=>action.type==='choose_target');
  const action=target?{type:'choose_target' as const,decisionId:target.decisionId,selectedIds:target.candidates.slice(0,target.min)}:
   actions.find(action=>action.type==='decline_this_window');
  expect(action,'opening must have a real target selection or decline').toBeDefined();
  expect(projectRemoteRoomFixture(ownerProjection)!.availableActions.some(a=>a.backendCommand?.type===action!.type)).toBe(true);
  expect(room.dispatchClientCommand(client,action!).ok).toBe(true);
 }
 expect(room.session!.state.round.activePhase).toBe('preparation');
 for(let seat=1;seat<=7;seat++)expect(room.endClientTurn(`seat-${seat}`).ok).toBe(true);
 const projection=room.getProjection('seat-1'),fixture=projectRemoteRoomFixture(projection)!;
 const actions=fixture.availableActions.filter(a=>a.backendCommand?.type==='deploy_player');
 expect(actions.length).toBeGreaterThan(1);expect(actions.every(a=>a.kind==='deploy')).toBe(true);
 expect(actions.map(a=>a.label)).toEqual(expect.arrayContaining(['部署至 魔术工房','部署至 深山町','部署至 新都']));
 expect(fixture.match.phase).toContain('前哨阶段');
 expect(actions.map(a=>a.backendCommand)).toEqual(projection.match!.view.legalActions.filter(a=>a.type==='deploy_player'));
});

import type { MatchRoomProjection } from "@fd/rules/match-room";


type Participation = { locationId: string; sourceId: string; declined: boolean; canDeclare: boolean };

const buildProjection = (participation?: Participation): MatchRoomProjection => ({
  viewer: { playerId: 'p1' },
  seats: [{ playerId: 'p1', displayName: 'P1', ready: true }],
  match: {
    round: 3,
    phase: 'action',
    priorityPlayerId: 'p1',
    view: { players: [{ id: 'p1', seat: 1, vp: 2, mana: 4, masterCardId: 'master.test', handCount: 0, deckCount: 0 }], cards: [], legalActions: [], stagedAttacks: [] },
    interactionWindows: [],
    directives: [],
    zones: [],
    logs: [],
    replay: [],
    ...(participation ? { battleParticipation: participation } : {}),
  },
} as unknown as MatchRoomProjection);

const participationActions = (projection: MatchRoomProjection) =>
  (projectRemoteRoomFixture(projection)?.availableActions ?? []).filter((action) => action.actionId.startsWith('declare_battle_participation'));

it('shows the exact VP cost and preserves the server-authorized deployment payment', () => {
  const projection = buildProjection();
  projection.match!.view.legalActions = [{ type: 'deploy_player', locationId: 'miyama_town', terrainBid: 2, maxTerrainBid: 5 }];
  const action = projectRemoteRoomFixture(projection)!.availableActions[0]!;
  expect(action.label).toBe('部署至 深山町 · 2 战果');
  expect(action.backendCommand).toEqual(projection.match!.view.legalActions[0]);
});

it('does not expose a participation command from an old room projection', () => {
  const oldProjection = buildProjection({ locationId: 'miyama_town', sourceId: 'event.waxing_moon_ritual.resistance', declined: false, canDeclare: true });
  expect(participationActions(oldProjection)).toEqual([]);
});

it('preserves authoritative public terrain holes rather than assigning by player order',()=>{const p=buildProjection();p.match!.view.terrainSlots={miyama_town:{bonuses:[3,1],occupants:[null,'p1']}};const f=projectRemoteRoomFixture(p)!;const l=f.locations.find(l=>l.id==='miyama_town')!;expect(l.terrainOccupants).toEqual([null,'p1']);});

it('shows the printed color, power, and art of real seven-seat opening attacks', () => {
  // Use a real seven-seat roster without a mandatory setup prompt before the opening draw.
  const room = createMatchRoom({ seed: 20260905, hostClientId: 'seat-1', preserveRosterOrder: true,
    startingMasterIds: ['master.alice','master.fujino','master.sieg','master.fiore','master.bazett','master.akasha','master.akiha'],
    startingServantIds: ['servant.jaguarman','servant.shuten','servant.sigurd','servant.molay','servant.achilles','servant.baobhan','servant.amakusa'],
  });
  for (let seat = 1; seat <= 7; seat++) {
    const id = `seat-${seat}`;
    if (seat > 1) room.joinRoom({ clientId: id, displayName: id });
    room.selectSeat(id, seat);
  }
  room.startMatch('seat-1');
  afterRoomKiritsuguSetup(room);
  const session = room.session!;
  const types = new Set<string>();
  for (let seat = 1; seat <= 7; seat++) {
    const fixture = projectRemoteRoomFixture(room.getProjection(`seat-${seat}`))!;
    for (const card of fixture.cards.filter(card => fixture.self.hand.includes(card.instanceId))) {
      const parts = /^card\.card([abq])([1-5])$/.exec(card.definitionId);
      if (!parts) continue;
      const type = ({ a: 'magecraft', b: 'strength', q: 'agility' } as Record<string, string>)[parts[1]!]!;
      types.add(type);
      const index = Number(parts[2]) - 1;
      const power = [2, 3, 4, 5, 7][index]!;
      const cost = [0, 0, 0, 1, 3][index]!;
      const definition = session.state.abilityRuntime!.pack.cards[card.definitionId]!;
      expect(card.name).toBe(definition.name);
      expect(card.power).toBe(definition.cardFace.basePower);
      expect(card.cost).toBe(definition.cardFace.cost);
      expect(card.power).toBe(power);
      expect(card.cost).toBe(cost);
      expect(card.keywords).toEqual(definition.cardFace.attributes);
      expect(card.imageUrl).toBe(`/assets/fd/real/basic-attacks/basic-${type}-${power}.png`);
    }
  }
  expect([...types].sort()).toEqual(['agility', 'magecraft', 'strength']);
});

it('does not attach a basic face to a face-down opponent card', () => {
  const projection = buildProjection();
  projection.match!.view.cards = [
    { instanceId: 'hidden', definitionId: 'basic.agility.3', ownerPlayerId: 'p2', zone: 'attack_area', faceDown: true },
  ];
  const card = projectRemoteRoomFixture(projection)!.cards[0]!;
  expect(card.name).toBe('暗置卡');
  expect(card.power).toBeUndefined();
  expect(card.imageUrl ?? '').not.toContain('basic-agility-3');
});

it('uses the current public defeat flag and clears it when the next projection omits it', () => {
  const projection = buildProjection();
  const player = projection.match!.view.players[0]!;
  player.effectDefeated = true;
  expect(projectRemoteRoomFixture(projection)?.players[0]?.effectDefeated).toBe(true);
  delete player.effectDefeated;
  expect(projectRemoteRoomFixture(projection)?.players[0]?.effectDefeated).toBeUndefined();
});

it('forwards authoritative player elimination status into the room fixture', () => {
  const projection = buildProjection();
  const player = projection.match!.view.players[0]!;
  player.eliminated = true;
  expect(projectRemoteRoomFixture(projection)?.players[0]?.eliminated).toBe(true);
  delete player.eliminated;
  expect(projectRemoteRoomFixture(projection)?.players[0]?.eliminated).toBeUndefined();
});

it('renders authoritative temporary faces remotely without inferring template cost, power or art', () => {
 const projection = buildProjection();
 projection.match!.view.cards = [{
  instanceId:'temporary-attack-10',definitionId:'basic.strength',ownerPlayerId:'p1',zone:'attack_area',publiclyVisible:true,
  temporaryAttack:{name:'临时复制 · 印刷攻击',cost:2,basePower:7,attributes:['力量','魔术','宝具'],basic:false,printedText:'行动阶段：获得1魔力。'},
 }];
 const fixture = projectRemoteRoomFixture(projection)!;
 const card = fixture.cards[0]!;
 expect(fixture.publicCardIds).toContain(card.instanceId);
 expect(card.visibility).toBe('公开');
 expect(card).toMatchObject({name:'临时复制 · 印刷攻击',cost:2,power:7,keywords:['力量','魔术','宝具'],rulesSummaryZh:'行动阶段：获得1魔力。'});
 expect(card.imageUrl).toBeUndefined();
 delete projection.match!.view.cards[0]!.temporaryAttack!.basePower;
 delete projection.match!.view.cards[0]!.temporaryAttack!.cost;
 const dynamic = projectRemoteRoomFixture(projection)!.cards[0]!;
 expect(dynamic.cost).toBeUndefined();
 expect(dynamic.power).toBeUndefined();
 projection.match!.view.cards[0]!.ownerPlayerId = 'p2';
 projection.match!.view.cards[0]!.faceDown = true;
 expect(projectRemoteRoomFixture(projection)!.cards[0]!.name).toBe('暗置卡');
 projection.match!.view.cards = [];
 expect(projectRemoteRoomFixture(projection)!.cards.filter(card=>card.cardType!=='御主主卡')).toHaveLength(0);
});

it('passes through the authorized power trace and a real 0 for a temporary attack with no printed stat', () => {
 const projection=buildProjection();
 const powerBreakdown=[{stage:'base' as const,labelZh:'基本威力',before:2,after:2},
  {stage:'battle' as const,labelZh:'战斗阶段修正',before:2,after:0}];
 projection.match!.view.cards=[
  {instanceId:'visible-current',definitionId:'basic.strength',ownerPlayerId:'p1',zone:'attack_area',publiclyVisible:true,
   currentPower:0,powerBreakdown,temporaryAttack:{name:'临时攻击',attributes:['力量'],basic:false}},
  {instanceId:'opaque-face',ownerPlayerId:'p2',zone:'attack_area',faceDown:true},
 ];
 const cards=projectRemoteRoomFixture(projection)!.cards;
 expect(cards.find(c=>c.instanceId==='visible-current')).toMatchObject({currentPower:0,powerBreakdown});
 expect(cards.find(c=>c.instanceId==='visible-current')?.power).toBeUndefined();
 expect(cards.find(c=>c.instanceId==='opaque-face')).not.toHaveProperty('currentPower');
 expect(cards.find(c=>c.instanceId==='opaque-face')).not.toHaveProperty('powerBreakdown');
});

it('uses the local session temporary face and excludes a closed continuation anchor', async () => {
 const {createMatchSession} = await import('@fd/rules/match-session');
 const {projectSevenAuthoringSessionFixture} = await import('./seven-authoring-smoke-fixture');
 const session = afterKiritsuguSetup(createMatchSession({seed:20260907}));
 const state = session.state, runtime=state.abilityRuntime!;
 const template = Object.values(runtime.pack.cards).find(card => card.cardType==='basic_attack' && !card.abilities.length)!;
 const producer = state.cards.find(card => card.ownerPlayerId==='p1')!;
 const id='temporary-attack-999';
 state.cards.push({instanceId:id,definitionId:template.id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'},generatedBy:producer.instanceId});
 runtime.cardState[id]={active:true,faceDown:false,playedRound:state.round.roundNumber,
  temporaryAttack:{version:1,sourceCardId:producer.instanceId,sourceDefinitionId:producer.definitionId,creatorPlayerId:'p1',abilityId:'client-projection-fixture',createdRound:state.round.roundNumber,basePower:8,attributes:['魔术'],basic:false},
 };
 const current = projectSevenAuthoringSessionFixture(session,'p2');
 expect(current.cards.find(card=>card.instanceId===id)).toMatchObject({name:'临时攻击',power:8,cost:0,keywords:['魔术']});
 runtime.cardState[id]!.active=false;
 expect(projectSevenAuthoringSessionFixture(session,'p2').cards.some(card=>card.instanceId===id)).toBe(false);
 expect(projectSevenAuthoringSessionFixture(session,'p1').self.attackArea).not.toContain(id);
 const skill = state.cards.find(card => card.ownerPlayerId === 'p1' && card.zone === 'skill' &&
   runtime.pack.cards[card.definitionId]?.cardType === 'servant_skill')!;
 const physical = state.cards.find(card => card.instanceId === id)!;
 physical.definitionId = skill.definitionId;
 physical.zone = 'skill';
 runtime.cardState[id]!.temporaryAttack = {...runtime.cardState[id]!.temporaryAttack!,version:2,copiedFrom:skill.instanceId,copiedPlayIndex:0};
 const closed = projectSevenAuthoringSessionFixture(session,'p1');
 expect(closed.cards.some(card=>card.instanceId===id)).toBe(false);
 expect(closed.self.skills).not.toContain(id);
});


it('uses the calculated local temporary-attack value and rows, not only its face', async () => {
 const {createMatchSession} = await import('@fd/rules/match-session');
 const {projectSevenAuthoringSessionFixture} = await import('./seven-authoring-smoke-fixture');
 const session=afterKiritsuguSetup(createMatchSession({seed:20260907}));
 const state=session.state,runtime=state.abilityRuntime!;
 const source=state.cards.find(c=>c.ownerPlayerId==='p1')!;
 const template=Object.values(runtime.pack.cards).find(c=>c.cardType==='basic_attack' && !c.abilities.length)!;
 const instanceId='temporary-attack-999';
 state.cards.push({instanceId,definitionId:template.id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',
  visibility:{scope:'public'},generatedBy:source.instanceId});
 runtime.cardState[instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber,
  temporaryAttack:{version:1,sourceCardId:source.instanceId,sourceDefinitionId:source.definitionId,creatorPlayerId:'p1',
   abilityId:'client-projection-fixture',createdRound:state.round.roundNumber,basePower:8,attributes:['魔术'],basic:false}};
 const authority=session.getPlayerView('p2').cards.find(c=>c.instanceId===instanceId)!;
 expect(authority.currentPower).toBe(8);expect(authority.powerBreakdown).toBeDefined();
 const card=projectSevenAuthoringSessionFixture(session,'p2').cards.find(c=>c.instanceId===instanceId)!;
 expect(card).toMatchObject({currentPower:authority.currentPower,powerBreakdown:authority.powerBreakdown});
});

it('uses authoritative live hand publicity in local and remote adapters, then removes expired opponent cards (consumer fixture)',async()=>{
 const {createMatchSession}=await import('@fd/rules/match-session');
 const {projectSevenAuthoringSessionFixture}=await import('./seven-authoring-smoke-fixture');
 const session=createMatchSession({seed:20260907,startingMasterIds:referenceOpeningMasterIds});
 finishOpening(session);
 const s=session.state,r=s.abilityRuntime!;
 s.round.activePhase='advance';r.responseWindows=[];r.hostRequests=[];delete r.pendingDecision;
 const hand=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')!,source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='skill')!;
 // Controlled public-zone consumer state, not a registered production ability/admission.
 r.ongoingEffects.push({id:`hand-public:${s.round.roundNumber}:p1:${source.instanceId}:consumer-fixture`,sourceCardId:source.instanceId,abilityId:'consumer-fixture',controllerId:'p1',starts:'immediate',duration:'this_round',startRound:s.round.roundNumber,expiresAtRound:s.round.roundNumber+1,cleanup:'',ruleModifiers:[],publicZones:['hand'],sourceMustRemainActive:false});
 expect(session.getPlayerView('p2').cards.find(c=>c.instanceId===hand.instanceId)).toMatchObject({definitionId:hand.definitionId,publiclyVisible:true});
 const local=projectSevenAuthoringSessionFixture(session,'p2');
 expect(local.cards.find(c=>c.instanceId===hand.instanceId)).toMatchObject({visibility:'公开'});
 expect(local.players.find(p=>p.id==='p1')?.publicRevealedCardIds).toContain(hand.instanceId);
 const projection=buildProjection();projection.viewer.playerId='p2';projection.match!.view=session.getPlayerView('p2');
 const remote=projectRemoteRoomFixture(projection)!;
 expect(remote.cards.some(c=>c.instanceId===hand.instanceId)).toBe(true);
 expect(remote.players.find(p=>p.id==='p1')?.publicRevealedCardIds).toContain(hand.instanceId);
 projection.viewer.playerId='p1';projection.match!.view=session.getPlayerView('p1');
 expect(projectRemoteRoomFixture(projection)!.cards.find(c=>c.instanceId===hand.instanceId)!.visibility).toBe('公开');
 s.round.activePhase='round_end';
 expect(projectSevenAuthoringSessionFixture(session,'p2').cards.some(c=>c.instanceId===hand.instanceId)).toBe(false);
 projection.viewer.playerId='p2';projection.match!.view=session.getPlayerView('p2');
 expect(projectRemoteRoomFixture(projection)!.cards.some(c=>c.instanceId===hand.instanceId)).toBe(false);
});

it('preserves stagedAttackEntries faceDown flags, 0-VP deploy bid, and separates attackAreaCardIds from field', () => {
  const projection = buildProjection();
  projection.match!.view.stagedAttacks = [
    {
      playerId: 'p1',
      cards: [
        { type: 'play_card', cardInstanceId: 'c-up', faceDown: false },
        { type: 'play_card', cardInstanceId: 'c-down', faceDown: true },
      ],
    },
  ];
  projection.match!.view.cards = [
    { instanceId: 'atk-1', definitionId: 'basic.strength.3', ownerPlayerId: 'p1', zone: 'attack_area', faceDown: false },
    { instanceId: 'fld-1', definitionId: 'basic.agility.2', ownerPlayerId: 'p1', zone: 'field', boardLocationId: 'miyama_town', faceDown: false },
  ];
  projection.match!.view.legalActions = [
    { type: 'deploy_player', locationId: 'miyama_town', terrainBid: 0, maxTerrainBid: 5 },
  ];
  const fixture = projectRemoteRoomFixture(projection)!;
  expect(fixture.self.stagedAttackEntries).toEqual([
    { cardInstanceId: 'c-up', faceDown: false },
    { cardInstanceId: 'c-down', faceDown: true },
  ]);
  expect(fixture.players[0]!.attackAreaCardIds).toEqual(['atk-1']);
  expect(fixture.players[0]!.publicRevealedCardIds).toEqual(['atk-1', 'fld-1']);
  expect(fixture.cards.find(c => c.instanceId === 'fld-1')).toMatchObject({
    zone: 'field',
    boardLocationId: 'miyama_town',
  });
  expect(fixture.availableActions[0]!.label).toBe('部署至 深山町 · 0 战果');
});

it('projects F05-A2/B/C authoritative fields (slotKind, playLifecycle, exposure, tokens, residual, breakdowns, vfxEvents)', () => {
  const projection = buildProjection();
  projection.match!.view.stagedAttacks = [
    {
      playerId: 'p1',
      cards: [{ type: 'play_card', cardInstanceId: 'sup-1', faceDown: false, slotKind: 'additional' }],
    },
  ];
  projection.match!.view.players[0]!.tokens = [
    { id: 'react', labelZh: '反应', stacks: 2, tone: 'buff', visibility: 'public', cleanup: 'expire_at_round_end' },
  ];
  projection.match!.view.cards = [
    {
      instanceId: 'sk-1',
      definitionId: 'servant.test.skill.1',
      ownerPlayerId: 'p1',
      zone: 'skill',
      requiredAdditionalPlay: true,
      playLifecycle: 'exhausted_for_match',
      exhaustedReasonZh: '本局限一次已耗尽',
      ownerKnownExposure: 'public_revealed',
    },
  ];
  projection.match!.view.battlePowerBreakdownsByPlayer = {
    p1: { basePower: 5, totalModifier: -2, effectivePower: 3, modifiers: [{ source: 'event', label: '减威', value: -2 }] },
  };
  projection.match!.latestVisualEventSeq = 12;
  projection.match!.recentVisualEvents = [
    { eventId: 'ev-12', seq: 12, kind: 'immunity_shield', actorPlayerId: 'p1', immunityKind: 'luck_ignore_defeat' },
  ];

  const fixture = projectRemoteRoomFixture(projection)!;
  expect(fixture.self.stagedAttackEntries?.[0]?.slotKind).toBe('additional');
  expect(fixture.players[0]?.tokens?.[0]).toMatchObject({ labelZh: '反应', stacks: 2 });
  expect(fixture.cards[0]).toMatchObject({
    requiredAdditionalPlay: true,
    playLifecycle: 'exhausted_for_match',
    exhaustedReasonZh: '本局限一次已耗尽',
    ownerKnownExposure: 'public_revealed',
  });
  expect(fixture.battlePowerBreakdownsByPlayer?.p1?.effectivePower).toBe(3);
  expect(fixture.latestVisualEventSeq).toBe(12);
  expect(fixture.recentVisualEvents?.[0]?.immunityKind).toBe('luck_ignore_defeat');
});

it('joins only server-visible card instances to the matching production catalog', () => {
  const ids = {
    nitocris: 'servant.nitocris.skill.sc-nitocris-2',
    morgan: 'servant.morgan.skill.sc-morgan-2',
    carmilla: 'servant.carmilla.skill.sc-carmilla-1',
  };
  const room = createMatchRoom({ seed: 8832, hostClientId: 'only-for-pack' });
  room.selectSeat('only-for-pack', 1);
  room.startMatch('only-for-pack');
  afterRoomKiritsuguSetup(room);
  const projection = buildProjection();
  const match = projection.match!;
  match.contentPack = room.getProjection('only-for-pack').match!.contentPack;
  match.view.cards = [
    { instanceId: 'own', definitionId: ids.nitocris, zone: 'skill', ownerPlayerId: 'p1' },
    { instanceId: 'public', definitionId: ids.morgan, zone: 'attack_area', ownerPlayerId: 'p2', publiclyVisible: true },
    { instanceId: 'opaque-1', zone: 'attack_area', ownerPlayerId: 'p2', faceDown: true },
    { instanceId: 'opaque-2', definitionId: ids.carmilla, zone: 'attack_area', ownerPlayerId: 'p2', faceDown: true },
  ];
  const activation = {type:'activate_ability' as const,cardInstanceId:'own',abilityId:'sc-nitocris-2.return-buried-events'};
  const choice = {type:'choose_target' as const, decisionId:'proof-target',candidates:['event-instance'],min:0,max:1};
  match.view.legalActions=[activation];
  match.interactionWindows=[{id:'proof-target',kind:'target',title:'选择事件',controllerId:'p1',
    min:0,max:1,candidates:[{id:'event-instance',label:'庆安神前比武',kind:'option'}],legalActions:[choice]}];

  const resolved=projectRemoteRoomFixture(projection)!;
  const get=(id:string)=>resolved.cards.find(c=>c.instanceId===id)!;
  expect(get('own')).toMatchObject({ name:'冥镜宝典',cost:9,power:2,rulesSummaryZh:expect.stringContaining('被【埋葬】的事件牌'),
    imageUrl:'/assets/fd/real/production-servants/'+ids.nitocris+'.png' });
  expect(get('public').imageUrl).toBe('/assets/fd/real/production-servants/'+ids.morgan+'.png');
  for(const id of ['opaque-1','opaque-2']){
    expect(get(id)).toMatchObject({definitionId:id,name:'暗置卡'});
    expect(get(id).imageUrl).toBeUndefined();
    expect(get(id).cost).toBeUndefined();
    expect(get(id).power).toBeUndefined();
    expect(JSON.stringify(get(id))).not.toContain(ids.carmilla);
  }
  expect(resolved.availableActions[0]).toMatchObject({label:expect.stringContaining('发动「冥镜宝典」：将任意张'),backendCommand:activation});
  expect(resolved.interactionWindows?.[0].actions[0]).toMatchObject({label:'确认选择',
    backendCommand:{type:'choose_target',decisionId:'proof-target',selectedIds:[]}});
  expect(resolved.interactionWindows?.[0]).toMatchObject({min:0,max:1});

  match.contentPack={...match.contentPack,definitionHash:'different-pack-version'};
  const mismatch=projectRemoteRoomFixture(projection)!.cards.find(c=>c.instanceId==='own')!;
  expect(mismatch).toMatchObject({name:ids.nitocris});
  expect(mismatch.imageUrl).toBeUndefined();
  expect(mismatch.power).toBeUndefined();
});

it('keeps distinct printed descriptions for abilities on the same visible card',()=>{
  const room=createMatchRoom({seed:8832,hostClientId:'pack-identity'});
  room.selectSeat('pack-identity',1);room.startMatch('pack-identity');
  afterRoomKiritsuguSetup(room);
  const projection=buildProjection();
  projection.match!.contentPack=room.getProjection('pack-identity').match!.contentPack;
  projection.match!.view.cards=[{instanceId:'seal',definitionId:'master.gatou.command-spell',zone:'skill',ownerPlayerId:'p1'}];
  projection.match!.view.legalActions=['command-spell.gain-mana','command-spell.free-move']
    .map(abilityId=>({type:'activate_ability',abilityId,cardInstanceId:'seal'}));
  const f=projectRemoteRoomFixture(projection)!;
  expect(f.availableActions.map(a=>a.label)).toEqual([
    expect.stringContaining('获得4魔力'),expect.stringContaining('移动至任意位置'),
  ]);
  expect(f.availableActions.map(a=>a.backendCommand)).toEqual(projection.match!.view.legalActions);
});

it('shows an effective Luck name and granted rules without replacing the printed basic card',()=>{
 const projection=buildProjection();
 projection.match!.view.cards=[
  {instanceId:'rewritten',definitionId:'basic.preparation',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',
    effectiveName:'幸运',grantedRulesText:'战斗阶段：你无视【败北】效果。',currentPower:2},
 ];
 const viewed=projectRemoteRoomFixture(projection)!.cards.find(c=>c.instanceId==='rewritten')!;
 expect(viewed).toMatchObject({definitionId:'basic.preparation',name:'幸运',currentPower:2});
 expect(viewed.rulesSummaryZh).toContain('你无视【败北】效果');
});


it('uses a projected ascension grant, not archive IDs or opposing private faces',()=>{
  const p=buildProjection();
  const m=p.match!;
  const own={instanceId:'selected-ascension',ownerPlayerId:'p1',definitionId:'master.test.skill.ascension',
    zone:'skill',masterAscension:{name:'月之升华',printedText:'本局原文。'}};
  const other={...own,instanceId:'other-ascension',ownerPlayerId:'p2',publiclyVisible:false};
  m.view.players.push({...m.view.players[0]!,id:'p2',seat:2});
  m.view.cards=[own,other];
  const self=projectRemoteRoomFixture(p)!;
  expect(self.self.ascensionSkills).toEqual([own.instanceId]);
  expect(self.cards.find(c=>c.instanceId===own.instanceId)).toMatchObject({
    name:'月之升华',rulesSummaryZh:'本局原文。',masterSkillKind:'ascension',visibility:'仅本人',
  });
  expect(self.players.find(x=>x.id==='p2')?.publicAscensionSkillIds).toEqual([]);
  m.view.cards=[own,{...other,publiclyVisible:true}];
  const revealed=projectRemoteRoomFixture(p)!;
  expect(revealed.players.find(x=>x.id==='p2')?.publicAscensionSkillIds).toEqual([other.instanceId]);
  expect(revealed.cards.find(c=>c.instanceId===other.instanceId)?.visibility).toBe('公开');
});

it('classifies Alice/Amor into exclusive lanes and only exposes authorized ascension grants', async()=>{
  const { createMatchSession } = await import('@fd/rules/match-session');
  const { projectSevenAuthoringSessionFixture } = await import('./seven-authoring-smoke-fixture');
  const session = createMatchSession({
    preserveRosterOrder:true, seed:72, humanPlayerIds:['p1','p2'],
    startingMasterIds:['master.alice','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.olga-marie'],
    startingServantIds:['servant.amor','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe'],
  });
  const p1=session.state.players.find(p=>p.masterCardId==='master.alice')!;
  expect(p1.servantCardId).toBe('servant.amor');
  const p2=session.state.players.find(p=>p.id!==p1.id)!;
  const buy=(id:string)=> {
    const p=buildProjection();
    p.viewer.playerId=id;
    p.match=JSON.parse(JSON.stringify(session.projectToClientState(id)));
    if(id.startsWith('spectator:')) p.viewer.role='spectator';
    return p;
  };
  const f=(id:string)=>projectRemoteRoomFixture(buy(id))!;
  const local=(id:string)=>projectSevenAuthoringSessionFixture(session,id);
  const names = (fixture:ReturnType<typeof f>,ids:readonly string[]) => ids.map(i=>fixture.cards.find(c=>c.instanceId===i)?.name);
  const definitionId='master.alice.skill.ascension', instanceId='master-ascension:'+p1.id+':'+definitionId;
  for (const fixture of [f(p1.id), local(p1.id)]) {
    const physical = fixture.self.skills.filter(id=>fixture.cards.find(c=>c.instanceId===id)?.cardType!=='衍生说明');
    expect(names(fixture,physical)).toEqual(['裁决者','黄金之箭','无偿无限普遍之爱']);
    expect(names(fixture,fixture.self.masterSkills!)).toEqual(['赛博幽灵','幻影爱丽丝']);
    expect(fixture.self.ascensionSkills).toEqual([]);
    expect(JSON.stringify(fixture.cards)).not.toContain('女王城堡');
  }
  expect(JSON.stringify(local(p2.id).cards)).not.toContain('女王城堡');
  for (const profile of [f(p1.id),f(p2.id),f('spectator:watch')]) {
    const profileId=profile.players.find(p=>p.id===p1.id)?.publicMasterCardId;
    const master=profile.cards.find(c=>c.instanceId===profileId)!;
    expect(master).toMatchObject({name:'爱丽丝',definitionId:'master.alice',visibility:'公开'});
    expect(master.rulesSummaryZh).toContain('赛博幽灵');
    expect(JSON.stringify(master)).not.toMatch(/阿摩耳|女王城堡/);
  }
  const p=buy(p1.id);
  p.match!.contentPack.definitionHash='different-proof';
  const source=p.match!.view.cards.find(c=>c.definitionId==='master.alice.skill.s1')!;
  p.match!.view.legalActions=[{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'alice.s1.deploy'}];
  const unmatched=projectRemoteRoomFixture(p)!;
  expect(unmatched.self.skills.filter(id=>unmatched.cards.find(c=>c.instanceId===id)?.cardType!=='衍生说明')).toEqual([]);
  expect(unmatched.self.masterSkills).toEqual([]);
  expect(unmatched.self.unclassifiedSkills).toContain(source.instanceId);
  expect(unmatched.availableActions[0]?.backendCommand).toEqual(p.match!.view.legalActions[0]);

  const privateGrant = {instanceId,definitionId,ownerPlayerId:p1.id,controllerPlayerId:p1.id,
    generatedBy:source.instanceId,zone:'skill' as const,visibility:{scope:'owner_only' as const,ownerPlayerId:p1.id}};
  session.state.cards.push(privateGrant);
  for (const mine of [f(p1.id),local(p1.id)]) {
    expect(mine.self.ascensionSkills).toEqual([instanceId]);
    expect(mine.self.masterSkills).not.toContain(instanceId);
    expect(mine.cards.find(c=>c.instanceId===instanceId)).toMatchObject({name:'女王城堡',masterSkillKind:'ascension'});
  }
  const stale=buy(p2.id);
  stale.match!.view.cards.push({instanceId,definitionId,ownerPlayerId:p1.id,zone:'skill',
    masterAscension:{name:'女王城堡',printedText:'不应出现在对手适配后的资源中。'},publiclyVisible:false});
  const staleAdaption=projectRemoteRoomFixture(stale)!;
  for (const observer of [f(p2.id),f('spectator:watch'),local(p2.id),staleAdaption]) {
    expect(observer.cards.some(c=>c.definitionId===definitionId||c.imageUrl?.includes('女王城堡'))).toBe(false);
    expect(observer.players.find(x=>x.id===p1.id)?.publicAscensionSkillIds).toEqual([]);
  }
  session.state.cards[session.state.cards.length-1]!.visibility={scope:'public'};
  expect(f('spectator:watch').players.find(x=>x.id===p1.id)?.publicAscensionSkillIds).toEqual([instanceId]);
});

it('keeps every formal starting master/servant and the Albion replacement in exactly one skill lane', async()=>{
  const {createMatchSession}=await import('@fd/rules/match-session');
  const {projectSevenAuthoringSessionFixture}=await import('./seven-authoring-smoke-fixture');
  const {default:catalog}=await import('../../../../data/generated/fd-playtest-v1.content-library.json');
  const masters=catalog.masters.map(row=>row.id);
  const roster=catalog.servants.map(row=>row.id);
  const characters=catalog.rules.characters as Record<string,{publicInformation?:Record<string,unknown>}>;
  const replacements=roster.filter(id=>characters[id]?.publicInformation?.initialRoster==='replacement_only');
  const servants=roster.filter(id=>!replacements.includes(id) && (catalog.rules.decks as Record<string, readonly string[]>)[id]?.length===12);
  expect(masters.length).toBeGreaterThanOrEqual(30);
  expect(servants.length).toBeGreaterThanOrEqual(100);
  expect(replacements).toHaveLength(1);
  const playerIds=['p1','p2','p3','p4','p5','p6','p7'];
  const coveredMasterIds=new Set<string>(), coveredServantIds=new Set<string>();
  const signedTypes=['servant_skill','master_skill','command_spell'];
  const identify=(a:readonly string[]|undefined, fixture: NonNullable<ReturnType<typeof projectRemoteRoomFixture>>) =>
    (a??[]).filter(id=>fixture.cards.find(c=>c.instanceId===id)?.cardType!=='衍生说明').sort();

  function compare(session:ReturnType<typeof createMatchSession>, pid:string){
    const projection=buildProjection();
    projection.viewer.playerId=pid;
    const snapshot=session.projectToClientState(pid);
    projection.match=JSON.parse(JSON.stringify(snapshot));
    const ownedProjected=snapshot.view.cards.filter(card=>card.ownerPlayerId===pid&&card.zone==='skill'&&!card.temporaryAttack);
    const classified=ownedProjected.filter(card=>!card.masterAscension&&!!card.definitionId).map(card=>({
      id:card.instanceId, kind:session.state.abilityRuntime!.pack.cards[card.definitionId!]?.cardType,
    }));
    const expected=(type:string)=>classified.filter(card=>card.kind===type).map(card=>card.id).sort();
    const one=session.state.players.find(row=>row.id===pid)!;
    // Identifies the exact production pairing in a regression failure.
    const caseName=one.masterCardId+' / '+one.servantCardId;
    for(const [engine,fixture] of [
      ['remote',projectRemoteRoomFixture(projection)!],
      ['local',projectSevenAuthoringSessionFixture(session,pid)],
    ] as const){
      const byId=new Map(fixture.cards.map(c=>[c.instanceId,c]));
      const servantIds=identify(fixture.self.skills,fixture);
      const masterIds=identify(fixture.self.masterSkills,fixture);
      const sealIds=identify(fixture.self.commandSpells,fixture);
      const unknownIds=identify(fixture.self.unclassifiedSkills,fixture);
      const ascensionIds=identify(fixture.self.ascensionSkills,fixture);
      expect(servantIds,engine+' servant '+caseName).toEqual(expected('servant_skill'));
      expect(masterIds,engine+' master '+caseName).toEqual(expected('master_skill'));
      expect(sealIds,engine+' seal '+caseName).toEqual(expected('command_spell'));
      expect(ascensionIds,engine+' no initial unlocked ascension '+caseName).toEqual([]);
      const all=[...servantIds,...masterIds,...sealIds,...unknownIds,...ascensionIds];
      expect(new Set(all).size,engine+' no repeated physical IDs '+caseName).toBe(all.length);
      for(const id of all) expect(byId.has(id),engine+' missing face '+caseName).toBe(true);
      expect([...servantIds,...masterIds,...sealIds].sort(),engine+' total classified '+caseName)
        .toEqual(classified.filter(c=>signedTypes.includes(c.kind??'')).map(c=>c.id).sort());
      if(engine==='remote') expect(all.sort(),engine+' total display without references '+caseName)
        .toEqual(classified.map(c=>c.id).sort());
      expect(fixture.cards.some(card=>/^master\..*\.skill\.ascension$/.test(card.definitionId)),
        engine+' locked ascension leakage '+caseName).toBe(false);
    }
    coveredMasterIds.add(one.masterCardId);coveredServantIds.add(one.servantCardId);
  }

  for(let offset=0;offset<servants.length;offset+=7){
    const mastersAt=playerIds.map((_,i)=>masters[(offset+i)%masters.length]!);
    const servantsAt=playerIds.map((_,i)=>servants[(offset+i)%servants.length]!);
    const session=createMatchSession({
      seed:72+offset,preserveRosterOrder:true,humanPlayerIds:playerIds,
      startingMasterIds:mastersAt,startingServantIds:servantsAt,
    });
    for(const [i,id] of playerIds.entries()) if(offset+i<servants.length) compare(session,id);
    if(offset===0){
      // Replacement-only Albion is not a starting draft candidate. Supply its real
      // production skill instances as a bounded document/projection test, not an
      // assertion that the replacement creation rule was exercised.
      const id=playerIds[0]!;
      const seat=session.state.players.find(p=>p.id===id)!;
      const variant=replacements[0]!;
      const replacementShape=session.state.abilityRuntime!.pack.characters?.[variant];
      expect(replacementShape).toBeDefined();
      const previous=seat.servantCardId;
      seat.servantCardId=variant;
      session.state.cards=session.state.cards.filter(card=>card.ownerPlayerId!==id||card.zone!=='skill'||
        !card.definitionId.startsWith(previous+'.'));
      const defs=replacementShape!.cardIds.flatMap(defId=>{
        const face=session.state.abilityRuntime!.pack.cards[defId];
        return face?.cardType==='servant_skill' && face.initialPlacement!=='outside_game' ? [defId] : [];
      });
      for(const defId of defs) session.state.cards.push({
        instanceId:'matrix-replacement:'+defId,definitionId:defId,zone:'skill',
        ownerPlayerId:id,controllerPlayerId:id,visibility:{scope:'owner_only',ownerPlayerId:id},
      });
      compare(session,id);
    }
  }
  expect([...coveredMasterIds].sort()).toEqual([...masters].sort());
  expect([...coveredServantIds].sort()).toEqual([...roster].sort());
}, 180_000);

it('consumes faces published by Runtime independently of the current true-name portrait', async()=>{
  const {createMatchSession}=await import('@fd/rules/match-session');
  const {projectSevenAuthoringSessionFixture}=await import('./seven-authoring-smoke-fixture');
  const game=createMatchSession({preserveRosterOrder:true,seed:554,humanPlayerIds:['p1','p2'],
    startingServantIds:['servant.amor','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
  const ids=['servant.amor.skill.sc-amor-1','servant.amor.skill.sc-amor-2','servant.amor.skill.sc-amor-3'];
  const baseSkills=game.state.cards.filter(c=>c.ownerPlayerId==='p1'&&ids.includes(c.definitionId));
  expect(baseSkills).toHaveLength(3);
  const snapshot=game.projectToClientState('p2');
  const projection=buildProjection();
  projection.viewer.playerId='p2';
  projection.match=snapshot;
  const publicFaces=()=>projectRemoteRoomFixture(projection)!;
  expect(publicFaces().players.find(p=>p.id==='p1')?.publicRevealedCardIds).toEqual([]);
  // Isolate frontend authority consumption. This is the exact backend card
  // contract, not an assertion that true-name rules ran in this test.
  for(const skill of baseSkills) snapshot.view.cards.push({
    ownerPlayerId:skill.ownerPlayerId,controllerPlayerId:skill.controllerPlayerId,
    instanceId:skill.instanceId,definitionId:skill.definitionId,zone:'skill',publiclyVisible:true,
  });
  const seen=publicFaces().players.find(p=>p.id==='p1')!;
  expect(seen.servantRevealed).toBe(false);
  expect(seen.publicRevealedCardIds).toEqual(baseSkills.map(c=>c.instanceId));
  const publicMastered=publicFaces().cards.filter(c=>seen.publicRevealedCardIds?.includes(c.instanceId));
  expect(publicMastered.every(card=>card.visibility==='公开')).toBe(true);
  expect(publicMastered.map(card=>card.name).sort()).toEqual(['裁决者','黄金之箭','无偿无限普遍之爱'].sort());

  const studio=await import('vitest');
  const override=studio.vi.spyOn(game,'projectToClientState').mockReturnValue(snapshot);
  const local=projectSevenAuthoringSessionFixture(game,'p2');
  expect(local.players.find(p=>p.id==='p1')?.publicRevealedCardIds).toEqual(baseSkills.map(c=>c.instanceId));
  expect(local.cards.filter(c=>baseSkills.some(skill=>skill.instanceId===c.instanceId)).every(c=>c.visibility==='公开')).toBe(true);
  override.mockRestore();

  const visible=snapshot.view.cards.filter(c=>baseSkills.some(b=>b.instanceId===c.instanceId));
  visible[0]!.publiclyVisible=false;
  visible[1]!.faceDown=true;
  delete visible[2]!.definitionId;
  expect(publicFaces().players.find(p=>p.id==='p1')?.publicRevealedCardIds).toEqual([]);
});

it('uses the live physical placements for both battlefield rows and Moon; absent authorization exposes no back', async()=>{
  const {createMatchSession}=await import('@fd/rules/match-session');
  const {projectSevenAuthoringSessionFixture}=await import('./seven-authoring-smoke-fixture');
  const game=createMatchSession({seed:117,humanPlayerIds:['p1','p2']});
  const s=game.state;
  s.locationConfig.enabledLocationIds.push('moon_holy_grail');
  const make=(locationId:typeof s.eventPlacements[number]['locationId'],eventCardId:string)=>({
    locationId,eventCardId,victoryPoints:3,visibility:{scope:'public' as const},
  });
  const hiddenId='event.midsummer.pool_bar';
  const rows=[
    make('miyama_town','event.midsummer.sea_flier'),
    make('shinto','event.witch_on_the_holy_night.road_home'),
    make('moon_holy_grail','event.moon_holy_grail.core_intrusion'),
  ];
  s.eventPlacements=[...rows,{...make('shinto',hiddenId),visibility:{scope:'hidden_until_trigger'}}];
  const opaque=game.projectToClientState('p2').currentEventPlacements!;
  expect(opaque.map(row=>row.locationId)).toEqual(rows.map(row=>row.locationId));
  expect(JSON.stringify(opaque)).not.toContain(hiddenId);
  s.ruleOverrides={...s.ruleOverrides,viewFaceDownEventsPlayerIds:['p1']};
  const faces=game.projectToClientState('p1').currentEventPlacements!;
  expect(faces[faces.length-1]).toEqual({visibility:'hidden',key:expect.stringMatching(/^hidden-event:/),locationId:'shinto'});
  expect(JSON.stringify(faces)).not.toContain(hiddenId);
  const p1ClientState = game.projectToClientState('p1');
  expect(p1ClientState.peekedHiddenEvents).toEqual([
    expect.objectContaining({
      key: faces[faces.length - 1]!.key,
      locationId: 'shinto',
      definitionId: hiddenId,
    }),
  ]);
  expect(game.projectToClientState('p2').peekedHiddenEvents).toBeUndefined();
  const p=buildProjection();p.match=p1ClientState;
  for(const f of [projectRemoteRoomFixture(p)!,projectSevenAuthoringSessionFixture(game,'p1')]){
    expect(f.peekedHiddenEvents).toEqual([
      expect.objectContaining({
        key: faces[faces.length - 1]!.key,
        locationId: 'shinto',
        definitionId: hiddenId,
      }),
    ]);
    expect(f.locations.some(place=>place.id==='moon_holy_grail')).toBe(true);
    expect(f.battleEvents?.map(event=>[event.locationId,f.cards.find(c=>c.instanceId===event.cardId)?.definitionId]))
      .toEqual([...rows.map(row=>[row.locationId,row.eventCardId]),['shinto','hidden-event']]);
    expect(f.cards.find(card=>card.definitionId==='hidden-event')).toMatchObject({name:'暗置事件',visibility:'暗置'});
  }
  delete p.match.currentEventPlacements;
  expect(projectRemoteRoomFixture(p)!.battleEvents).toEqual([]);
});

it('keeps relative attack order and anonymized IDs consistent across both adapters', async () => {
  const { createMatchSession } = await import('@fd/rules/match-session');
  const { projectSevenAuthoringSessionFixture } = await import('./seven-authoring-smoke-fixture');
  const session = createMatchSession({ seed: 20260905, humanPlayerIds: ['p1','p2'] });
  const cards = session.state.cards.filter(c => c.controllerPlayerId === 'p1' && ['hand','deck'].includes(c.zone)).slice(0,3);
  cards.forEach((c,i) => {
    c.zone = 'attack_area';
    if (i !== 1) c.visibility = {scope:'public'};
    session.state.abilityRuntime!.cardState[c.instanceId] = { active:i!==1, faceDown:i===1, playedRound:1, playedAtSequence:[98,42,undefined][i] };
  });
  const projection = buildProjection();
  projection.viewer.playerId = 'p2';
  projection.match = session.projectToClientState('p2');
  // One missing sequence means the whole controller retains the projection order.
  const expected = [cards[0]!.instanceId, expect.stringMatching(/^hidden-field-/), cards[2]!.instanceId];
  for (const f of [projectRemoteRoomFixture(projection)!,projectSevenAuthoringSessionFixture(session,'p2')]) {
    expect(f.players.find(p => p.id==='p1')!.attackAreaCardIds).toEqual(expected);
  }
});

it('preserves partial attack order per controller and projects chain/window identities without hidden keywords',async()=>{
  const projection = buildProjection();
  const m = projection.match!;
  m.view.players.push({...m.view.players[0]!,id:'p2',seat:2});
  m.view.cards = [
    {instanceId:'z',ownerPlayerId:'p1',zone:'attack_area',attackOrder:3,currentPower:0,definitionId:'basic.luck',isNoblePhantasm:true},
    {instanceId:'q',ownerPlayerId:'p2',zone:'attack_area',attackOrder:2},
    {instanceId:'x',ownerPlayerId:'p2',controllerPlayerId:'p1',zone:'attack_area',faceDown:true,isNoblePhantasm:true},
    {instanceId:'a',ownerPlayerId:'p1',zone:'attack_area',attackOrder:1},
    {instanceId:'b',ownerPlayerId:'p2',zone:'attack_area',attackOrder:1}
  ];
  m.view.activeChain={chainId:'c',nodes:[{nodeId:'n',kind:'decision',status:'waiting'}]};
  m.latestVisualEventSeq=43;
  m.interactionWindows=[{id:'w',kind:'target',title:'选择',controllerId:'p1',legalActions:[],chainId:'c',nodeId:'n',parentNodeId:'p'}];
  const f = projectRemoteRoomFixture(projection)!;
  expect(f.players.find(p=>p.id==='p1')?.attackAreaCardIds).toEqual(['z','x','a']);
  expect(f.players.find(p=>p.id==='p2')?.attackAreaCardIds).toEqual(['b','q']);
  expect(f.cards.find(c=>c.instanceId==='x')?.keywords).toBeUndefined();
  expect(f.cards.find(c=>c.instanceId==='z')?.currentPower).toBe(0);
  expect(f.cards.find(c=>c.instanceId==='a')?.currentPower).toBeUndefined();
  expect(f.latestVisualEventSeq).toBe(43);
  expect(f.activeChain).toEqual(m.view.activeChain);
  expect(f.interactionWindows?.[0]).toMatchObject({chainId:'c',nodeId:'n',parentNodeId:'p'});
  const {cardKeywords}=await import('./table-projection');
  expect(cardKeywords(['敏捷','宝具','敏捷'],true)).toEqual(['敏捷','宝具']);
  expect(cardKeywords(['宝具'],true,true)).toEqual([]);
});


it('separates authoritative starting deck size from the live count',()=>{
  const p=buildProjection();
  const own=p.match!.view.players[0]!;
  own.deckCount=7;
  expect(projectRemoteRoomFixture(p)!.self.deck).toMatchObject({remaining:7});
  expect(projectRemoteRoomFixture(p)!.self.deck.size).toBeUndefined();
  own.initialDeckSize=12;
  expect(projectRemoteRoomFixture(p)!.self.deck).toMatchObject({size:12,remaining:7});
  p.viewer.playerId=undefined;
  expect(projectRemoteRoomFixture(p)!.self.deck.remaining).toBeUndefined();
});

it('keeps an authorized non-owner peek out of the public card index', () => {
  const projection = buildProjection();
  projection.match!.view.cards = [
    { instanceId: 'peek', definitionId: 'basic.luck', ownerPlayerId: 'p2', zone: 'hand', publiclyVisible: false },
    { instanceId: 'opaque', ownerPlayerId: 'p2', zone: 'hand', faceDown: true },
    { instanceId: 'shown', definitionId: 'basic.luck', ownerPlayerId: 'p2', zone: 'hand', publiclyVisible: true },
  ];
  const fixture = projectRemoteRoomFixture(projection)!;
  expect(fixture.cards.find(card => card.instanceId === 'peek')).toMatchObject({
    definitionId: 'basic.luck', visibility: '获准查看',
  });
  expect(fixture.publicCardIds).not.toContain('peek');
  expect(fixture.cards.find(card => card.instanceId === 'opaque')).toMatchObject({
    definitionId: 'opaque', name: '暗置卡',
  });
  expect(fixture.cards.find(card => card.instanceId === 'shown')?.visibility).toBe('公开');
  expect(fixture.publicCardIds).toContain('shown');
});

function playtestFollowupRoom() {
  const room=createMatchRoom({seed:20260904,hostClientId:'seat-1',startingMasterIds:referenceSevenMasters});
  for(let seat=1;seat<=7;seat++){
    const clientId='seat-'+seat;
    if(seat>1)room.joinRoom({clientId,displayName:clientId});
    room.selectSeat(clientId,seat);
  }
  room.joinRoom({clientId:'watch',displayName:'观战',role:'spectator'});
  room.startMatch('seat-1');
  return room;
}

it('shows public master rules and the real runtime fallback command seal without combat placeholders', () => {
  const room=playtestFollowupRoom();
  const observer=room.getProjection('watch');
  const kayneth=observer.match!.view.players.find(p=>p.masterCardId==='master.kayneth')!;
  const playerId=kayneth.id;
  const ownerClientId=observer.seats.find(seat=>seat.playerId===playerId)!.clientId!;
  for(const id of [ownerClientId,'watch']){
    const fixture=projectRemoteRoomFixture(room.getProjection(id))!;
    const main=fixture.cards.find(c=>c.instanceId==='public-'+playerId+'-master')!;
    expect(main.rulesSummaryZh).toContain('你拥有的魔力少于8点也可以使用技能牌');
    expect(main.rulesSummaryZh).toContain('洗成一副独立的牌库');
  }
  const owner=projectRemoteRoomFixture(room.getProjection(ownerClientId))!;
  const seal=owner.cards.find(c=>c.definitionId==='master.kayneth.command-spell')!;
  expect(seal).toMatchObject({name:'令咒',cardType:'令咒',rulesSummaryZh:expect.stringContaining('获得4点魔力')});
  expect(seal.power).toBeUndefined();
  expect(seal.currentPower).toBeUndefined();
  expect(seal.currentManaCost).toBeUndefined();
});

it('projects only the viewing owner’s unordered current deck composition and keeps unknown distinct from zero', () => {
  const room=playtestFollowupRoom();
  const own=room.getProjection('seat-1');
  const pid=own.viewer.playerId!;
  const original=own.match!.ownDeckComposition!;
  expect(original).toBeDefined();
  expect(original.entries.length).toBeGreaterThan(0);
  expect(original.entries.reduce((sum,e)=>sum+e.copies,0)).toBe(original.currentSize);
  const ownIds=room.session!.state.cards.filter(c=>c.ownerPlayerId===pid&&c.zone==='deck').map(c=>c.instanceId);
  const serialized=JSON.stringify(original);
  for(const id of ownIds) expect(serialized).not.toContain(id);
  expect(room.getProjection('watch').match!.ownDeckComposition).toBeUndefined();
  expect(room.getProjection('seat-2').match!.ownDeckComposition?.playerId).not.toBe(pid);
  expect(projectRemoteRoomFixture(own)!.self.deck!.currentEntries).toEqual(original.entries);
  const restored=restoreMatchRoom(room.serializeRoom(false));
  expect(restored.getProjection('seat-1').match!.ownDeckComposition).toEqual(original);
  expect(restored.getProjection('watch').match!.ownDeckComposition).toBeUndefined();
  room.session!.state.cards.reverse();
  expect(room.getProjection('seat-1').match!.ownDeckComposition).toEqual(original);
  const card=room.session!.state.cards.find(c=>ownIds.includes(c.instanceId))!;
  card.zone='removed_from_game';
  expect(room.getProjection('seat-1').match!.ownDeckComposition!.currentSize).toBe(original.currentSize-1);
  const legacy=structuredClone(own);
  delete legacy.match!.ownDeckComposition;
  expect(projectRemoteRoomFixture(legacy)!.self.deck!.currentSize).toBeUndefined();
});

it('derives the face-down skill stamp only for the card owner who still receives its face', () => {
  const projection = buildProjection();
  projection.match!.view.cards = [
    { instanceId: 'own-dark', definitionId: 'basic.luck', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', faceDown: true },
    { instanceId: 'own-private', definitionId: 'basic.luck', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill' },
    { instanceId: 'other-dark', ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'skill', faceDown: true },
  ];
  const cards = projectRemoteRoomFixture(projection)!.cards;
  expect(cards.find(c => c.instanceId === 'own-dark')).toMatchObject({ definitionId: 'basic.luck', ownFaceDownSkill: true });
  expect(cards.find(c => c.instanceId === 'own-private')?.ownFaceDownSkill).toBeUndefined();
  expect(cards.find(c => c.instanceId === 'other-dark')?.ownFaceDownSkill).toBeUndefined();
});

it('renders both authoritative Remote Operation choices as distinct phase-clause buttons', () => {
  const projection = buildProjection();
  const room = createMatchRoom({ seed: 8832, hostClientId: 'remote-operation-catalog' });
  room.selectSeat('remote-operation-catalog', 1);
  room.startMatch('remote-operation-catalog');
  projection.match!.contentPack = room.getProjection('remote-operation-catalog').match!.contentPack;
  const view = projection.match!.view;
  view.cards = [{ instanceId: 'remote-op', definitionId: 'basic.preparation', ownerPlayerId: 'p1',
    controllerPlayerId: 'p1', zone: 'attack_area', publiclyVisible: true }];
  const clauses = [
    ['basic.preparation.ranged-operation', /\u5730\u5229\u6548\u679c\u7ffb\u500d/],
    ['basic.preparation.win-bonus', /\u82e5\u4f60\u8d62\u5f97\u6218\u6597.*2\u70b9\u6218\u679c/],
  ] as const;
  for (const [abilityId, clause] of clauses) {
    const action = { type: 'activate_ability', cardInstanceId: 'remote-op', abilityId } as const;
    view.legalActions = [action];
    const fixture = projectRemoteRoomFixture(projection)!;
    expect(fixture.availableActions).toHaveLength(1);
    expect(fixture.availableActions[0]).toMatchObject({ label: expect.stringMatching(clause), backendCommand: action });
  }
  view.legalActions = [];
  expect(projectRemoteRoomFixture(projection)!.availableActions).toEqual([]);
});

it.each([
  ['basic.preparation', '行动阶段：地利效果翻倍。\n战斗阶段：若你赢得战斗，获得2点战果。'],
  ['basic.luck', '战斗阶段：无视本次败北效果。'],
  ['basic.surveil', '行动阶段：无视交战状态，沿箭头移动至下一地点。'],
])('shows the authorized printed phase clauses for %s but never identifies an opaque face', (definitionId, printed) => {
  const projection = buildProjection();
  const room = createMatchRoom({seed: 8832, hostClientId: 'catalog-reader'});
  room.selectSeat('catalog-reader', 1);
  room.startMatch('catalog-reader');
  projection.match!.contentPack = room.getProjection('catalog-reader').match!.contentPack;
  projection.match!.view.cards = [
    {instanceId:'revealed', definitionId, publiclyVisible:true, ownerPlayerId:'p1', controllerPlayerId:'p1', zone:'attack_area'},
    {instanceId:'opaque', faceDown:true, ownerPlayerId:'p2', controllerPlayerId:'p2', zone:'skill'},
  ];
  const cards = projectRemoteRoomFixture(projection)!.cards;
  expect(cards.find(card => card.instanceId === 'revealed')?.rulesSummaryZh).toBe(printed);
  expect(cards.find(card => card.instanceId === 'opaque')).toMatchObject({name:'暗置卡', rulesSummaryZh:'暗置信息，仅后端持有。'});
});

it.each([
  ['master.ciel.skill.s1a', '埋葬机关的修女'],
  ['master.ciel.skill.s2', '火葬式典'],
  ['master.shiki-ryougi.skill.s1a', '欠损'],
  ['master.shiki-ryougi.skill.s3', '死・紧握'],
  ['master.shirou-emiya.skill.s2', '投影'],
  ['card.derived.master.shirou-emiya.ganjiang-moye', '干将·莫邪'],
])('shows rule-only support face %s only from an authorized matching projection', (definitionId, name) => {
  const room = createMatchRoom({seed: 8832, hostClientId: 'support-catalog'});
  room.selectSeat('support-catalog', 1);
  room.startMatch('support-catalog');
  const projection = buildProjection();
  const match = projection.match!;
  match.contentPack = room.getProjection('support-catalog').match!.contentPack;
  const entity = {instanceId:'support', ownerPlayerId:'p1', controllerPlayerId:'p1', zone:'skill' as const};
  match.view.cards = [{...entity, definitionId, faceDown:true}];
  const face = () => projectRemoteRoomFixture(projection)!.cards.find(c => c.instanceId === entity.instanceId);
  expect(face()).toMatchObject({name, visibility:'仅本人'});
  expect(face()?.rulesSummaryZh).not.toMatch(/未提供|暗置信息/);
  match.view.cards = [{...entity, definitionId, publiclyVisible:true}];
  expect(face()).toMatchObject({name, visibility:'公开'});
  match.view.cards = [{...entity, ownerPlayerId:'p2', controllerPlayerId:'p2', faceDown:true}];
  expect(face()).toMatchObject({name:'暗置卡', rulesSummaryZh:'暗置信息，仅后端持有。'});
  match.view.cards = [{...entity, definitionId, publiclyVisible:true}];
  const watcher = structuredClone(projection);
  watcher.viewer = {clientId:'spectator',role:'spectator',isHost:false};
  watcher.match!.view.cards = [{...entity, faceDown:true}];
  expect(projectRemoteRoomFixture(watcher)!.cards.find(c => c.instanceId === entity.instanceId))
    .toMatchObject({name:'暗置卡', rulesSummaryZh:'暗置信息，仅后端持有。'});
  match.view.cards = [{...entity, definitionId, publiclyVisible:true,
    temporaryAttack:{name:'临时攻击', cost:0, basePower:0, attributes:['魔术'], basic:false, printedText:'临时牌专用说明。'}}];
  expect(face()).toMatchObject({name:'临时攻击', rulesSummaryZh:'临时牌专用说明。'});
  match.view.cards = [{...entity, definitionId, publiclyVisible:true}];
  match.contentPack = {...match.contentPack, definitionHash:'different-catalog'};
  expect(face()?.rulesSummaryZh).toBe('此版本未提供卡牌说明。');
});

it('adapts the authorized Sion training cover and names only the current owner window',()=>{
 const projection=buildProjection();
 const catalog=createMatchRoom({seed:8832,hostClientId:'opening-preview-catalog'});
 catalog.selectSeat('opening-preview-catalog',1);
 catalog.startMatch('opening-preview-catalog');
 projection.match!.contentPack=catalog.getProjection('opening-preview-catalog').match!.contentPack;
 const cover={instanceId:'school',definitionId:'master.sion.skill.s2',ownerPlayerId:'p1',zone:'skill',
   trainingCover:{coveredInstanceId:'covered',experience:0,trainingRewardCount:0,trainingSummary:'当前无可兑现训练收益'}};
 projection.match!.view.cards=[cover];
 const pending={id:'opening-training',candidates:['covered'],min:1,max:1,trainingCoverName:'迦勒底·图书馆'};
 projection.match!.view.pendingDecision=pending;
 projection.match!.interactionWindows=[
   {id:pending.id,kind:'target',title:'选择目标',controllerId:'p1',legalActions:[]},
   {id:'stale-training',kind:'target',title:'选择目标',controllerId:'p1',legalActions:[]},
 ];
 const project=()=>projectRemoteRoomFixture(projection)!;
 expect(project().cards.find(c=>c.instanceId==='school')?.trainingCover).toEqual(cover.trainingCover);
 expect(project().interactionWindows?.map(w=>w.title)).toEqual(['实战训练：选择迦勒底·图书馆要覆盖的从者技能','选择目标']);
 expect(project().interactionWindows?.map(w=>w.openingTrainingPreview?.name)).toEqual(['迦勒底·图书馆',undefined]);
 const identity=projection.match!.contentPack;
 projection.match!.contentPack={...identity!,definitionHash:'old-content-hash'};
 expect(project().interactionWindows?.every(w=>!w.openingTrainingPreview)).toBe(true);
 projection.match!.contentPack=identity;
 projection.viewer={...projection.viewer,playerId:'p2'};
 expect(project().interactionWindows?.every(w=>!w.openingTrainingPreview)).toBe(true);
 expect(project().interactionWindows?.map(w=>w.title)).toEqual(['选择目标','选择目标']);
 projection.match!.view.cards=[{...cover,definitionId:undefined,faceDown:true}];
 expect(JSON.stringify(project())).not.toContain('"coveredInstanceId":"covered"');
});

it('uses actual formal Sion opening names and covered skill identities in both V3 adapters',async()=>{
 const {createMatchSession,restoreMatchSession}=await import('@fd/rules/match-session');
 const {projectSevenAuthoringSessionFixture}=await import('./seven-authoring-smoke-fixture');
 const masters=['master.sion','master.alice','master.akiha','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
 const auth={persistenceSecret:'sion-opening-fixture',persistenceScope:'sion-opening-fixture'};
 let session=createMatchSession({seed:17,startingMasterIds:masters,humanPlayerIds:masters.map((_,i)=>'p'+(i+1)),...auth});
 const owner=session.state.players.find(p=>p.masterCardId==='master.sion')!;
 const fromRemote=()=>projectRemoteRoomFixture({...buildProjection(),viewer:{clientId:'sion',role:'player',playerId:owner.id,isHost:false},
   seats:session.state.players.map(p=>({seat:p.seat,playerId:p.id,controller:'human' as const,displayName:p.id,connected:true,ready:true})),
   match:session.projectToClientState(owner.id)})!;
 const views=()=>[fromRemote(),projectSevenAuthoringSessionFixture(session,owner.id)];
 let named=0;
 for(let i=0;i<50;i++){
   const {pendingDecision:d,responseWindows:[w]}=session.state.abilityRuntime!;
   if(!d&&!w)break;
   if(d?.context.abilityId==='sion.s1.training'){
     const expected=['迦勒底·图书馆','迦勒底·食堂','迦勒底·体育馆'][named];
     const verify=()=>{
       for(const mode of views()){
         const window=mode.interactionWindows?.find(x=>x.id===d.id);
         expect(window?.title).toContain(expected);
         expect(window?.openingTrainingPreview?.name).toBe(expected);
         expect(window?.openingTrainingPreview?.rulesZh).toContain('训练');
         expect(window?.openingTrainingPreview?.imageUrl).toContain(['01.png','02.png','03.png'][named]);
         expect(mode.cards.some(c=>c.name===expected && c.visibility==='仅本人')).toBe(false);
       }
     };
     verify();
     session=restoreMatchSession(session.serializeSession(),auth);
     verify();
     named++;
   }
   const response=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(-d.min)}):
     session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
   expect(response.rejection).toBeUndefined();
 }
 expect(named).toBe(3);
 for(const mode of views()){
   const schools=mode.cards.filter(c=>c.trainingCover);
   expect(schools).toHaveLength(3);
   expect(schools.map(c=>c.trainingCover?.experience)).toEqual([0,0,0]);
   for(const school of schools){
     expect(school.cost).toBeUndefined();
     expect(school.currentManaCost).toBeUndefined();
     const original=mode.cards.find(c=>c.instanceId===school.trainingCover?.coveredInstanceId);
     expect(original).toBeDefined();
     expect(school.rulesSummaryZh).toContain('覆盖原技能：'+original?.name);
   }
 }

 const {sionExperienceCues}=await import('./sion-training-display');
 const {adaptTraceableLogs}=await import('../prototype/v3/f06a/f06a-types');
 const s=session.state;
 const rival=s.players.find(p=>p.id!==owner.id)!;
 const school=s.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId==='master.sion.skill.s3')!;
 for(const p of s.players){p.locationId='miyama_town';p.mana=8;}
 s.players.find(p=>p.id===owner.id)!.locationId=rival.locationId='shinto';
 Object.assign(s.round,{activePhase:'battle',prioritySeat:owner.seat,startingSeat:owner.seat});
 const oldIds=new Set(session.projectToClientState(owner.id).logs.map(l=>l.id));
 expect(session.dispatchPlayerAction(owner.id,{type:'activate_ability',cardInstanceId:school.instanceId,abilityId:'sion.s3.cafeteria'}).ok).toBe(true);
 const fresh=session.projectToClientState(owner.id).logs.filter(l=>!oldIds.has(l.id));
 expect(sionExperienceCues(fresh,owner.id).get(school.instanceId)).toEqual(expect.objectContaining({delta:1}));
 expect(sionExperienceCues(session.projectToClientState(rival.id).logs,rival.id).size).toBe(0);
 const shown=fromRemote();
 expect(shown.cards.find(c=>c.instanceId===school.instanceId)?.trainingCover?.experience).toBe(1);
 const journal=adaptTraceableLogs({rawLogs:fresh,cardsById:new Map(shown.cards.map(c=>[c.instanceId,c])),
   playerLabelById:new Map(s.players.map(p=>[p.id,p.masterCardId])),locationLabelById:new Map()});
 expect(journal.some(row=>row.message==='《迦勒底·食堂》获得 1 点经验，当前共 1 点'&&row.privateOnly)).toBe(true);
},20_000);

it('hides legacy printed and live fees for exactly the three Sion schools without mutating the source face', async () => {
  const {withSionTrainingDetails}=await import('./sion-training-display');
  const IDs=['master.sion.skill.s1','master.sion.skill.s2','master.sion.skill.s3','master.sion.skill.s4'];
  const legacy=IDs.map(definitionId=>({definitionId,instanceId:definitionId,name:definitionId,cost:2,currentManaCost:2,
    ownerLabel:'p1',visibility:'owner',cardType:'skill',rulesSummaryZh:'',revealPolicy:''}));
  const projected=withSionTrainingDetails(legacy);
  expect(projected.map(c=>[c.cost,c.currentManaCost])).toEqual([[2,2],[undefined,undefined],[undefined,undefined],[undefined,undefined]]);
  expect(legacy.every(c=>c.cost===2 && c.currentManaCost===2)).toBe(true);
});


it('projects all five actual Caules Thunder variants to their authorized faces across restore',async()=>{
  const {createMatchSession,restoreMatchSession}=await import('@fd/rules/match-session');
  const {projectSevenAuthoringSessionFixture}=await import('./seven-authoring-smoke-fixture');
  const masters=['master.caules','master.kayneth','master.bazett','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
  const auth={persistenceSecret:'caules-thunder-view',persistenceScope:'caules-thunder-view'};
  let session=createMatchSession({...auth,seed:72,preserveRosterOrder:true,startingMasterIds:masters,
    humanPlayerIds:masters.map((_,i)=>'p'+(i+1))});
  for(let i=0;i<32;i++){
    const r=session.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(!d&&!w)break;
    const result=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  const owner=session.state.players.find(p=>p.masterCardId==='master.caules')!;
  const battery=session.state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId==='master.caules.skill.s2')!;
  const definitions=[
    ['strength','瘫痪陷阱'],['agility','静电浪涌'],['magic','神经眩晕'],['special','破坏之网'],['typeless','感官超载'],
  ] as const;
  for(const [variant] of definitions){
    const p=session.state.players.find(x=>x.id===owner.id)!;
    p.locationId='magic_workshop';
    Object.assign(session.state.round,{activePhase:'battle',prioritySeat:p.seat,roundNumber:session.state.round.roundNumber+1});
    const answer=session.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:battery.instanceId,abilityId:'caules.s2.overload'});
    expect(answer.ok,JSON.stringify(answer.rejection)).toBe(true);
    const pick=session.state.abilityRuntime!.pendingDecision!;
    expect(pick.candidates).toContain(variant);
    expect(session.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:pick.id,selectedIds:[variant]}).ok).toBe(true);
  }
  const other=session.state.players.find(p=>p.id!==owner.id)!;
  function remote(viewerId:string){
    return projectRemoteRoomFixture({...buildProjection(),
      viewer:{clientId:viewerId,role:'player',playerId:viewerId,isHost:false},
      seats:session.state.players.map(p=>({seat:p.seat,playerId:p.id,controller:'human' as const,displayName:p.id,connected:true,ready:true})),
      match:session.projectToClientState(viewerId)})!;
  }
  function ownerFaces(){
    const common=session.projectToClientState(owner.id).view.cards.filter(c=>c.definitionId==='master.caules.skill.s3');
    expect(common.map(c=>c.caulesThunderVariant)).toEqual(definitions.map(([variant])=>variant));
    for(const fixture of [remote(owner.id),projectSevenAuthoringSessionFixture(session,owner.id)]){
      expect(fixture.cards.filter(c=>c.definitionId==='master.caules.skill.s3').map(c=>c.name)).toEqual(definitions.map(([,name])=>name));
      for(const [i,[key]] of definitions.entries()){
        const face=fixture.cards.find(c=>c.instanceId===common[i]?.instanceId);
        expect(face?.imageUrl).toContain('/master-caules/thunder-'+key+'.png');
        expect(face?.rulesSummaryZh).toBeTruthy();
        expect(face?.keywords).toContain('魔术');
      }
    }
    for(const viewer of [other.id,'spectator:observer']){
      const visible=session.projectToClientState(viewer).view.cards;
      expect(visible.some(c=>c.caulesThunderVariant||c.definitionId==='master.caules.skill.s3')).toBe(false);
    }
  }
  ownerFaces();
  session=restoreMatchSession(session.serializeSession(),auth);
  ownerFaces();
  // Isolate face-up versus dark attack projection; leave the rest of the native state unchanged.
  const revealed=session.state.cards.find(c=>c.definitionId==='master.caules.skill.s3')!;
  revealed.zone='attack_area';
  revealed.visibility={scope:'public'};
  const physical=session.state.abilityRuntime!.cardState[revealed.instanceId]!;
  expect(session.projectToClientState(other.id).view.cards.some(c=>c.caulesThunderVariant)).toBe(false);
  physical.faceDown=false;
  expect(session.projectToClientState(other.id).view.cards.find(c=>c.instanceId===revealed.instanceId)?.caulesThunderVariant).toBe('strength');
  expect(remote(other.id).cards.find(c=>c.instanceId===revealed.instanceId)?.name).toBe('瘫痪陷阱');
});

it('names Tengen grants on visible attacks without changing the action',()=>{
 const p=buildProjection();
 p.match!.view.cards=[{instanceId:'two',definitionId:'card.cardb1',zone:'hand',ownerPlayerId:'p1'},
  {instanceId:'five',definitionId:'card.cardb4',zone:'attack_area',ownerPlayerId:'p1'}];
 p.match!.view.legalActions=[{type:'activate_ability',cardInstanceId:'two',abilityId:'musashi.granted-mastery'},
  {type:'activate_ability',cardInstanceId:'five',abilityId:'musashi.granted-peak'}];
 const actions=projectRemoteRoomFixture(p)!.availableActions;
 expect(actions.map(a=>a.backendCommand)).toEqual(p.match!.view.legalActions);
 expect(actions.map(a=>a.label)).toEqual([expect.stringContaining('极意'),expect.stringContaining('登峰')]);
});

it('uses only authorized temporary artwork, preserves provenance and distinguishes residual lifetime',()=>{
 const p=buildProjection();
 const artDefinitionId='servant.musashi.skill.sc-musashi-original-noble-phantasm';
 const temporaryAttack={name:'临时复制',basePower:1,basic:false,attributes:['力量','宝具'],kind:'copy' as const,
  createdRound:1,expiresAt:'round_end' as const,artDefinitionId};
 p.match!.view.cards=[
  {instanceId:'cp',definitionId:artDefinitionId,ownerPlayerId:'p1',zone:'attack_area',publiclyVisible:true,temporaryAttack,currentPower:4},
  {instanceId:'soldier',definitionId:'servant.darius.skill.sc-darius-4',ownerPlayerId:'p1',zone:'attack_area',publiclyVisible:true,
   temporaryAttack:{name:'不死兵',basePower:2,attributes:['特殊'],basic:false,kind:'create',expiresAt:'until_closed',createdRound:1}},
 ];
 const [copy,soldier]=projectRemoteRoomFixture(p)!.cards;
 expect(copy).toMatchObject({power:1,currentPower:4,temporaryAttack});
 expect(copy!.imageUrl).toContain(artDefinitionId);
 expect(soldier!.rulesSummaryZh).toContain('残留');
 expect(soldier!.rulesSummaryZh).not.toContain('回合结束时消失');
 expect(soldier!.imageUrl).toBeUndefined();
});

it('keeps both distinct Golden Impact slots visible only for their owner after removal and recovery', () => {
  const p=buildProjection();
  const room=createMatchRoom({seed:11,hostClientId:'host'});room.startMatch('host');p.match!.contentPack=room.getProjection('host').match!.contentPack;
  const defs=['servant.kintoki.skill.sc-kintoki-1','servant.kintoki.skill.sc-kintoki-2'];
  for(const zones of [['removed_from_game','skill'],['removed_from_game','removed_from_game'],['skill','removed_from_game'],['skill','skill']] as const){
    p.match!.view.cards=defs.map((definitionId,i)=>({definitionId,instanceId:'impact-'+i,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:zones[i]!,publiclyVisible:true}));
    const f=projectRemoteRoomFixture(p)!;
    expect(f.availableActions).toEqual([]);
    expect(f.self.skills.filter(x=>x.startsWith('impact-'))).toEqual(['impact-0','impact-1']);
    for(const viewer of [{...p.viewer,playerId:'p2'},{...p.viewer,role:'spectator' as const}])expect(projectRemoteRoomFixture({...p,viewer})!.self.skills).not.toContain('impact-0');
  }
});

it('switches the visible physical Art and keeps the ordinary seal original scoped to Ryuunosuke',()=>{
  const projection=buildProjection();
  const match=projection.match!;
  match.contentPack={id:contentLibrary.pack.id,version:contentLibrary.pack.version,definitionHash:contentLibrary.rules.definitionHash};
  const art={instanceId:'native-art',definitionId:'master.ryuunosuke.skill.s2',ownerPlayerId:'p1',zone:'skill',controllerPlayerId:'p1',publiclyVisible:false};
  match.view.cards=[art,{instanceId:'seal',definitionId:'master.ryuunosuke.command-spell',ownerPlayerId:'p1',zone:'skill',
    commandSpell:{name:'令咒',rulesText:'现有令咒规则'}}];
  const image=(id:string)=>projectRemoteRoomFixture(projection)?.cards.find(c=>c.instanceId===id)?.imageUrl;
  expect(image('native-art')).toContain('/master-ryuunosuke/01.png');
  expect(image('seal')).toContain('/master-ryuunosuke/03.png');
  art.zone='field';
  art.publiclyVisible=true;
  expect(image('native-art')).toContain('/master-ryuunosuke/02.png');
  expect(projectRemoteRoomFixture(projection)?.self.masterSkills?.filter(id=>id==='native-art')).toEqual(['native-art']);
  expect(projectRemoteRoomFixture(projection)?.self.attackArea).not.toContain('native-art');
  match.view.cards=[{...art,ownerPlayerId:'p2',controllerPlayerId:'p2'}];
  expect(projectRemoteRoomFixture(projection)?.self.masterSkills).not.toContain('native-art');
  match.view.cards=[{...art,faceDown:true,publiclyVisible:false}];
  expect(projectRemoteRoomFixture(projection)?.self.masterSkills).not.toContain('native-art');
  match.view.cards=[{instanceId:'opaque',ownerPlayerId:'p2',zone:'skill',faceDown:true}];
  expect(image('opaque')).toBeUndefined();
});

it('keeps the same private, inspect-only printed ascension in local and remote V3',()=>{
  const servants=Array.from<string>(referenceSevenServants); servants[3]='servant.shakespeare';
  const room=createMatchRoom({seed:63,hostClientId:'seat-1',preserveRosterOrder:true,startingMasterIds:referenceSevenMasters,startingServantIds:servants});
  for(let seat=1;seat<=7;seat++){const id='seat-'+seat;if(seat>1)room.joinRoom({clientId:id,displayName:id});room.selectSeat(id,seat);}
  room.joinRoom({clientId:'watcher',displayName:'Watcher',role:'spectator'});
  room.startMatch('seat-1'); finishOpening(room.session!);
  for(const [client,player] of [['seat-4','p4'],['seat-1','p1'],['watcher','spectator:watcher']] as const){
    const remote=projectRemoteRoomFixture(room.getProjection(client))!.self.ownAscensionPreview;
    const local=projectSevenAuthoringSessionFixture(room.session!,player).self.ownAscensionPreview;
    if(player==='p4'){
      expect(remote).toMatchObject({definitionId:'master.maiya.skill.ascension',rulesText:expect.any(String),imageUrl:expect.stringMatching(/\.png$/)});
      expect(local).toEqual(remote);
    }else{expect(local).toBeUndefined();expect(remote).toBeUndefined();}
  }
});

it('labels Sion training actions with specific Chaldea school names',()=>{
  const projection=buildProjection();
  const room=createMatchRoom({seed:8832,hostClientId:'sion-label-test'});
  room.selectSeat('sion-label-test',1);
  room.startMatch('sion-label-test');
  const match=projection.match!;
  match.contentPack=room.getProjection('sion-label-test').match!.contentPack;
  match.view.cards=[{instanceId:'sion-s1',definitionId:'master.sion.skill.s1',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',publiclyVisible:true}];
  match.view.legalActions=[
    {type:'activate_ability',cardInstanceId:'sion-s1',abilityId:'sion.s1.train-library'},
    {type:'activate_ability',cardInstanceId:'sion-s1',abilityId:'sion.s1.release-cafeteria'},
    {type:'activate_ability',cardInstanceId:'sion-s1',abilityId:'sion.s1.train-gym'},
  ];
  const fixture=projectRemoteRoomFixture(projection)!;
  expect(fixture.availableActions.map(a=>a.label)).toEqual([
    expect.stringContaining('实战训练 · 图书馆'),
    expect.stringContaining('实战训练 · 食堂'),
    expect.stringContaining('实战训练 · 体育馆'),
  ]);
});
it('shows the authorized Benkei copied artwork without replacing copied +3 text or exposing an opaque copy',()=>{
 const projection=buildProjection(), match=projection.match!;
 match.contentPack={id:contentLibrary.pack.id,version:contentLibrary.pack.version,definitionHash:contentLibrary.rules.definitionHash};
 const original='servant.diarmuid.skill.sc-diarmuid-3',source='servant.benkei.skill.sc-benkei-3';
 const face={instanceId:'skill-copy-13',definitionId:source,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill' as const,
   copiedSkillArtDefinitionId:original,effectiveName:'\u590d\u5236\u00b7\u8fea\u5362\u6728\u591a',grantedRulesText:'\u884c\u52a8\u9636\u6bb5\uff1a+3\u5408\u8ba1\u5a01\u529b\n\u6bcf\u5c40\u6e38\u620f\u9650\u4e00\u6b21'};
 const art=resolveCardImageUrl({definitionId:original,cardType:'servant_skill'});
 expect(art).not.toBe(resolveCardImageUrl({definitionId:source,cardType:'servant_skill'}));
 const card=()=>projectRemoteRoomFixture(projection)!.cards.find(c=>c.instanceId===face.instanceId);
 match.view.cards=[face];
 expect(card()).toMatchObject({definitionId:source,name:face.effectiveName,imageUrl:art,rulesSummaryZh:face.grantedRulesText});
 match.view.cards=[{...face,copiedSkillArtDefinitionId:undefined}];
 expect(card()?.imageUrl).not.toBe(art);
 match.view.cards=[{...face,ownerPlayerId:'p2',faceDown:true,definitionId:undefined}];
 expect(card()?.imageUrl).not.toBe(art);
 expect(card()?.name).not.toBe(face.effectiveName);
 projection.viewer={clientId:'spectator',role:'spectator',isHost:false};
 match.view.cards=[{...face,zone:'attack_area',publiclyVisible:true}];
 expect(card()).toMatchObject({imageUrl:art,rulesSummaryZh:face.grantedRulesText});
 match.contentPack={...match.contentPack,definitionHash:'other-catalog'};
 expect(card()?.imageUrl).not.toBe(art);
});

it('projects converted current face from the authorized definition without changing physical identity or exposing opaque cards',()=>{
 const projection=buildProjection();
 projection.match!.contentPack={id:contentLibrary.pack.id,version:contentLibrary.pack.version,definitionHash:contentLibrary.rules.definitionHash};
 projection.match!.view.cards=[{instanceId:'converted-basic',definitionId:'basic.strength.4',effectiveDefinitionId:'basic.luck',effectiveName:'\u5e78\u8fd0',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',publiclyVisible:true},
 {instanceId:'opaque-attack',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'attack_area',faceDown:true,publiclyVisible:false}];
 const fixture=projectRemoteRoomFixture(projection)!;
 const card=fixture.cards.find(c=>c.instanceId==='converted-basic')!;expect(card.definitionId).toBe('basic.strength.4');expect(card.name).toBe('\u5e78\u8fd0');
 expect(card.cost).toBe(contentLibrary.rules.cards['basic.luck'].cardFace.cost);expect(card.imageUrl).toBeTruthy();
 const opaque=fixture.cards.find(c=>c.instanceId==='opaque-attack')!;expect(opaque.definitionId).toBe('opaque-attack');expect(opaque.imageUrl).toBeUndefined();
});
