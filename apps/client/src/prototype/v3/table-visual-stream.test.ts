import { expect, it } from 'vitest';
import type { ProjectedVisualEvent } from '@fd/rules/match-session';
import { TableVisualStream } from './table-visual-stream';
import { effectHistory } from './ActionGuide';

const event = (seq:number, kind:ProjectedVisualEvent['kind']='resource_delta'):ProjectedVisualEvent => ({
  seq, kind, eventId:'e'+seq, chainId:'chain', nodeId:'node', actorPlayerId:'p1',
  ...(kind === 'resource_delta' ? { resource:'MANA',delta:seq } : {}),
  ...(kind === 'chain_node_updated' ? { resolutionStatus:'resolved' } : {}),
});

it('silently anchors a truncated snapshot; preserves real deltas across sequence holes', () => {
  const stream = new TableVisualStream();
  const old = Array.from({length:40},(_,i) => event(60+i));
  expect(stream.ingest('a',old,101).fresh).toEqual([]);
  const batch = [event(150),event(121,'ability_activated'),event(130),event(105,'ability_activated'),
    event(102),event(150),event(165,'chain_node_updated'),event(166,'chain_node_updated')];
  const next = stream.ingest('a',batch,170);
  expect(next.fresh.map(x=>x.seq)).toEqual([102,105,130,150,165]);
  expect(next.terminals).toEqual([event(165,'chain_node_updated')]);
  expect(effectHistory(batch,new Map([['p1','你']]))).toEqual(['你 · 魔力 +102','你 · 魔力 +130','你 · 魔力 +150']);
  expect(stream.ingest('a',[...batch,{...event(150),seq:175}],175).fresh).toEqual([]);
});

it('resets hidden and empty frames without leaking old activations across views and rewinds', () => {
  const stream = new TableVisualStream();
  const a=event(8,'ability_activated');
  stream.ingest('a',[],3);
  expect(stream.ingest('a',[a],9).fresh).toEqual([a]);
  expect(stream.ingest('a',[],10).reset).toBe(false);
  expect(stream.ingest('a',[],0)).toEqual({reset:true,fresh:[],terminals:[]});
  expect(stream.ingest('a',[a],8).fresh).toEqual([a]);
  expect(stream.ingest('b',[a],8)).toEqual({reset:true,fresh:[],terminals:[]});
  expect(stream.ingest('b',[event(2)],2).reset).toBe(true);
  expect(stream.ingest('b',[a],8).fresh).toEqual([a]);
});

it('requires terminal evidence and never assumes a decision closing succeeded', () => {
  const stream = new TableVisualStream();
  stream.ingest('a',[]);
  expect(stream.ingest('a',[event(4),{...event(5,'chain_node_updated'),resolutionStatus:'waiting'}]).terminals).toEqual([]);
  expect(stream.ingest('a',[{...event(6,'chain_node_updated'),resolutionStatus:'declined'}]).terminals[0]?.resolutionStatus).toBe('declined');
});
