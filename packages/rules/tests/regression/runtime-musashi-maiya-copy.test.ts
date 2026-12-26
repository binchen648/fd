import { expect,it } from 'vitest';
import {createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants} from '../acceptance/seven-roster-test-helpers';
import {restoreMatchSession} from '../../src/match-session';
import {currentDeploymentBonus} from '../../src/core/terrain-advantage';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
it.each(['original','copy'] as const)('Maiya/Musashi independently activates both Supporting Fire instances (%s first)',first=>{
 const auth={persistenceSecret:'musashi-maiya',persistenceScope:'copy'};
 let m=createPostOpeningSession({...auth,startingMasterIds:['master.maiya',...referenceSevenMasters.filter(id=>id!=='master.maiya')],startingServantIds:['servant.musashi',...referenceSevenServants.slice(1)],humanPlayerIds:humans,preserveRosterOrder:true,eventPoolId:'event-set.midsummer'});
 const s=m.state;
 Object.assign(s.round,{activePhase:'action',prioritySeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{shinto:['p1']}});
 Object.assign(s.players[0]!,{mana:25,locationId:'shinto'});
 s.map.locations.find(l=>l.id==='shinto')!.terrainBonuses=[3];
 s.abilityRuntime!.structuredPlayerFlagsByPlayer={p1:{musashiWheelMask:2}};
 const own=s.cards.filter(c=>c.ownerPlayerId==='p1');
 const shot=own.find(c=>c.definitionId==='master.maiya.deck.support-shot')!;
 const wheel=own.find(c=>c.definitionId.endsWith('.sc-musashi-six-wheels'))!;
 const cards=own.filter(c=>c.definitionId==='card.cardb1'||c.definitionId==='card.cardb3').slice(0,2);
 expect(cards).toHaveLength(2);for(const c of cards)c.zone='hand';
 const send=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{const r=m.dispatchPlayerAction('p1',cmd);expect(r.ok,JSON.stringify([cmd,r.rejection])).toBe(true);};
 send({type:'skip_normal_move'});
 for(const c of [cards[0]!,shot,cards[1]!])send({type:'stage_attack_card',cardInstanceId:c.instanceId});
 send({type:'confirm_staged_attack'});
 const facts=structuredClone(s.abilityRuntime!.attackPlayFacts),mana=s.players[0]!.mana;
 send({type:'activate_ability',cardInstanceId:wheel.instanceId,abilityId:'sc-musashi-six-wheels.wind'});
 const d=m.getPlayerView('p1').pendingDecision!;
 expect(d.candidates).toContain(shot.instanceId);
 send({type:'choose_target',decisionId:d.id,selectedIds:[shot.instanceId]});
 expect(s.abilityRuntime!.attackPlayFacts).toEqual(facts);expect(s.players[0]!.mana).toBe(mana-1);
 const copy=s.cards.find(c=>c.generatedBy===wheel.instanceId)!;
 expect(copy.definitionId).toBe(shot.definitionId);
 m=restoreMatchSession(m.serializeSession(),auth);
 for(const player of ['p1','p2'])expect(m.getPlayerView(player).cards.find(c=>c.instanceId===copy.instanceId)?.temporaryAttack).toMatchObject({kind:'copy',basePower:1});
 const ability={type:'activate_ability' as const,abilityId:'support-shot.suppress',cardInstanceId:copy.instanceId};
 const vp=m.state.players[0]!.vp;
 expect(currentDeploymentBonus(m.state,'p1')).toBe(3);
 expect(m.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(ability));
 expect(m.dispatchPlayerAction('p2',ability).ok).toBe(false);
 const original={...ability,cardInstanceId:shot.instanceId};
 expect(original.cardInstanceId).not.toBe(ability.cardInstanceId);
 const [one,two]=first==='original'?[original,ability]:[ability,original];
 if(first==='original'){
  const noTerrain=restoreMatchSession(m.serializeSession(),auth);
  noTerrain.state.players[0]!.locationId='recon';
  expect(currentDeploymentBonus(noTerrain.state,'p1')).toBe(0);
  expect(noTerrain.dispatchPlayerAction('p1',one).ok).toBe(true);
  expect(currentDeploymentBonus(noTerrain.state,'p1')).toBe(0);
  for(const viewer of ['p1','p2','spectator:musashi']){
   const facts=noTerrain.projectToClientState(viewer).logs.flatMap(row=>Array.isArray(row.payload?.tableJournal)?row.payload.tableJournal:[]);
   expect(facts.filter(r=>r.kind==='activation'&&r.source===one.cardInstanceId).at(-1)).toMatchObject({outcome:'no_change'});
   expect(facts.flatMap(r=>r.deltas??[]).filter(d=>d.resource==='terrain')).toEqual([]);
  }
 }
 send(one);
 expect(currentDeploymentBonus(m.state,'p1')).toBe(8);
 expect(m.dispatchPlayerAction('p1',one).ok).toBe(false);
 m=restoreMatchSession(m.serializeSession(),auth);
 expect(m.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(two));
 send(two);
 // Base additions occupy one layer before both live multipliers: (3 + 1 + 1) * 2 * 2.
 expect(currentDeploymentBonus(m.state,'p1')).toBe(20);
 expect(m.state.players[0]!.vp).toBe(vp);
 expect(m.dispatchPlayerAction('p1',two).ok).toBe(false);
 const receipts=(viewer:string)=>m.projectToClientState(viewer).logs.flatMap(row=>Array.isArray(row.payload?.tableJournal) ? row.payload!.tableJournal : []).filter(row=>row.kind==='activation'&&[one.cardInstanceId,two.cardInstanceId].includes(row.source)&&Array.isArray(row.deltas)).map(row=>[row.source,row.outcome,row.deltas]);
 for(const viewer of ['p1','p2','spectator:musashi'])expect(receipts(viewer)).toEqual([one,two].map((action,i)=>[action.cardInstanceId,'applied',[{player:'p1',amount:i===0?5:12,resource:'terrain'}]]));
 m=restoreMatchSession(m.serializeSession(),auth);
 expect(receipts('spectator:musashi')).toHaveLength(2);
 advanceAbilityPhase(m.state,'round_end');
 expect(m.state.cards.some(c=>c.instanceId===copy.instanceId)).toBe(false);
});

it('ships effect-bearing Chinese labels for each official Six Wheels award option',()=>{
 const m=createPostOpeningSession({humanPlayerIds:humans});
 const skill=m.state.abilityRuntime!.pack.cards['servant.musashi.skill.sc-musashi-six-wheels']!;
 const gain=skill.abilities.find(a=>a.id==='sc-musashi-six-wheels.gain')!;
 expect(JSON.stringify(gain)).toContain('unowned_wheel');
 for(const label of ["地：控制至少两张基本威力相同的攻击时，按已获标记数增加基础地利","风：行动阶段花1魔，复制本人本回合已打出的攻击并激活，副本基本威力为1；每回合最多发动已获标记数次","水：每回合首次常规移动后，按已获标记数获得魔力","火：常规出牌打出的每张攻击，按已获标记数增加威力","空：每位玩家的行动阶段开始时（含自己），按已获标记数抽牌"])expect(JSON.stringify(gain)).toContain(label);
});
it('allows a native Six Wheels phase ability before publication or while physically face-down, then reveals the source on use',()=>{
 const m=createPostOpeningSession({startingMasterIds:['master.maiya',...referenceSevenMasters.filter(id=>id!=='master.maiya')],startingServantIds:['servant.musashi',...referenceSevenServants.slice(1)],humanPlayerIds:humans,preserveRosterOrder:true,eventPoolId:'event-set.midsummer'});
 const s=m.state; Object.assign(s.round,{activePhase:'action',prioritySeat:1});
 s.eventPlacements=[];s.currentSituationModifiers=[]; Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 Object.assign(s.players[0]!,{mana:25,locationId:'shinto'});
 s.abilityRuntime!.structuredPlayerFlagsByPlayer={p1:{musashiWheelMask:2}};
 const own=s.cards.filter(c=>c.ownerPlayerId==='p1');
 const shot=own.find(c=>c.definitionId==='master.maiya.deck.support-shot')!;
 const wheel=own.find(c=>c.definitionId.endsWith('.sc-musashi-six-wheels'))!;
 const cards=own.filter(c=>c.definitionId==='card.cardb1'||c.definitionId==='card.cardb3').slice(0,2);
 for(const c of cards)c.zone='hand';
 const send=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>expect(m.dispatchPlayerAction('p1',cmd).ok).toBe(true);
 send({type:'skip_normal_move'});for(const c of [cards[0]!,shot,cards[1]!])send({type:'stage_attack_card',cardInstanceId:c.instanceId});
 send({type:'confirm_staged_attack'});
 const command={type:'activate_ability' as const,cardInstanceId:wheel.instanceId,abilityId:'sc-musashi-six-wheels.wind'};
 expect(wheel.visibility.scope).toBe('owner_only');
 expect(m.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(command));
 s.abilityRuntime!.cardState[wheel.instanceId]={active:false,faceDown:true,playedRound:1};
 // Native passive/stage eligibility survives a physical flip. A distinct
 // explicit prohibition (covered by runtime-native-ability-source-policy)
 // still overrides it, and ordinary attacks still require active play.
 expect(m.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(command));
 const mana=s.players[0]!.mana, facts=structuredClone(s.abilityRuntime!.attackPlayFacts);
 send(command);
 const d=m.getPlayerView('p1').pendingDecision!;
 expect(d.candidates).toContain(shot.instanceId);
 send({type:'choose_target',decisionId:d.id,selectedIds:[shot.instanceId]});
 const shown=s.cards.find(c=>c.instanceId===wheel.instanceId)!;
 expect(shown.zone).toBe('skill');
 expect(shown.visibility.scope).toBe('public');
 expect(s.abilityRuntime!.cardState[wheel.instanceId]).toMatchObject({active:false,faceDown:false});
 expect(s.players[0]!.mana).toBe(mana-1);
 expect(s.abilityRuntime!.attackPlayFacts).toEqual(facts);
 const copy=s.cards.find(c=>c.generatedBy===wheel.instanceId)!;
 expect(copy).toMatchObject({definitionId:shot.definitionId,zone:'attack_area'});
 expect(s.abilityRuntime!.cardState[copy.instanceId]?.temporaryAttack).toMatchObject({basePower:1});
});

// Bounded phase/card availability fixture using actual production definitions and
// the physical original 12-card deck. Tengen is earned by real paid NP play and
// the native first-True-Name decision, not an injected tengenFace or fake receipt.
it.each(['yin','yang'] as const)('Twin Flowers captures the native %s choice at real play and never lends combat ability outside its active attack',face=>{
 const auth={persistenceSecret:'twin-flowers-source-boundary',persistenceScope:'twin-flowers-'+face};
 const m=createPostOpeningSession({...auth,startingMasterIds:['master.waver',...referenceSevenMasters.slice(1)],
   startingServantIds:['servant.musashi',...referenceSevenServants.slice(1)],humanPlayerIds:humans,
   preserveRosterOrder:true,seed:20261226,eventPoolId:'event-set.midsummer'});
 const prepareAction=()=>{
   const s=m.state;
   Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});
   s.eventPlacements=[];s.currentSituationModifiers=[];
   Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{shinto:['p1']}});
   Object.assign(s.players[0]!,{mana:12,locationId:'shinto'});
   for(const p of s.players.slice(1))p.locationId='magic_workshop';
   initializeActionTurns(s);
 };
 const send=(command:Parameters<typeof m.dispatchPlayerAction>[1])=>{
   const result=m.dispatchPlayerAction('p1',command);
   expect(result.ok,JSON.stringify([command,result.rejection])).toBe(true);
 };
 const play=(sourceId:string)=>{
   send({type:'skip_normal_move'});
   send({type:'stage_attack_card',cardInstanceId:sourceId,faceDown:false});
   const supplement=m.getPlayerView('p1').legalActions.find(action=>action.type==='stage_attack_card'&&action.faceDown);
   expect(supplement).toBeDefined();
   send(supplement!);
   send({type:'confirm_staged_attack'});
 };
 prepareAction();
 const np=m.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.musashi.skill.sc-musashi-original-noble-phantasm')!;
 expect(np).toBeDefined();
 play(np.instanceId);
 const choice=m.getPlayerView('p1').pendingDecision!;
 expect(choice.candidates).toEqual(['yin','yang']);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 send({type:'choose_target',decisionId:choice.id,selectedIds:[face]});
 expect(m.state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.tengenFace).toBe(face==='yin'?1:2);
 advanceAbilityPhase(m.state,'preparation',2);
 prepareAction();
 const twin=m.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.x-musashi-twin-flowers'&&['deck','hand'].includes(c.zone))!;
 expect(twin).toBeDefined();
 // Reposition the original card in a bounded hand fixture; no draw, created-card
 // or historical play fact is fabricated. The next normal play pays normally.
 twin.zone='hand';twin.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 const twinID=twin.instanceId;
 play(twinID);
 expect(m.state.cards.find(c=>c.instanceId===twinID)?.zone).toBe('attack_area');
 expect(m.state.abilityRuntime!.cardState[twinID]).toMatchObject({active:true,faceDown:false,values:{tengen_yin:face==='yin'?1:0}});
 advanceAbilityPhase(m.state,'battle');m.state.round.prioritySeat=1;
 const command={type:'activate_ability' as const,cardInstanceId:twinID,abilityId:'basic.preparation.win-bonus'};
 const offered=(match:typeof m)=>match.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===twinID&&a.abilityId===command.abilityId);
 const reject=(match:typeof m)=>{
   expect(offered(match)).toBe(false);
   const before=structuredClone(match.state);
   expect(match.dispatchPlayerAction('p1',command).ok).toBe(false);
   expect(match.state).toEqual(before);
 };
 const saved=m.serializeSession();
 const current=restoreMatchSession(saved,auth);
 expect(offered(current)).toBe(face==='yin');
 if(face==='yang'){reject(current);return;}
 // Structural stale-source probes only: the same genuine played ID and held
 // yin are retained, but the card is no longer active or no longer an attack.
 // Neither probe asserts a fabricated close/move receipt or restores corruption.
 const closed=restoreMatchSession(saved,auth);
 closed.state.abilityRuntime!.cardState[twinID]!.active=false;
 reject(closed);
 const left=restoreMatchSession(saved,auth);
 left.state.cards.find(c=>c.instanceId===twinID)!.zone='discard';
 reject(left);
 expect(current.dispatchPlayerAction('p1',command).ok).toBe(true);
 reject(current);
});