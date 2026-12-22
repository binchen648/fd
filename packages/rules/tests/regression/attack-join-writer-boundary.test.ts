import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
const dir='packages/rules/src';
function files(root:string):string[] {
  return readdirSync(root,{withFileTypes:true}).flatMap(f=>f.isDirectory()? files(join(root,f.name)):f.name.endsWith('.ts')?[join(root,f.name)]:[]);
}
it('confines raw join facts to the physical attack-entry writer, separate from activation',()=>{
  const bypass=files(dir).filter(f=>!f.endsWith('attack-entry-facts.ts') && /\brecordAttackEntry\([^;]*?,\s*['"]join['"]\s*\)/.test(readFileSync(f,'utf8')));
  expect(bypass).toEqual([]);
});
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { hasCurrentRoundAttackEntry,joinAttackArea } from '../../src/ability/attack-entry-facts';
it('commits Maiya’s physical support to its new controller once and restores without a play or new receipt',()=>{
  const auth={persistenceSecret:'join-fixture',persistenceScope:'join-fixture'};
  const session=createMatchSession({...auth,startingMasterIds:referenceSevenMasters,seed:20260909,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  const s=session.state,r=s.abilityRuntime!,p=s.players.find(p=>p.masterCardId==='master.maiya')!;
  const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='master.maiya.skill.military')!;
  const shot=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='master.maiya.deck.support-shot')!;
  p.locationId='recon';p.mana=6;s.round.activePhase='advance';s.round.prioritySeat=p.seat;r.hostRequests=[];r.responseWindows=[];delete r.pendingDecision;
  expect(session.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'military.attach-support-shot'}).ok).toBe(true);
  const pick=session.getPlayerView(p.id).legalActions.find(a=>a.type==='choose_target'&&a.candidates.includes('p2'))!;
  if(pick.type!=='choose_target')throw new Error('Missing support target');
  expect(session.dispatchPlayerAction('p2',{type:'choose_target',decisionId:pick.decisionId,selectedIds:['p2']}).ok).toBe(false);
  expect(shot.zone).toBe('skill');
  expect(session.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:pick.decisionId,selectedIds:['p2']}).ok).toBe(true);
  const actual=s.cards.find(c=>c.instanceId===shot.instanceId)!;
  expect(actual).toMatchObject({zone:'attack_area',ownerPlayerId:p.id,controllerPlayerId:'p2',visibility:{scope:'public'}});
  expect(hasCurrentRoundAttackEntry(s,actual,false)).toBe(true);
  expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===actual.instanceId)??false).toBe(false);
  const before=JSON.stringify(s.abilityRuntime!.abilityUsage);
  expect(joinAttackArea(s,actual,{controllerId:p.id})).toBe(0);
  expect(actual.controllerPlayerId).toBe('p2');
  expect(JSON.stringify(s.abilityRuntime!.abilityUsage)).toBe(before);
  const recovered=restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),auth);
  expect(hasCurrentRoundAttackEntry(recovered.state,recovered.state.cards.find(c=>c.instanceId===actual.instanceId)!,false)).toBe(true);
  expect(recovered.state.abilityRuntime!.abilityUsage).toEqual(s.abilityRuntime!.abilityUsage);
  for(const viewer of [p.id,'p2','spectator:join-test']) {
    expect(JSON.stringify(recovered.projectToClientState(viewer))).not.toContain('neutral-attack-entry:');
  }
  // Exercise the actual settlement hook without simulating six unrelated seats.
  const cleanup=recovered as unknown as {returnRoundEndAttachedCards():void};
  cleanup.returnRoundEndAttachedCards();
  expect(recovered.state.cards.find(c=>c.instanceId===actual.instanceId)).toMatchObject({zone:'skill',controllerPlayerId:p.id,ownerPlayerId:p.id});
  const saved=JSON.stringify(recovered.serializeSession());
  cleanup.returnRoundEndAttachedCards();
  expect(JSON.stringify(recovered.serializeSession())).toBe(saved);
});
it('forbids new direct attack-zone assignments outside the writer and the existing activation-only replacement',()=>{
  const direct=/\b\w+\.zone\s*=\s*['"]attack_area['"]/g;
  const assignments=files(dir).filter(f=>!f.includes('__tests__')&&!f.endsWith('attack-entry-facts.ts')).flatMap(f=>
    [...readFileSync(f,'utf8').matchAll(direct)].map(([assignment])=>[f.replaceAll('\\','/'),assignment]));
  // This native replacement activates the replacement card; it is not a join or ordinary play.
  if(assignments.length) expect(assignments).toEqual([['packages/rules/src/ability/interpreter.ts',"placeCard.zone = 'attack_area'"]]);
});
