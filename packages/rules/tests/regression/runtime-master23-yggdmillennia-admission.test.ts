import {afterEach, it, expect, vi} from 'vitest';
import {compileLoadedPlaytestPack, loadPlaytestContentPack} from '../../../content/src/playtest-pack-loader';
import {compileExecutableCardPack} from '../../src/ability/executable-card-pack';
import shakespeareFixture from './legacy-master-ascension-shakespeare.fixture.json';

const packModule = '../../../../data/generated/fd-playtest-v1.content-library.json';
afterEach(() => {
 vi.doUnmock(packModule);
 vi.resetModules();
});
it('starts the distinct Yggdmillennia archive in a seven-seat default session and unlocks its original ascension by Shakespeare',async()=>{
 const library = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', {workspaceRoot: process.cwd()})).library;
 if (!library.rules.archives.some(x => x.id === 'servant.shakespeare')) {
  library.rules.archives.push(structuredClone(shakespeareFixture) as typeof library.rules.archives[number]);
 }
 const compiled = compileExecutableCardPack(library);
 vi.resetModules();
 vi.doMock(packModule, () => ({default: {...library, rules: compiled}}));
 const runtime=await import('../../src/match-session');
 const chars:any[]=Object.values(compiled.characters);
 const m='master.caules-yggdmillennia', poet='servant.shakespeare';
 const mids=[m,...chars.filter(c=>c.kind==='master'&&c.id!==m).slice(0,6).map(c=>c.id)];
 const sids=[poet,...chars.filter(c=>c.kind==='servant'&&c.id!==poet&&compiled.decks[c.id]?.length===12).slice(0,6).map(c=>c.id)];
 let room;for(let off=0;off<7;off++){const r=runtime.createMatchSession({seed:72,startingMasterIds:mids,startingServantIds:[...sids.slice(off),...sids.slice(0,off)],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});if(r.state.players.some(q=>q.masterCardId===m&&q.servantCardId===poet)){room=r;break;}}
 const session=room!; const state=session.state;const owner=state.players.find(p=>p.masterCardId===m)!;
 for(let i=0;i<24;i++){const r=state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];if(!d&&!w)break; const v=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});expect(v.ok,JSON.stringify(v.rejection)).toBe(true);}
 const aid=m+'.skill.ascension';expect(state.cards.some(c=>c.definitionId===aid)).toBe(false);
 state.round.activePhase='action';state.round.prioritySeat=owner.seat;
 const src=state.cards.find(c=>c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2'&&c.ownerPlayerId===owner.id)!;
 const grant=session.dispatchPlayerAction(owner.id,{type:'activate_ability',cardInstanceId:src.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});expect(grant.ok,JSON.stringify(grant.rejection)).toBe(true);
 const granted=state.cards.find(c=>c.definitionId===aid)!;expect(granted).toMatchObject({generatedBy:src.instanceId,ownerPlayerId:owner.id,zone:'skill'});
 expect(state.cards.filter(c=>c.ownerPlayerId===owner.id&&c.definitionId===m+'.skill.s2')).toHaveLength(1);
 const thunder=state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId===m+'.skill.s3')!;
 expect(state.abilityRuntime!.cardState[thunder.instanceId]?.active).toBe(false);
 const opp=state.players.find(q=>q.id!==owner.id)!;
 for(const pl of [opp,owner]){state.round.activePhase='advance';state.round.prioritySeat=pl.seat;delete state.players.find(x=>x.id===pl.id)!.locationId;const l=session.legalDeploymentActions(pl.id).find(a=>a.locationId==='miyama_town')!;const a=session.dispatchPlayerAction(pl.id,{type:'deploy_player',locationId:l.locationId});expect(a.ok,JSON.stringify(a.rejection)).toBe(true);expect(state.abilityRuntime!.cardState[thunder.instanceId]?.active).toBe(false);
  const abilityId = 'caules-yggdmillennia.s2.activate-thunder';
  const action = session.getPlayerView(owner.id).legalActions.find(a=>a.type==='resolve_response' && a.abilityId===abilityId);
  if (pl.id !== owner.id) { expect(action).toBeUndefined(); continue; }
  expect(action).toBeDefined();
  const activation = session.dispatchPlayerAction(owner.id, action!);
  expect(activation.ok, JSON.stringify(activation.rejection)).toBe(true);
  expect(state.abilityRuntime!.cardState[thunder.instanceId]?.active).toBe(true);}

 state.round.activePhase='action';state.round.prioritySeat=owner.seat;state.modeState={...state.modeState,actionTurns:{version:1,round:state.round.roundNumber,byPlayer:{[owner.id]:{movement:'skipped',regularPlay:'pending'}}}};state.players.find(q=>q.id===owner.id)!.mana=20;
 const basic=state.cards.find(c=>c.ownerPlayerId===owner.id&&c.zone==='hand'&&compiled.cards[c.definitionId]?.cardType==='basic_attack')!;
 const stageBasic=session.dispatchPlayerAction(owner.id,{type:'stage_attack_card',cardInstanceId:basic.instanceId});expect(stageBasic.ok,JSON.stringify(stageBasic.rejection)).toBe(true);
 const secondBasic=state.cards.find(c=>c.instanceId!==basic.instanceId && c.ownerPlayerId===owner.id&&c.zone==='hand'&&compiled.cards[c.definitionId]?.cardType==='basic_attack')!;const stage2=session.dispatchPlayerAction(owner.id,{type:'stage_attack_card',cardInstanceId:secondBasic.instanceId});expect(stage2.ok,JSON.stringify(stage2.rejection)).toBe(true);const declaration='力量';
 const stage=session.dispatchPlayerAction(owner.id,{type:'stage_attack_card',cardInstanceId:thunder.instanceId,declaredAttribute:declaration});expect(stage.ok,JSON.stringify(stage.rejection)).toBe(true);
 const conf=session.dispatchPlayerAction(owner.id,{type:'confirm_staged_attack'});expect(conf.ok,JSON.stringify(conf.rejection)).toBe(true);
 const hidden=state.abilityRuntime!.cardState[thunder.instanceId]!;expect(hidden.declaredAttribute).toBe(declaration);expect(hidden.declaredAttributeRevealed).toBe(false);
 const opponentView=(await import('../../src/index')).projectAbilityState(state,opp.id);expect(opponentView.cards.find(c=>c.instanceId===thunder.instanceId)?.declaredAttribute).toBeUndefined();
 const resumed=runtime.restoreMatchSession(session.serializeSession());const resolver=await import('../../src/index');resolver.advanceAbilityPhase(resumed.state,'battle');expect(resolver.projectAbilityState(resumed.state,opp.id).cards.find(c=>c.instanceId===thunder.instanceId)?.declaredAttribute).toBe(declaration);expect(resumed.state.cards.filter(c=>c.definitionId===aid)).toHaveLength(1);
 expect(state.abilityRuntime?.pendingExactDeckRebuilds).toHaveLength(1);
 const before=resumed.state.cards.filter(c=>c.ownerPlayerId===owner.id&&['hand','deck','discard'].includes(c.zone)).map(c=>c.instanceId);
 resumed.state.round.activePhase='round_end'; resumed.runUntilHumanInputOrStop(); expect(resumed.state.round.roundNumber).toBe(2);
 const fresh=resumed.state.cards.filter(c=>c.ownerPlayerId===owner.id&&c.generatedBy===granted.instanceId);
 expect(fresh.map(c=>c.definitionId).sort()).toEqual(['card.cardb3','card.cardb3','card.cardb4','card.cardb4','card.cardb4','card.carda3','card.carda3','card.carda4','card.carda4','card.carda4','basic.luck','basic.surveil'].sort());
 expect(resumed.state.cards.filter(c=>before.includes(c.instanceId)&&['hand','deck','discard'].includes(c.zone))).toHaveLength(0);
 expect(resumed.state.abilityRuntime?.pendingExactDeckRebuilds).toHaveLength(0);
 expect(runtime.restoreMatchSession(resumed.serializeSession()).state.cards.filter(c=>c.generatedBy===granted.instanceId)).toHaveLength(12);
});
it('paid workshop option uses the actual common defeat immunity reader for one round',async()=>{
 const runtime=await import('../../src/match-session');
 const {default: content}=await import('../../../../data/generated/fd-playtest-v1.content-library.json');
 const compiled=content.rules as any;
 const chars:any[]=Object.values(compiled.characters);
 const m='master.caules-yggdmillennia';
 const mids=[m,...chars.filter(c=>c.kind==='master'&&c.id!==m).slice(0,6).map(c=>c.id)];
 const sids=chars.filter(c=>c.kind==='servant'&&compiled.decks[c.id]?.length===12).slice(0,7).map(c=>c.id);
 const room=runtime.createMatchSession({seed:72,startingMasterIds:mids,startingServantIds:sids,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const session=room!; const state=session.state;const owner=state.players.find(p=>p.masterCardId===m)!;
 for(let i=0;i<24;i++){const r=state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];if(!d&&!w)break; const v=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});expect(v.ok,JSON.stringify(v.rejection)).toBe(true);}

 const {immuneToEffectDefeat}=await import('../../src/ability/effect-defeat');
 const caster=state.players.find(q=>q.id===owner.id)!;delete caster.locationId;caster.mana=5;state.round.activePhase='advance';state.round.prioritySeat=caster.seat;
 const dep=session.dispatchPlayerAction(caster.id,{type:'deploy_player',locationId:'magic_workshop'});expect(dep.ok,JSON.stringify(dep.rejection)).toBe(true);
 expect(state.abilityRuntime!.pendingDecision).toBeUndefined();
 const action=session.getPlayerView(caster.id).legalActions.find(a=>a.type==='resolve_response' && a.abilityId==='caules-yggdmillennia.s2.battery');
 expect(action).toBeDefined();
 const activation=session.dispatchPlayerAction(caster.id, action!);
 expect(activation.ok, JSON.stringify(activation.rejection)).toBe(true);
 const d=state.abilityRuntime!.pendingDecision!;expect(d?.candidates).toContain('ignore_defeat');const beforePay=state.players.find(q=>q.id===caster.id)!.mana;const pay=session.dispatchPlayerAction(caster.id,{type:'choose_target',decisionId:d.id,selectedIds:['ignore_defeat']});expect(pay.ok,JSON.stringify(pay.rejection)).toBe(true);
 expect(state.players.find(q=>q.id===caster.id)!.mana).toBe(beforePay-2);
 state.players.find(q=>q.id===caster.id)!.locationId='miyama_town';expect(immuneToEffectDefeat(state,caster.id,'miyama_town')).toBe(true);
 expect(immuneToEffectDefeat(state,state.players.find(q=>q.id!==caster.id)!.id,'miyama_town')).toBe(false);
 state.round.activePhase='round_end';session.runUntilHumanInputOrStop();expect(state.round.roundNumber).toBe(2);
 expect(immuneToEffectDefeat(state,caster.id,'miyama_town')).toBe(false);
});