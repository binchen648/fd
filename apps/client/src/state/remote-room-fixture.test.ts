import { referenceOpeningMasterIds } from '../test/reference-opening-masters';
import { finishOpening } from '../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup, afterRoomKiritsuguSetup } from '../../../../packages/rules/src/__tests__/kiritsugu-fixture-opening';
import {expect,it}from'vitest';
import {createMatchRoom}from'@fd/rules/match-room';
import {projectRemoteRoomFixture}from'./remote-room-fixture';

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
  const owner=room.getProjection('seat-1').match!.priorityPlayerId;
  const client=room.getProjection('seat-1').seats.find(seat=>seat.playerId===owner)!.clientId!;
  const action=room.getProjection(client).match!.view.legalActions.find(action=>action.type==='decline_this_window')!;
  expect(action).toBeDefined();expect(room.dispatchClientCommand(client,action).ok).toBe(true);
 }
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
  const room = createMatchRoom({ seed: 20260905, hostClientId: 'seat-1' });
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
 expect(projectRemoteRoomFixture(projection)!.cards).toHaveLength(0);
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
