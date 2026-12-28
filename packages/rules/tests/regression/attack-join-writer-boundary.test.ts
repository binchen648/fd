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
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { hasCurrentRoundAttackEntry,joinAttackArea } from '../../src/ability/attack-entry-facts';
it('commits Maiya’s physical support to its new controller once and restores without a play or new receipt',()=>{
  const auth={persistenceSecret:'join-fixture',persistenceScope:'join-fixture'};
  const session=createMatchSession({...auth,startingMasterIds:referenceSevenMasters,seed:20260909,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  finishOpening(session);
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
it('rejects a mover that swaps the physical entity instead of moving it',()=>{
  const session=createMatchSession({seed:20260909,startingMasterIds:referenceSevenMasters});
  const s=session.state, card=s.cards.find(c=>c.zone==='skill')!, ix=s.cards.indexOf(card);
  expect(()=>joinAttackArea(s,card,{move:()=>{
    card.zone='attack_area';s.cards[ix]={...card};
    return 1;
  }})).toThrow();
  expect(hasCurrentRoundAttackEntry(s,s.cards[ix]!,false)).toBe(false);
});
import ts from 'typescript';

// Inspect operation + lexical function + switch case (not a per-file exemption).
function attackWrites(file:string,text:string):string[] {
  const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true);
  const hits:string[]=[];
  const literal=(node:ts.Node|undefined):boolean=>!!node && ts.isStringLiteralLike(node)&&node.text==='attack_area';
  const visit=(node:ts.Node,fn:string,clause:string)=>{
    if(ts.isFunctionDeclaration(node)&&node.name){fn=node.name.text;clause='';}
    if(ts.isCaseClause(node))clause=node.expression.getText(source).replace(/^['"]|['"]$/g,'');
    const hit=(op:string)=>hits.push([file,fn,clause,op].join(':'));
    if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.EqualsToken&&ts.isPropertyAccessExpression(node.left)&&node.left.name.text==='zone'&&literal(node.right))hit('assign:'+node.left.expression.getText(source));
    if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='moveCard'&&literal(node.arguments[2])) hit('move:'+node.arguments[1]?.getText(source));
    if(ts.isObjectLiteralExpression(node)){
      const props=node.properties.map(p=>p.name?.getText(source));
      const zone=node.properties.find(p=>ts.isPropertyAssignment(p)&&p.name.getText(source)==='zone');
      const call=ts.isCallExpression(node.parent)?node.parent:undefined;
      const pushed=!!call && ts.isPropertyAccessExpression(call.expression)&&call.expression.name.text==='push'&&/\.cards$/.test(call.expression.expression.getText(source));
      if(zone&&ts.isPropertyAssignment(zone)&&literal(zone.initializer)&&(props.includes('instanceId')||pushed)){
        if(!call || call.expression.getText(source)!=='joinGeneratedAttack')hit('birth:'+ (pushed?'push':'entity'));
      }
    }
    ts.forEachChild(node,c=>visit(c,fn,clause));
  };
  visit(source,'','');return hits;
}
it('does not introduce direct literal moves or newborn attack entities outside the reviewed activation-only semantics',()=>{
  const samples="function newJoin(){moveCard(s,id,'attack_area');s.cards.push({zone:'attack_area'});const c={instanceId:id,zone:'attack_area'};s.cards.push(c);}";
  expect(attackWrites('sample.ts',samples)).toEqual(['sample.ts:newJoin::move:id','sample.ts:newJoin::birth:push','sample.ts:newJoin::birth:entity']);
  const allowed=new Set([
    'ability/interpreter.ts:resolveEffectMutable:activate_source_skill_and_gain_first_activation_round_vp:move:ctx.sourceCardId',
    'ability/interpreter.ts:resolveEffectMutable:molay_friday_after_loss:move:source.instanceId',
    'ability/attack-entry-facts.ts:joinAttackArea::assign:card',
    'ability/interpreter.ts:resolveEffectMutable:temporarily_remove_attack_and_place_hand_card:assign:placeCard',
    'ability/interpreter.ts:createMolayOuterLife::birth:push',
    'ability/interpreter.ts:activateTemporaryAttack::birth:entity',
    'ability/superior-firepower.ts:createSuperiorFirepowerCopy::birth:push',
  ]);
  const extra:string[]=[];
  for(const file of files(dir).filter(f=>!f.includes('__tests__'))){
    const src=readFileSync(file,'utf8');if(!src.includes('attack_area'))continue;
    const path=file.replaceAll('\\','/').slice(dir.length+1);
    for(const hit of attackWrites(path,src)) if(!allowed.delete(hit))extra.push(hit);
  }
  expect(extra).toEqual([]);
});
import {resolveExtendedEffect} from '../../src/ability/extended-effects';
it.each(['missing','eliminated'] as const)('does not reveal, attach or mark Maiya support after a %s target in the secondary executor',kind=>{
  const s=createMatchSession({seed:20260909,startingMasterIds:referenceSevenMasters}).state;
  const source=s.cards.find(c=>c.definitionId==='master.maiya.skill.military')!,r=s.abilityRuntime!;
  const ability=r.pack.cards[source.definitionId]!.abilities.find(a=>a.id==='military.attach-support-shot')!;
  const effect=ability.effects.find(e=>e.type==='attach_card_to_player_attack')!;
  const target=s.players.find(p=>p.id!==source.ownerPlayerId)!;
  if(kind==='eliminated')target.status='eliminated';
  const before=JSON.stringify(s);
  resolveExtendedEffect(s,source.ownerPlayerId,effect,{sourceCardId:source.instanceId,abilityId:ability.id,selections:{supported_player:[kind==='missing'?'not-a-seat':target.id]}});
  expect(JSON.stringify(s)===before).toBe(true);
});
