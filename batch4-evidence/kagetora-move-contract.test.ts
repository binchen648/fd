
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
const read=(file:string)=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
const s1=read('./kagetora-bishamonten.partial.json'),s2=read('./kagetora-biten.partial.json');
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'b4-kagetora-move',persistenceScope:'b4:kagetora-move'};
const moveId='sc-kagetora-2.after-move-probe';
const target={id:'move-attack',type:'card_instance',scope:{zone:'hand',owner:'controller',controller:'self'},
 count:{min:1,max:1},visibility:'private_to_controller',constraints:[{type:'is_attack'}]};
const probe={id:moveId,kind:'optional_trigger',printedClause:'被动：当你移动之后，你可以打出一张攻击。',
 activation:{trigger:'after_controller_enters_location'},
 conditions:[{type:'event_player_is_controller'},{type:'source_card_in_zone',zone:'skill'},{type:'exists_target',targetRef:target.id}],
 targets:[target],effects:[{type:'play_selected_cards',target:target.id,face:'face_up'}],
 responseWindow:{opens:'after_controller_enters_location',order:'turn_order',passBehavior:'decline_this_window'},
 execution:{mode:'automatic'}};
type Match=ReturnType<typeof createMatchSession>;
type Command=Parameters<Match['dispatchPlayerAction']>[1];
const ok=(m:Match,a:Command,player='p1')=>{const r=m.dispatchPlayerAction(player,a);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
function setup(useProbe=false,faceDown=false,useNative=false){
 const raw=useNative?s2:useProbe?{...s2,cards:[{...s2.cards[0],abilities:[...s2.cards[0].abilities.filter((a:{id:string})=>a.id!=="sc-kagetora-2.after-move"),faceDown?{...probe,effects:[{...probe.effects[0],face:"face_down"}]}:probe]}]}:s1;
 const loaded=loadAuthoringJson(raw);expect(loaded.report).toEqual([]);
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,b=s.abilityRuntime!.pack;
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.players[0]!.servantCardId=raw.id;s.players[0]!.mana=12;s.players[0]!.locationId=useProbe?'magic_workshop':'shinto';
 s.cards=s.cards.filter(c=>c.ownerPlayerId!=='p1'||!['hand','skill','attack_area','field'].includes(c.zone));
 const b1=b.cards['card.cardb1']!;
 const candidate={...b1,id:'fixture.kagetora-paid-attack',cardFace:{...b1.cardFace,cost:2,basePower:5}};
 s.cards.push({instanceId:'source',definitionId:raw.cards[0].id,zone:'skill',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
 {instanceId:'hand',definitionId:candidate.id,zone:'hand',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...b,cards:{...b.cards,...loaded.cards,[candidate.id]:candidate},characters:{...b.characters,...loaded.characters}});
 initializeActionTurns(s);return m;
}
it('Bishamonten pays 3, reveals on real face-up play, and survives signed restore',()=>{
 const m=setup();ok(m,{type:'skip_normal_move'});ok(m,{type:'stage_attack_card',cardInstanceId:'source'});
 ok(m,{type:'stage_attack_card',cardInstanceId:'hand'});
 expect(m.state.abilityRuntime!.revealedServants).not.toContain('p1');
 ok(m,{type:'confirm_staged_attack'});
 expect(m.state.abilityRuntime!.cardState.source?.paidManaOnPlay).toBe(3);
 const r=restoreMatchSession(m.serializeSession(),cfg).state.abilityRuntime!;
 expect(r.revealedServants).toContain('p1');
});
it.each([false,true])('old fixed-face hand-play route offers a genuinely moved owner a paid extra play (dark=%s)',faceDown=>{
 const m=setup(true,faceDown);
 ok(m,{type:'normal_move',locationId:'recon'});
 const w=m.state.abilityRuntime!.responseWindows[0]!;
 const a=m.getPlayerView('p1').legalActions.find(x=>x.type==='resolve_response'&&'abilityId' in x&&x.abilityId===moveId);
 expect(w?.choices.some(c=>c.abilityId===moveId)).toBe(true);expect(a).toBeDefined();
 const off=restoreMatchSession(m.serializeSession(),cfg);
 ok(off,{type:'decline_this_window',windowId:w.id});
 expect(off.state.cards.find(c=>c.instanceId==='hand')?.zone).toBe('hand');
 const paid=m.state.players[0]!.mana;
 expect(m.dispatchPlayerAction('p2',a!).ok).toBe(false);
 ok(m,a!);
 const d=m.state.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toEqual(['hand']);
 ok(m,{type:'choose_target',decisionId:d.id,selectedIds:['hand']});
 expect(m.state.players[0]!.mana).toBe(paid-(faceDown?0:2));
 expect(m.state.abilityRuntime!.cardState.hand).toMatchObject({faceDown,paidManaOnPlay:faceDown?0:2});
});
it('a same-location entry currently passes the probe; do not admit it as genuinely moved',()=>{
 const m=setup(true);
 processAbilityEvent(m.state,{id:'b4-same-location-probe',type:'after_controller_enters_location',playerId:'p1',locationId:'magic_workshop',locationChanged:false});
 expect(m.state.abilityRuntime!.responseWindows[0]?.choices.some(c=>c.abilityId===moveId)).toBe(true);
});
it('the approved existing dual-zone contract for the on-play power cap does not also license the movement clause',()=>{
 const dual={...probe,targets:[{...target,scope:{...target.scope,zone:['hand','skill']}}]};
 const loaded=loadAuthoringJson({...s2,cards:[{...s2.cards[0],abilities:[...s2.cards[0].abilities,dual]}]});
 expect(JSON.stringify(loaded.report)).toContain('requires a declared hand-card target');
});

const afterMove='sc-kagetora-2.after-move';
function moveChoice(m:Match){
 return m.getPlayerView('p1').legalActions.find(a=>a.type==='resolve_response'&&'abilityId' in a&&a.abilityId===afterMove);
}
it.each(['明置','暗置','放弃'] as const)('Biten native movement, privacy and signed resume: %s',face=>{
 let m=setup(true,false,true);
 ok(m,{type:'normal_move',locationId:'recon'});
 const r=m.state.abilityRuntime!,w=r.responseWindows[0]!;
 const cmd=moveChoice(m);
 expect(cmd).toBeDefined();expect(w.choices.map(c=>c.abilityId)).toEqual([afterMove]);
 expect(m.getPlayerView('p2').cards.some(c=>c.definitionId===s2.cards[0].id)).toBe(false);
 m=restoreMatchSession(m.serializeSession(),cfg);
 expect(m.dispatchPlayerAction('p2',cmd!).ok).toBe(false);
 const mana=m.state.players[0]!.mana;
 if(face==='放弃'){
  ok(m,{type:'decline_this_window',windowId:w.id});
  expect(m.state.cards.find(c=>c.instanceId==='hand')?.zone).toBe('hand');
  expect(m.getPlayerView('p2').cards.some(c=>c.definitionId===s2.cards[0].id)).toBe(false);
  expect(m.state.players[0]!.mana).toBe(mana);
  return;
 }
 ok(m,cmd!);
 let d=m.state.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toEqual(['hand']);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['source']}).ok).toBe(false);
 m=restoreMatchSession(m.serializeSession(),cfg);
 ok(m,{type:'choose_target',decisionId:d.id,selectedIds:['hand']});
 d=m.state.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toEqual(['明置','暗置']);
 expect(m.getPlayerView('p2').cards.some(c=>c.definitionId===s2.cards[0].id)).toBe(false);
 m=restoreMatchSession(m.serializeSession(),cfg);
 const faceCmd={type:'choose_target' as const,decisionId:d.id,selectedIds:[face]};
 ok(m,faceCmd);
 const dark=face==='暗置';
 expect(m.state.abilityRuntime!.cardState.hand).toMatchObject({faceDown:dark,paidManaOnPlay:dark?0:2});
 expect(m.state.players[0]!.mana).toBe(mana-(dark?0:2));
 expect(m.getPlayerView('p2').cards.some(c=>c.definitionId===s2.cards[0].id)).toBe(true);
 expect(m.getPlayerView('p2').cards.some(c=>c.definitionId==='fixture.kagetora-paid-attack')).toBe(!dark);
 expect(m.dispatchPlayerAction('p1',faceCmd).ok).toBe(false);
});
it('does not open for deployment, no-op entry, another player, or fabricated motion without a board movement',()=>{
 const m=setup(true,false,true),s=m.state;
 processAbilityEvent(s,{id:'deployed-b4',type:'after_player_deployed_to_location',playerId:'p1',locationId:'magic_workshop'});
 processAbilityEvent(s,{id:'noop-b4',type:'after_controller_enters_location',playerId:'p1',locationId:'magic_workshop',locationChanged:false});
 processAbilityEvent(s,{id:'no-movement-log-b4',type:'after_controller_enters_location',playerId:'p1',locationId:'magic_workshop',locationChanged:true});
 processAbilityEvent(s,{id:'other-move-b4',type:'after_controller_enters_location',playerId:'p2',locationId:'magic_workshop',locationChanged:true});
 expect(moveChoice(m)).toBeUndefined();
 expect(s.abilityRuntime!.responseWindows).toHaveLength(0);
});
it('skill-zone attack still requires the normal 8-mana threshold, and a stale card cannot commit',()=>{
 const m=setup(true,false,true),s=m.state;
 s.players[0]!.mana=13;
 const old=s.abilityRuntime!.pack.cards['fixture.kagetora-paid-attack']!;
 const own={...old,id:'fixture.kagetora-paid-skill',cardType:'servant_skill' as const,playRequirements:[{type:'skill_zone_mana_at_least',value:8}]};
 s.abilityRuntime!.pack.cards[own.id]=own;
 s.cards.push({instanceId:'skill',definitionId:own.id,zone:'skill',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 ok(m,{type:'normal_move',locationId:'recon'});expect(m.state.players[0]!.mana).toBe(8);
 ok(m,moveChoice(m)!);
 const d=m.state.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toContain('skill');
 ok(m,{type:'choose_target',decisionId:d.id,selectedIds:['skill']});
 const d2=m.state.abilityRuntime!.pendingDecision!;
 m.state.players[0]!.mana=7;
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d2.id,selectedIds:['明置']}).ok).toBe(false);
 expect(m.state.cards.find(c=>c.instanceId==='skill')?.zone).toBe('skill');
 expect(m.state.players[0]!.mana).toBe(7);
});
