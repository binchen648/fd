import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import generated from '../../../../data/generated/fd-playtest-v1.content-library.json';
import packManifest from '../../../../data/packs/fd-playtest-v1/pack.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

it('selects Akiha from the actual default pool and signs seven-seat opening state with only her real starting cards',()=>{
  expect(generated.masters.some(entry=>entry.id==='master.akiha')).toBe(true);
  const approvedServantIds=[...packManifest.servantFiles,...(packManifest.authoringServantFiles??[])]
    .map((file:string)=>JSON.parse(readFileSync(resolve(process.cwd(),file),'utf8')).id as string);
  expect(new Set(generated.servants.map(servant=>servant.id)).size).toBe(generated.servants.length);
  expect(generated.servants.map(servant=>servant.id).sort()).toEqual([...approvedServantIds].sort());
  expect(generated.servants.length).toBeGreaterThanOrEqual(108);
  const id='master.akiha';
  expect(generated.masters.map(master=>master.id)).toContain(id);
  expect(generated.rules.characters[id]?.cardIds.filter(card=>card.startsWith(id+'.skill.')).sort()).toEqual(
    ['ascension','s1','s1a','s2','s3'].map(s=>id+'.skill.'+s));
  expect(generated.rules.cards[id+'.skill.ascension']).toMatchObject({initialPlacement:'outside_game',playKind:'attack',destinationZone:'attack_area'});
  const selected=[id,'master.kayneth','master.shinji','master.maiya','master.gatou','master.irisviel','master.olga-marie'];
  const servants=Object.values(generated.rules.characters).filter(c=>c.kind==='servant').slice(0,7).map(c=>c.id);
  const auth={persistenceSecret:'fd-master23-production-akiha-proof',persistenceScope:'fd-master23-production-akiha'};
  const session=createMatchSession({...auth,seed:72,startingMasterIds:selected,startingServantIds:servants,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  expect(session.state.players.map(p=>p.masterCardId).sort()).toEqual([...selected].sort());
  const akiha=session.state.players.find(p=>p.masterCardId===id)!;
  expect(akiha.commandSpells).toBe(3);
  const originals=session.state.cards.filter(c=>c.ownerPlayerId===akiha.id&&c.definitionId.startsWith(id+'.skill.'));
  expect(originals.map(c=>c.definitionId).sort()).toEqual(['s1','s1a','s2','s3'].map(s=>id+'.skill.'+s));
  expect(session.state.cards.some(c=>c.definitionId===id+'.skill.ascension')).toBe(false);
  expect(originals.every(c=>c.zone==='skill')).toBe(true);
  const restored=restoreMatchSession(session.serializeSession(),auth);
  expect(restored.state.players.find(p=>p.id===akiha.id)).toMatchObject({masterCardId:id,commandSpells:3});
  expect(restored.state.cards.filter(c=>c.ownerPlayerId===akiha.id&&c.definitionId.startsWith(id+'.skill.')).map(c=>c.instanceId).sort()).toEqual(originals.map(c=>c.instanceId).sort());
});
