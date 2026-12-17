import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createMatchRoom, type MatchRoomProjection } from '@fd/rules/match-room';
import { projectRemoteRoomFixture } from './remote-room-fixture';

const previousHash='0a9ba8c8d5a4eca8cf8456c4fcbe01016110bf9aa2e4c5690f82cfe935990d5c';
const historicHash='b5bc7f600b2903060ab037f9e9fb551c74a8b356b7e5884823b7f7889cf81478';
const oldSummary='基础攻击（本房旧规则） · 迅捷 · 基础威力 7';
const currentSummary='攻击牌 · 迅捷 · 基础威力 7';
const regularSummary='基础攻击 · 迅捷 · 基础威力 5';

it('labels only the exact registered old pack identities, sharing the visible attack and history label',()=>{
 const room=createMatchRoom({hostClientId:'host',seed:73});
 room.selectSeat('host',1);
 room.startMatch('host');
 const wire=room.getProjection('host');
 const m=wire.match!;
 const currentIdentity=m.contentPack;
 // Unit control for the adapter contract; the signed historical room lives in the local probe below.
 m.view.cards=[
  {instanceId:'published-q7',definitionId:'card.cardq5',ownerPlayerId:'p1',zone:'attack_area',publiclyVisible:true},
  {instanceId:'opaque',definitionId:'card.cardq5',ownerPlayerId:'p2',zone:'attack_area',faceDown:true},
 ];
 m.view.exposedIntelByPlayer={p1:[{instanceId:'published-q7',definitionId:'card.cardq5',ownerPlayerId:'p1',scope:'public',firstExposedRound:1}]};
 function snapshot(summary:string) {
  const view=projectRemoteRoomFixture(wire)!;
  expect(view.cards.find(card=>card.instanceId==='published-q7')).toMatchObject({rulesSummaryZh:summary,power:7,cost:3,keywords:['迅捷']});
  expect(view.exposedIntelByPlayer?.p1?.[0]?.rulesSummaryZh).toBe(summary);
  const covered=view.cards.find(card=>card.instanceId==='opaque')!;
  expect(covered).toMatchObject({name:'暗置卡',definitionId:'opaque'});
  expect(covered.imageUrl).toBeUndefined();
  expect(covered.power).toBeUndefined();
  expect(covered.cost).toBeUndefined();
  expect(covered.rulesSummaryZh).not.toContain('基础攻击');
 }
 for(const definitionHash of [previousHash,historicHash]){
  m.contentPack={id:'fd-playtest-v1',version:1,definitionHash};
  snapshot(oldSummary);
 }
 for(const contentPack of [
  currentIdentity,
  {id:'fd-playtest-v1',version:1,definitionHash:'unknown'},
  {id:'fd-playtest-v1',version:2,definitionHash:previousHash},
  {id:'another-pack',version:1,definitionHash:previousHash},
  undefined
 ]){
  m.contentPack=contentPack as typeof m.contentPack;
  snapshot(currentSummary);
 }
});

type Views = Record<'seat-1'|'seat-2'|'watcher', MatchRoomProjection>;
const signedProbe=process.env.FD_NUMERIC_LABEL_WIRE;
it.skipIf(!signedProbe)('redacts dark cards and honors each authoritative numeric label after genuine old/new signed saves and replay',()=>{
 const rows=JSON.parse(readFileSync(signedProbe!,'utf8')) as {ids:{bright:string;dark:string;regular:string};old:Views;replay:Views;current:Views};
 expect(rows.old['seat-1'].match?.contentPack.definitionHash).toBe(previousHash);
 expect(rows.replay['seat-1'].match?.contentPack.definitionHash).toBe(previousHash);
 expect(rows.current['seat-1'].match?.contentPack.definitionHash).not.toBe(previousHash);
 const checks=[[rows.old,oldSummary],[rows.replay,oldSummary],[rows.current,currentSummary]] as const;
 const graphics=new Set<string|undefined>();
 for(const [wires,summary] of checks){
  for(const id of ['seat-1','seat-2','watcher'] as const){
   const wire=wires[id];
   const view=projectRemoteRoomFixture(wire)!;
   const bright=view.cards.find(c=>c.instanceId===rows.ids.bright)!;
   expect(bright).toMatchObject({definitionId:'card.cardq5',rulesSummaryZh:summary,power:7,cost:3,keywords:['迅捷']});
   expect(bright.imageUrl).toContain('basic-agility-7.png');
   graphics.add(bright.imageUrl);
   expect(view.exposedIntelByPlayer?.p1?.find(c=>c.instanceId===bright.instanceId)?.rulesSummaryZh).toBe(summary);
   expect(view.cards.find(c=>c.instanceId===rows.ids.regular)).toMatchObject({rulesSummaryZh:regularSummary,power:5,cost:1,keywords:['迅捷']});
   if(id!=='seat-1'){
    expect(JSON.stringify(view)).not.toContain(rows.ids.dark);
    const shadow=wire.match!.view.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='attack_area'&&c.faceDown&&!c.definitionId);
    expect(shadow).toBeDefined();
    const covered=view.cards.find(c=>c.instanceId===shadow!.instanceId)!;
    expect(covered).toMatchObject({name:'暗置卡',definitionId:shadow!.instanceId});
    expect(covered.imageUrl).toBeUndefined();
    expect(covered.power).toBeUndefined();
    expect(covered.cost).toBeUndefined();
    expect(covered.rulesSummaryZh).not.toContain('基础攻击');
   }
  }
 }
 expect(graphics.size).toBe(1);
});
