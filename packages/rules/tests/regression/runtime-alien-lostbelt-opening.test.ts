import { expect, it } from 'vitest';
import { climaxSituations, situationById } from '../../src/core/match-situations';
import { ALIEN_CLIMAX_IDS } from '../../src/ability/olga-olive-branch';

it('registers the three genuine Lostbelt climax descriptions without changing the default climax list',()=>{
  expect(climaxSituations.map(item=>item.id)).toEqual(['situation.fate_night','situation.gate_of_hell','situation.heavens_cup']);
  const cards=ALIEN_CLIMAX_IDS.map(id=>situationById.get(id));
  expect(cards.map(row=>row&&[row.name,row.mana,row.minimumRemainingPlayers])).toEqual([
    ['白纸化',4,4],['异闻带扩张',4,3],['空想树',6,2],
  ]);
  expect(cards[0]?.extraEvents?.map(x=>x.locationId)).toEqual(['miyama_town','shinto']);
  expect(cards.slice(1).map(x=>x?.extraEvents?.map(y=>y.locationId))).toEqual([['miyama_town'],['miyama_town','miyama_town']]);
  for(const row of cards.slice(1)){
    expect(row?.closedLocations).toEqual(['shinto','recon']);
    expect(row?.deploymentLimitOnly).toEqual({magic_workshop:1});
  }
});

it('exposes only a complete server-private dedicated pile and selects the dedicated opening slots', async () => {
  const { createLostbeltEventPile, drawLostbeltEvent, lostbeltOpeningEventSlots, validLostbeltEventPile, LOSTBELT_EVENT_IDS } =
    await import('../../src/core/alien-lostbelt-event-pile');
  const pile = createLostbeltEventPile();
  expect(pile.remaining).toHaveLength(8);
  expect(new Set(pile.remaining)).toEqual(new Set(LOSTBELT_EVENT_IDS));
  const expected = [...pile.remaining];
  const seededState = { lostbeltEventPile: pile };
  expect(validLostbeltEventPile(pile)).toBe(true);
  expect(drawLostbeltEvent(seededState)).toBe(expected[0]);
  const restored = JSON.parse(JSON.stringify(seededState));
  expect(validLostbeltEventPile(restored.lostbeltEventPile)).toBe(true);
  expect(drawLostbeltEvent(restored)).toBe(expected[1]);
  expect(validLostbeltEventPile({ ...pile, remaining: [expected[0], ...pile.remaining] })).toBe(false);
  expect(validLostbeltEventPile({ ...pile, remaining: ['event.india.fake', ...pile.remaining.slice(1)] })).toBe(false);
  expect(lostbeltOpeningEventSlots(ALIEN_CLIMAX_IDS[0])).toBeUndefined();
  expect(lostbeltOpeningEventSlots(ALIEN_CLIMAX_IDS[1])).toHaveLength(2);
  expect(lostbeltOpeningEventSlots(ALIEN_CLIMAX_IDS[2])).toEqual([
    {locationId:'miyama_town', visibility:'public', dedicatedLostbelt:true},
    {locationId:'miyama_town', visibility:'public', dedicatedLostbelt:true, extraSituationId:ALIEN_CLIMAX_IDS[2]},
    {locationId:'miyama_town', visibility:'public', dedicatedLostbelt:true, extraSituationId:ALIEN_CLIMAX_IDS[2]},
  ]);
});

it('keeps the dedicated draw order out of raw owner, opponent, spectator projections (including their history)', async () => {
  const [{ MatchSession }, { createLostbeltEventPile }] = await Promise.all([
    import('../../src/match-session'),import('../../src/core/alien-lostbelt-event-pile'),
  ]);
  const session = new MatchSession({ seed: 31 });
  session.state.lostbeltEventPile = createLostbeltEventPile();
  const order = [...session.state.lostbeltEventPile.remaining];
  for (const audience of ['p1', 'p2', 'spectator:lostbelt-fixture']) {
    const raw = JSON.stringify(session.getClientProjection(audience));
    expect(raw).not.toContain('lostbeltEventPile');
    expect(order.every(id => !raw.includes(id))).toBe(true);
  }
});

it('keeps old saves compatible and restores the released private pile without consuming a card', async () => {
  const [{ MatchSession, restoreMatchSession }, { createLostbeltEventPile }] = await Promise.all([
    import('../../src/match-session'),import('../../src/core/alien-lostbelt-event-pile'),
  ]);
  const session = new MatchSession({ seed: 31, persistenceSecret: 'private-pile-foundation-fixture' });
  const config = { persistenceSecret: 'private-pile-foundation-fixture' };
  expect(restoreMatchSession(session.serializeSession(), config).state.lostbeltEventPile).toBeUndefined();
  session.state.lostbeltEventPile = createLostbeltEventPile();
  const original = [...session.state.lostbeltEventPile.remaining];
  const restored=restoreMatchSession(session.serializeSession(), config);
  expect(restored.state.lostbeltEventPile).toEqual({version:1,remaining:original,drawn:[]});
  expect(session.state.lostbeltEventPile.remaining).toEqual(original);
});

it('copies the private pile into the real DO candidate without consuming the published state', async () => {
  const [{ MatchSession }, { cloneDoExecutionState }, { createLostbeltEventPile, drawLostbeltEvent }] = await Promise.all([
    import('../../src/match-session'),import('../../src/do-incremental-capture'),import('../../src/core/alien-lostbelt-event-pile'),
  ]);
  const session = new MatchSession({ seed: 31 });
  const pile = createLostbeltEventPile();
  session.state.lostbeltEventPile = pile;
  const candidate = cloneDoExecutionState(session.state,true)!;
  const expected = [...pile.remaining];
  expect(candidate.lostbeltEventPile).toEqual(pile);
  expect(drawLostbeltEvent(candidate)).toBe(expected[0]);
  expect(pile.remaining).toEqual(expected);
  expect(pile.drawn).toEqual([]);
  expect(candidate.lostbeltEventPile?.drawn).toEqual([expected[0]]);
});
