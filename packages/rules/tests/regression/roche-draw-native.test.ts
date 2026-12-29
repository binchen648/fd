import {validParticipantDisputeState} from '../../src/ability/participant-dispute';
import {HAORI_DRAW_STARTED,nextScheduledDraw} from '../../src/ability/scheduled-battle-entry-draw';
import {ordinaryDisputeParent} from '../../src/ability/ordinary-draw-parent';
import {readMeltCopyOrigin} from '../../src/ability/meltryllis-copy-origin';
import {it, expect, vi} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,dispatchAbilityCommand} from '../../src/ability/interpreter';
import {stepGameLoop} from '../../src/core/game-loop';
import {finishOpening,humans,playPair,dispatch} from '../acceptance/seven-roster-test-helpers';
import {executeResolution} from '../../src/ability/resolution-dataflow';
import {DRAW_BONUS_FACT,bonusRefillActualCount,provenMasterDeckDrawBonus} from '../../src/ability/master-deck-draw-bonus';
import {auth,owner,id,cmd,cards,room,clean,entry,guide,next,top,signed,facts,stock,finishOrdinaryActionTurns,type Room} from "./roche-draw-test-helpers";

it.each([['servant.drake','p1-servant.drake.skill.sc-drake-1'],['servant.iskandar','p1-servant.iskandar.skill.sc-iskandar-1'],['servant.boudica','p1-servant.boudica.skill.sc-boudica-3'],['servant.medusa','p1-servant.medusa.skill.sc-medusa-1'],['servant.ushiwakamaru','p1-servant.ushiwakamaru.skill.sc-ushiwakamaru-3']] as const)('native %s actual committed on-play draw can pause at third Betrayal then resume without replaying play',(servant,source)=>{
 let r=room(servant);const copies=stock(r,3);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,4);expect(normal).toHaveLength(4);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...normal.map(c=>c.instanceId));entry(r);top(r,...copies.map(c=>c.instanceId));r.state.players[0]!.vp=10;
 dispatch(r,owner,{type:'skip_normal_move'});dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:source});
 const basic=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&r.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'));expect(basic).toBeDefined();dispatch(r,owner,basic!);dispatch(r,owner,{type:'confirm_staged_attack'});
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(r.state.players[0]!.vp).toBe(4);const plays=r.state.abilityRuntime!.attackPlayFacts?.length;r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});expect(r.state.players[0]!.vp).toBe(4);expect(r.state.abilityRuntime!.attackPlayFacts?.length).toBe(plays);expect(facts(r).slice(-4).map(e=>e.details?.kind)).toEqual(['base','bonus','bonus','bonus']);expect(signed(r).state.players[0]!.vp).toBe(4);
},30000);

it('two generated copies on a real Drake draw remain in the original uninterrupted typed draw path',()=>{
 const r=room('servant.drake');const copies=stock(r,2);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,4);expect(normal).toHaveLength(4);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...normal.map(c=>c.instanceId));entry(r);top(r,...copies.map(c=>c.instanceId));
 dispatch(r,owner,{type:'skip_normal_move'});dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:'p1-servant.drake.skill.sc-drake-1'});const basic=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&r.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'));expect(basic).toBeDefined();dispatch(r,owner,basic!);dispatch(r,owner,{type:'confirm_staged_attack'});expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(facts(r).slice(-3).map(e=>e.details?.kind)).toEqual(['base','bonus','bonus']);expect(facts(signed(r)).slice(-3).map(e=>e.details?.kind)).toEqual(['base','bonus','bonus']);
});

it.each([['servant.drake','p1-servant.drake.skill.sc-drake-1'],['servant.iskandar','p1-servant.iskandar.skill.sc-iskandar-1']] as const)('%s ordinary no-Roche on-play draw remains one normal card with no private bonus chain',(servant,source)=>{
 const r=(servant==='servant.drake'?createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.waver','master.fiore','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.drake','servant.bedivere','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']}):createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.waver','master.fiore','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.iskandar','servant.bedivere','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']}));finishOpening(r);entry(r);const before=cards(r,'hand').length;
 dispatch(r,owner,{type:'skip_normal_move'});dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:source});const basic=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&r.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'));expect(basic).toBeDefined();dispatch(r,owner,basic!);dispatch(r,owner,{type:'confirm_staged_attack'});expect(cards(r,'hand')).toHaveLength(before);expect(facts(r)).toHaveLength(0);expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(cards(signed(r),'hand')).toHaveLength(before);
});

it('real Drake draw trigger commits exactly two actual private ordinary draw facts to MatchSession once',()=>{
 const r=room('servant.drake');const grant=stock(r,1)[0]!;top(r,grant.instanceId);
 dispatch(r,owner,{type:'skip_normal_move'});dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:'p1-servant.drake.skill.sc-drake-1'});
 const basic=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&r.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'));expect(basic).toBeDefined();dispatch(r,owner,basic!);dispatch(r,owner,{type:'confirm_staged_attack'});
 expect(facts(r)).toHaveLength(2);expect(facts(r).map(e=>e.details?.kind)).toEqual(['base','bonus']);
 expect(cards(r,'hand').some(c=>c.instanceId===grant.instanceId)).toBe(true);expect(facts(signed(r))).toHaveLength(2);
});

it('real Billy Quick Draw commits its hidden play once before third Betrayal and resumes only the outstanding draw',()=>{
 let r=room('servant.billy');const copies=stock(r,3);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,4);expect(normal).toHaveLength(4);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...normal.map(c=>c.instanceId));entry(r);top(r,...copies.map(c=>c.instanceId));r.state.players[0]!.vp=10;
 dispatch(r,owner,{type:'skip_normal_move'});const source='p1-servant.billy.skill.sc-billy-3';playPair(r,owner,source);
 dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:'sc-billy-3.quick-draw'});
 const selected=r.state.abilityRuntime!.pendingDecision!;const hidden=selected.candidates[0]!;expect(hidden).toBeTruthy();dispatch(r,owner,{type:'choose_target',decisionId:selected.id,selectedIds:[hidden]});
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(r.state.players[0]!.vp).toBe(4);expect(r.state.cards.find(c=>c.instanceId===hidden)?.zone).toBe('attack_area');expect(r.state.abilityRuntime!.cardState[hidden]?.faceDown).toBe(true);const plays=r.state.abilityRuntime!.attackPlayFacts?.length;
 r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});expect(r.state.abilityRuntime!.attackPlayFacts?.length).toBe(plays);expect(r.state.players[0]!.vp).toBe(4);expect(facts(r).slice(-4).map(e=>e.details?.kind)).toEqual(['base','bonus','bonus','bonus']);expect(signed(r).state.players[0]!.vp).toBe(4);
},30000);

it.each(['decline','pay'] as const)('real Hijikata draw before deferred play honors %s and never replays earlier draw or play',choice=>{
 let r=room('servant.hijikata');const copies=stock(r,3);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);expect(normal).toHaveLength(8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...normal.map(c=>c.instanceId));entry(r);top(r,...copies.map(c=>c.instanceId));r.state.players[0]!.vp=10;
 dispatch(r,owner,{type:'skip_normal_move'});const source='p1-servant.hijikata.skill.sc-hijikata-2';dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:source});const basic=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&r.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'));expect(basic).toBeDefined();dispatch(r,owner,basic!);dispatch(r,owner,{type:'confirm_staged_attack'});dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:'sc-hijikata-2.fierce-march'});
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(r.state.players[0]!.vp).toBe(4);const paidBefore=r.state.players[0]!.commandSpells;const playsBefore=r.state.abilityRuntime!.attackPlayFacts?.length??0;let suffixPlays=0;r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:[choice]});
 if(choice==='pay'){expect(r.state.players[0]!.commandSpells).toBe(paidBefore!-1);const deferred=r.state.abilityRuntime!.pendingDecision!;expect(deferred.target.id).toBe('play-cards');expect(deferred.candidates.length).toBeGreaterThan(0);expect(deferred.min).toBe(2);const cost=(id:string)=>r.state.abilityRuntime!.pack.cards[r.state.cards.find(c=>c.instanceId===id)!.definitionId]!.cardFace!.cost??0;const selected=[...deferred.candidates].sort((a,b)=>Number(cost(a))-Number(cost(b))).slice(0,deferred.min);r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:deferred.id,selectedIds:selected});suffixPlays=selected.length;}else{expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(facts(r).slice(-4).map(e=>e.details?.kind)).toEqual(['base','bonus','bonus','bonus']);}
 expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(r.state.abilityRuntime!.attackPlayFacts?.length).toBe(playsBefore+suffixPlays);r=signed(r);const forbidden=cards(r,'hand')[0]!.instanceId;const before=r.state.abilityRuntime!.attackPlayFacts?.length;expect(r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:[forbidden]}).ok).toBe(false);expect(r.state.abilityRuntime!.attackPlayFacts?.length).toBe(before);expect(r.state.cards.find(c=>c.instanceId===forbidden)?.zone).toBe('hand');expect(signed(r).state.players[0]!.vp).toBe(4);
},30000);

it('real Skadi advance-phase draw disputes then resumes two-card shuffle without replaying the advance ability',()=>{
 let r=room('servant.skadi');const copies=stock(r,3);next(r,2);expect(cards(r,'hand')).toHaveLength(2);top(r,...copies.map(c=>c.instanceId));r.state.players[0]!.mana=8;r.state.players[0]!.vp=10;r.state.eventPlacements=[];r.state.currentSituationModifiers=[];delete r.state.currentSituationCardId;
 advanceAbilityPhase(r.state,'advance');r.state.round.prioritySeat=1;const source='p1-servant.skadi.skill.sc-skadi-1';dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:'sc-skadi-1.advance-draw-shuffle-two'});const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(r.state.players[0]!.vp).toBe(4);const mana=r.state.players[0]!.mana;
 r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});const nextChoice=r.state.abilityRuntime!.pendingDecision!;expect(nextChoice.target.id).toBe('return_two_hand');expect(nextChoice.min).toBe(2);expect(nextChoice.candidates.length).toBeGreaterThanOrEqual(2);r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:nextChoice.id,selectedIds:nextChoice.candidates.slice(0,2)});expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(r.state.players[0]!.mana).toBe(mana);expect(signed(r).state.players[0]!.vp).toBe(4);
},30000);

it('real Angra battle-occupancy branch preserves its authored two-draw route across a signed third Betrayal',()=>{
 let r=room('servant.angra');const copies=stock(r,3);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);expect(normal).toHaveLength(8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,...normal.map(c=>c.instanceId));entry(r);top(r,...copies.map(c=>c.instanceId));r.state.players[0]!.vp=10;r.state.players[1]!.locationId=r.state.players[0]!.locationId;
 dispatch(r,owner,{type:'skip_normal_move'});const source='p1-servant.angra.skill.sc-angra-3';playPair(r,owner,source);dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:'sc-angra-3.fangs'});
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(d.context.branchTrace?.length).toBe(1);expect(r.state.players[0]!.vp).toBe(4);const mana=r.state.players[0]!.mana;
 r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(r.state.players[0]!.mana).toBe(mana);expect(facts(r).slice(-5).map(e=>e.details?.kind)).toEqual(['base','bonus','bonus','bonus','base']);expect(signed(r).state.players[0]!.vp).toBe(4);
},30000);

it('real Boudica passive advance discards a native Luck once, then preserves oath after third-draw dispute',()=>{
 let r=room('servant.boudica');const copies=stock(r,3);next(r,1);const luck=r.state.cards.find(c=>c.ownerPlayerId===owner&&['basic.luck','card.luck'].includes(c.definitionId)&&['deck','discard','hand'].includes(c.zone))!;expect(luck).toBeDefined();luck.zone='hand';luck.visibility={scope:'owner_only',ownerPlayerId:owner};top(r,...copies.map(c=>c.instanceId));r.state.players[0]!.mana=8;r.state.players[0]!.vp=10;r.state.eventPlacements=[];r.state.currentSituationModifiers=[];delete r.state.currentSituationCardId;
 advanceAbilityPhase(r.state,'advance');r.state.round.prioritySeat=1;const source='p1-servant.boudica.skill.sc-boudica-2';const ability='servant.boudica.skill.sc-boudica-2.discard-luck-and-power';dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:ability});const pick=r.state.abilityRuntime!.pendingDecision!;expect(pick.candidates).toContain(luck.instanceId);dispatch(r,owner,{type:'choose_target',decisionId:pick.id,selectedIds:[luck.instanceId]});const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(r.state.players[0]!.vp).toBe(4);expect(r.state.cards.find(c=>c.instanceId===luck.instanceId)?.zone).toBe('discard');
 r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(r.state.abilityRuntime!.ongoingEffects.filter(e=>e.sourceCardId===source&&e.abilityId===ability)).toHaveLength(1);expect(signed(r).state.players[0]!.vp).toBe(4);
},30000);

it('native servant.gilles actual same-batch magecraft can pause at third Betrayal then resume without replaying play',()=>{
 let r=room('servant.gilles');const copies=stock(r,3);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id);const magecraft=normal.find(c=>r.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace?.attributes?.includes('魔术'))!;expect(magecraft).toBeDefined();const four=[magecraft,...normal.filter(c=>c.instanceId!==magecraft.instanceId).slice(0,3)];for(const c of four){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
 top(r,...four.map(c=>c.instanceId));entry(r);top(r,...copies.map(c=>c.instanceId));r.state.players[0]!.vp=10;r.state.players[0]!.mana=12;dispatch(r,owner,{type:'skip_normal_move'});const source='p1-servant.gilles.skill.sc-gilles-1';dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:source});dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:magecraft.instanceId});dispatch(r,owner,{type:'confirm_staged_attack'});
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(r.state.players[0]!.vp).toBe(4);const plays=r.state.abilityRuntime!.attackPlayFacts?.length;r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});expect(r.state.abilityRuntime!.attackPlayFacts?.length).toBe(plays);expect(signed(r).state.players[0]!.vp).toBe(4);
},30000);

it.each(['nero','ryouma','okita'] as const)('real %s committed ordinary draw resumes its remaining authored effects after a third draw',which=>{
 let r=room('servant.'+which);const copies=stock(r,3);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);expect(normal).toHaveLength(8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
 top(r,copies[0]!.instanceId,copies[1]!.instanceId,...normal.map(c=>c.instanceId));entry(r);expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(2);r.state.players[0]!.vp=10;r.state.players[0]!.mana=12;dispatch(r,owner,{type:'skip_normal_move'});
 const [source,ability]=which==='nero'?['p1-servant.nero.skill.sc-nero-2','sc-nero-2.primordial-fire']:which==='ryouma'?['p1-servant.ryouma.skill.sc-ryouma-3','sc-ryouma-3.dragon-wrath']:['p1-servant.okita.skill.sc-okita-1','sc-okita-1.sincerity-flag'];
 dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:source});const supplement=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&c.definitionId!==id));expect(supplement).toBeDefined();dispatch(r,owner,supplement!);dispatch(r,owner,{type:'confirm_staged_attack'});
 top(r,copies[2]!.instanceId,...cards(r,'deck').filter(c=>c.definitionId!==id).map(c=>c.instanceId));dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:ability});
 if(which==='okita'){const pending=r.state.abilityRuntime!.pendingDecision!;const choice=pending.candidates.find(id=>r.state.cards.find(c=>c.instanceId===id)?.definitionId!=='master.roche.skill.s2')!;expect(choice).toBeTruthy();dispatch(r,owner,{type:'choose_target',decisionId:pending.id,selectedIds:[choice]});}
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(r.state.players[0]!.vp).toBe(4);const plays=r.state.abilityRuntime!.attackPlayFacts?.length;r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});clean(r);
 expect(r.state.abilityRuntime!.attackPlayFacts?.length).toBe(plays);if(which==='nero')expect(cards(r,'hand')).toHaveLength(0);expect(signed(r).state.players[0]!.vp).toBe(4);
},60000);

it('real moving Melusine chooses the precommitted draw branch and declines impossible subsequent play after third Betrayal',()=>{
 let r=room('servant.melusine');const copies=stock(r,3);next(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);expect(normal).toHaveLength(8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
 top(r,copies[0]!.instanceId,copies[1]!.instanceId,...normal.map(c=>c.instanceId));entry(r);expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(2);r.state.players[0]!.vp=10;r.state.players[0]!.mana=12;const move=r.getPlayerView(owner).legalActions.find(a=>a.type==='normal_move');expect(move).toBeDefined();dispatch(r,owner,move!);
 const source='p1-servant.melusine.skill.sc-melusine-2',ability='sc-melusine-2.peri-dancer';dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:source});const supplement=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&c.definitionId!==id));expect(supplement).toBeDefined();dispatch(r,owner,supplement!);dispatch(r,owner,{type:'confirm_staged_attack'});
 top(r,copies[2]!.instanceId,...cards(r,'deck').filter(c=>c.definitionId!==id).map(c=>c.instanceId));dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:ability});const route=r.state.abilityRuntime!.pendingDecision!;expect(route.candidates).toContain('moved');dispatch(r,owner,{type:'choose_target',decisionId:route.id,selectedIds:['moved']});
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(r.state.players[0]!.vp).toBe(4);const plays=r.state.abilityRuntime!.attackPlayFacts?.length;r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});expect(r.state.abilityRuntime!.attackPlayFacts?.length).toBe(plays);expect(signed(r).state.players[0]!.vp).toBe(4);
},60000);

it('real Muramasa reversal establishes four draws before the mandatory discard and third Betrayal resumes them once',()=>{
 let r=room('servant.muramasa');guide(r);r.state.players[0]!.mana=12;dispatch(r,owner,{type:'skip_normal_move'});const transformer='p1-servant.muramasa.skill.sc-muramasa-3';playPair(r,owner,transformer);clean(r);next(r);
 for(let i=1;i<3;i++){top(r,...cards(r,'deck').filter(c=>c.definitionId!==id).slice(0,3).map(c=>c.instanceId));entry(r);const basic=cards(r,'deck').find(c=>c.definitionId!==id)!;top(r,basic.instanceId);guide(r);next(r);}
 const copies=cards(r,'deck').filter(c=>c.definitionId===id);expect(copies).toHaveLength(3);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);expect(normal).toHaveLength(8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,copies[0]!.instanceId,copies[1]!.instanceId,...normal.map(c=>c.instanceId));entry(r);expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(2);r.state.players[0]!.mana=12;r.state.players[0]!.vp=10;
 const source='p1-servant.muramasa.skill.sc-muramasa-2';dispatch(r,owner,{type:'skip_normal_move'});dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:source});const supplement=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&c.definitionId!==id));expect(supplement).toBeDefined();dispatch(r,owner,supplement!);dispatch(r,owner,{type:'confirm_staged_attack'});
 let accepted=false;for(let i=0;i<12&&(r.state.abilityRuntime!.pendingDecision||r.state.abilityRuntime!.responseWindows.length);i++){const rt=r.state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];if(d)dispatch(r,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});else if(w){const pick=w.choices.find(c=>c.cardInstanceId===transformer&&c.abilityId==='sc-muramasa-3.alter-ego-transform');if(pick&&!accepted){dispatch(r,w.controllerId,{type:'resolve_response',windowId:w.id,cardInstanceId:transformer,abilityId:pick.abilityId});accepted=true;}else dispatch(r,w.controllerId,{type:'decline_this_window',windowId:w.id});}}
 expect(accepted).toBe(true);expect(r.state.abilityRuntime!.cardState[source]?.reversed).toBe(true);top(r,copies[2]!.instanceId,...cards(r,'deck').filter(c=>c.definitionId!==id).map(c=>c.instanceId));dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:'sc-muramasa-2.reversed-draw-4-discard-3'});
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(r.state.players[0]!.vp).toBe(4);r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});const discard=r.state.abilityRuntime!.pendingDecision!;expect(discard.min).toBe(3);expect(discard.max).toBe(3);r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:discard.id,selectedIds:discard.candidates.slice(0,3)});expect(signed(r).state.players[0]!.vp).toBe(4);
},60000);

it('real Drake draws the last physical Betrayal and recycles for its earned bonus without opening a dispute or replaying play',()=>{
 let r=room('servant.drake');const generated=stock(r,1)[0]!;
 expect(generated.zone).toBe('deck');expect(provenMasterDeckDrawBonus(r.state,generated,owner)).toBe(true);
 const source='p1-servant.drake.skill.sc-drake-1';
 for(const c of cards(r,'deck').filter(c=>c.instanceId!==generated.instanceId)){c.zone='discard';c.visibility={scope:'public'};}
 expect(cards(r,'deck').map(c=>c.instanceId)).toEqual([generated.instanceId]);expect(cards(r,'discard').some(c=>c.definitionId!==id)).toBe(true);
 const before=cards(r,'hand').length,playsBefore=r.state.abilityRuntime!.attackPlayFacts?.length??0;
 expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(0);r.state.players[0]!.vp=10;
 dispatch(r,owner,{type:'skip_normal_move'});dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:source});
 const basic=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&r.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'));
 expect(basic).toBeDefined();dispatch(r,owner,basic!);dispatch(r,owner,{type:'confirm_staged_attack'});
 expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(r.state.abilityRuntime!.participantEffectDefeats).toBeUndefined();expect(r.state.players[0]!.vp).toBe(10);
 expect(cards(r,'hand')).toHaveLength(before+1);
 expect(r.state.abilityRuntime!.attackPlayFacts?.length).toBe(playsBefore+2);
 const draws=facts(r).filter(e=>e.sourceCardId===source);expect(draws.map(e=>e.details?.kind)).toEqual(['base','bonus']);
 expect(draws[0]?.cardInstanceId).toBe(generated.instanceId);expect(draws[0]?.details?.grantsBonus).toBe('true');expect(draws[1]?.details?.grantsBonus).toBe('false');
 r=signed(r);
 expect(facts(r).filter(e=>e.sourceCardId===source)).toEqual(draws);
 expect(r.state.abilityRuntime!.attackPlayFacts?.length).toBe(playsBefore+2);
 expect(r.dispatchPlayerAction(owner,{type:'confirm_staged_attack'}).ok).toBe(false);
 expect(facts(r).filter(e=>e.sourceCardId===source)).toEqual(draws);expect(signed(r).state.players[0]!.vp).toBe(10);
},30000);

it('real Okita selected extra play draws the last physical Betrayal then recycles its earned bonus once',()=>{
 let r=room('servant.okita');const generated=stock(r,1)[0]!;next(r);
 const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);
 expect(normal).toHaveLength(8);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
 top(r,...normal.map(c=>c.instanceId));entry(r);r.state.players[0]!.mana=12;r.state.players[0]!.vp=10;
 dispatch(r,owner,{type:'skip_normal_move'});const source='p1-servant.okita.skill.sc-okita-1',ability='sc-okita-1.sincerity-flag';
 playPair(r,owner,source);
 expect(generated.zone).toBe('deck');
 for(const c of cards(r,'deck').filter(c=>c.instanceId!==generated.instanceId)){c.zone='discard';c.visibility={scope:'public'};}
 expect(cards(r,'deck').map(c=>c.instanceId)).toEqual([generated.instanceId]);expect(cards(r,'discard').some(c=>c.definitionId!==id)).toBe(true);
 const before=cards(r,'hand').length,priorPlays=r.state.abilityRuntime!.attackPlayFacts?.length??0;
 dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:ability});
 const d=r.state.abilityRuntime!.pendingDecision!;
 const choice=d.candidates.find(id=>cards(r,'hand').some(c=>c.instanceId===id&&c.definitionId!=='master.roche.skill.s2'))!;
 expect(choice).toBeDefined();r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:[choice]});
 expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(r.state.abilityRuntime!.participantEffectDefeats).toBeUndefined();
 expect(r.state.players[0]!.vp).toBe(10);expect(cards(r,'hand')).toHaveLength(before+1);
 expect(r.state.cards.find(c=>c.instanceId===choice)?.zone).toBe('attack_area');
 expect(r.state.abilityRuntime!.attackPlayFacts?.length).toBe(priorPlays+1);
 const draws=facts(r).filter(e=>e.sourceCardId===source);expect(draws.map(e=>e.details?.kind)).toEqual(['base','bonus']);
 expect(draws[0]?.cardInstanceId).toBe(generated.instanceId);expect(draws[0]?.details?.grantsBonus).toBe('true');
 r=signed(r);expect(r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:[choice]}).ok).toBe(false);
 expect(facts(r).filter(e=>e.sourceCardId===source)).toEqual(draws);expect(r.state.abilityRuntime!.attackPlayFacts?.length).toBe(priorPlays+1);
},30000);

it('real retired Melusine draw keeps its completed Roche dispute after the actual Albion transformation',()=>{
 let r=room('servant.melusine');stock(r,3);
 const s=r.state,horizon='p1-servant.melusine.skill.sc-melusine-1',source='p1-servant.melusine.skill.sc-melusine-2',ability='sc-melusine-2.peri-dancer';
 // First native loss reveals Horizon. A real opposing attack is played, not a fabricated result or replacement.
 s.players[0]!.locationId='miyama_town';const foe=s.players[1]!;foe.locationId='miyama_town';foe.mana=20;s.round.prioritySeat=foe.seat;
 dispatch(r,foe.id,{type:'skip_normal_move'});
 const attack=r.getPlayerView(foe.id).legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'&&Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower)>0));
 expect(attack).toBeDefined();dispatch(r,foe.id,attack!);
 if(!r.getPlayerView(foe.id).legalActions.some(a=>a.type==='confirm_staged_attack')){
  const other=r.getPlayerView(foe.id).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown);expect(other).toBeDefined();dispatch(r,foe.id,other!);
 }
 dispatch(r,foe.id,{type:'confirm_staged_attack'});
 const lossRound=s.round.roundNumber;s.round.activePhase='battle';s.round.prioritySeat=1;
 (r as unknown as {resolveBattlePhase():void}).resolveBattlePhase();clean(r);
 expect(r.battleHistory.some(b=>b.battlefieldId==='miyama_town'&&b.winnerPlayerIds.includes(foe.id))).toBe(true);
 expect(r.state.cards.find(c=>c.instanceId===horizon)?.visibility.scope).toBe('public');
 expect(r.state.players[0]!.servantCardId).toBe('servant.melusine');
 for(const c of cards(r,'hand')){c.zone='discard';c.visibility={scope:'public'};}
 for(let i=0;i<14&&r.state.round.roundNumber===lossRound;i++){
  if(r.state.round.activePhase==='round_end')r['startNextRound']();else r.advanceToNextDecision();clean(r);
 }
 expect(r.state.round.roundNumber).toBe(lossRound+1);
 const copies=cards(r,'deck').filter(c=>c.definitionId===id);expect(copies).toHaveLength(3);
 const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==id).slice(0,8);expect(normal).toHaveLength(8);
 for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
 top(r,copies[0]!.instanceId,copies[1]!.instanceId,...normal.map(c=>c.instanceId));entry(r);
 expect(cards(r,'hand').filter(c=>c.definitionId===id)).toHaveLength(2);r.state.players[0]!.vp=10;r.state.players[0]!.mana=12;
 const move=r.getPlayerView(owner).legalActions.find(a=>a.type==='normal_move');expect(move).toBeDefined();dispatch(r,owner,move!);
 dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:source});const supplement=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&cards(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&c.definitionId!==id));expect(supplement).toBeDefined();dispatch(r,owner,supplement!);dispatch(r,owner,{type:'confirm_staged_attack'});
 top(r,copies[2]!.instanceId,...cards(r,'deck').filter(c=>c.definitionId!==id).map(c=>c.instanceId));dispatch(r,owner,{type:'activate_ability',cardInstanceId:source,abilityId:ability});const route=r.state.abilityRuntime!.pendingDecision!;expect(route.candidates).toContain('moved');dispatch(r,owner,{type:'choose_target',decisionId:route.id,selectedIds:['moved']});
 const dispute=r.state.abilityRuntime!.pendingDecision!;expect(dispute.target.id).toBe('participant-dispute');r=signed(r);dispatch(r,owner,{type:'choose_target',decisionId:dispute.id,selectedIds:['decline']});
 expect(r.state.players[0]!.vp).toBe(4);r=signed(r);
 // Actual second loss consumes already revealed Horizon; the participant assignment itself causes loss.
 for(const p of r.state.players)p.locationId=p.id===owner||p.id===foe.id?'miyama_town':'shinto';
 r.state.round.activePhase='battle';
 const start=r.state.round.startingSeat??1, ordered=r.state.players.filter(p=>p.status==='active').sort((a,b)=>Number(a.seat<start)-Number(b.seat<start)||a.seat-b.seat);
 const last=ordered[ordered.length-1]!;r.state.round.prioritySeat=last.seat;const result=r.passPriority(last.id);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);clean(r);
 expect(r.state.players[0]!.servantCardId).toBe('servant.albion');
 expect(r.state.cards.find(c=>c.instanceId===source)?.zone).toBe('removed_from_game');
 expect(r.state.abilityRuntime!.events.filter(e=>e.type==='servant_replaced'&&e.sourceCardId===horizon)).toHaveLength(1);
 expect(r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.generatedBy===horizon&&c.definitionId.startsWith('servant.albion.skill.'))).toHaveLength(3);
 expect(validParticipantDisputeState(r.state),'completed dispute historical provenance').toBe(true);
 r=signed(r);expect(r.state.players[0]!.servantCardId).toBe('servant.albion');
 expect(r.state.abilityRuntime!.events.filter(e=>e.type==='participant_dispute_done')).toHaveLength(1);
 // Independently reject invalid history at the shared semantic gate, not merely at the signature layer.
 const proof=r.state.abilityRuntime!.events.findIndex(e=>e.type==='servant_replaced'&&e.sourceCardId===horizon);
 const opened=r.state.abilityRuntime!.events.findIndex(e=>e.type==='participant_dispute_open');
 const settled=r.state.abilityRuntime!.events.findIndex(e=>e.type==='participant_dispute_done');
 expect(settled).toBeGreaterThan(opened);expect(proof).toBeGreaterThan(settled);
 for(const tamper of ['wrong-actor','wrong-provider','missing','duplicate','before-draw','before-settled','wrong-retired-owner','wrong-generated-slot'] as const){
  const forged=structuredClone(r.state),events=forged.abilityRuntime!.events,receipt=events[proof]!;
  if(tamper==='wrong-actor')receipt.playerId=foe.id;
  if(tamper==='wrong-provider')receipt.sourceCardId=source;
  if(tamper==='missing')events.splice(proof,1);
  if(tamper==='duplicate')events.push({...receipt});
  if(tamper==='before-draw'){events.splice(proof,1);events.splice(opened-6,0,receipt);}
  if(tamper==='before-settled'){events.splice(proof,1);events.splice(settled,0,receipt);}
  if(tamper==='wrong-retired-owner')forged.cards.find(c=>c.instanceId===source)!.ownerPlayerId=foe.id;
  if(tamper==='wrong-generated-slot')forged.cards.find(c=>c.generatedBy===horizon&&c.definitionId==='servant.albion.skill.sc-albion-1')!.generatedBy=source;
  expect(validParticipantDisputeState(forged),tamper).toBe(false);
 }
 expect(validParticipantDisputeState(r.state)).toBe(true);
},60000);
