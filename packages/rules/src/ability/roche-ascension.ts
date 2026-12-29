import type {GameState} from '../schema/game';

import type {AuthoringAbility,EffectContext,SafeEvent} from './types';
import {doEventPositionsOfTypesInOrder,doHasProcessedEvent} from '../do-incremental-capture';

import {acceptsRocheAscension,ROCHE_ASCENSION,ROCHE_ASCENSION_ABILITY,ROCHE_LOST_SKILLS} from './roche-ascension-contract';
export const ROCHE_ASCENSION_COMMITTED='roche_ascension_committed';
function nativeGrant(s:GameState,owner:string){
 const r=s.abilityRuntime,player=s.players.find(p=>p.id===owner&&p.masterCardId==='master.roche');
 if(!r||!player)return;
 const host=s.cards.find(c=>c.instanceId==='master-ascension:'+owner+':'+ROCHE_ASCENSION&&c.definitionId===ROCHE_ASCENSION&&c.ownerPlayerId===owner&&!!c.generatedBy);
 if(!host||!r.pack.cards[ROCHE_ASCENSION]?.abilities.some(a=>acceptsRocheAscension(ROCHE_ASCENSION,a)))return;
 const provider=s.cards.find(c=>c.instanceId===host.generatedBy&&c.instanceId===owner+'-'+c.definitionId&&c.ownerPlayerId===owner&&c.generatedBy===undefined);
 const d=provider&&r.pack.cards[provider.definitionId];
 if(!provider||!d||!('ownerId' in d)||d.ownerId!==player.servantCardId||provider.definitionId!=='servant.shakespeare.skill.sc-shakespeare-2'||!d.abilities.some(a=>a.id==='sc-shakespeare-2.role-reversal'&&a.effects.length===1&&a.effects[0]?.type==='unlock_controller_master_ascension'))return;
 const grants=doEventPositionsOfTypesInOrder(r.events,['card_created']).filter(({value:e})=>e.playerId===owner&&e.cardInstanceId===host.instanceId&&e.sourceCardId===provider.instanceId&&e.abilityId==='sc-shakespeare-2.role-reversal'&&e.toZone==='skill'&&e.movedCount===1);
 return grants.length===1?{host,provider,grant:grants[0]!}:undefined;
}
export function trustedRocheSacrifice(s:GameState,ctx:EffectContext,a:AuthoringAbility):boolean {
 const r=s.abilityRuntime,e=ctx.event,g=nativeGrant(s,ctx.controllerId);
 return !!r&&!!g&&g.host.instanceId===ctx.sourceCardId&&g.host.zone==='skill'&&g.host.controllerPlayerId===ctx.controllerId&&g.host.visibility.scope==='public'&&!!e&&e.type==='after_master_ascension_unlocked'&&e.playerId===ctx.controllerId&&e.sourceCardId===ctx.sourceCardId&&/^master-ascension-unlocked-[1-9][0-9]*$/.test(e.id)&&doHasProcessedEvent(r.processedEvents,e.id)&&acceptsRocheAscension(ROCHE_ASCENSION,a)&&!doEventPositionsOfTypesInOrder(r.events,[ROCHE_ASCENSION_COMMITTED]).some(({value:v})=>v.playerId===ctx.controllerId)&&ROCHE_LOST_SKILLS.every(id=>s.cards.some(c=>c.instanceId===ctx.controllerId+'-'+id&&c.definitionId===id&&c.ownerPlayerId===ctx.controllerId&&c.zone==='skill'));
}
export function readRocheSacrifice(s:GameState,owner:string):number|undefined {
 const r=s.abilityRuntime,g=nativeGrant(s,owner);if(!r||!g)return;
 const rows=doEventPositionsOfTypesInOrder(r.events,[ROCHE_ASCENSION_COMMITTED,'command_seals_adjusted','visual_card_transition_committed']);
 const commits=rows.filter(({value:e})=>e.type===ROCHE_ASCENSION_COMMITTED&&e.playerId===owner);if(commits.length!==1)return;
 const {value:e,position}=commits[0]!,lost=Number(e.details?.lostSeals);
 if(position<=g.grant.position||e.controllerId!==owner||e.visibility!==owner||e.sourceCardId!==g.host.instanceId||e.abilityId!==ROCHE_ASCENSION_ABILITY||!Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>s.round.roundNumber||!/^master-ascension-unlocked-[1-9][0-9]*$/.test(e.triggerEventId??'')||!doHasProcessedEvent(r.processedEvents,e.triggerEventId!)||Object.keys(e).length!==9||Object.keys(e.details??{}).length!==1||!Number.isSafeInteger(lost)||lost<0||String(lost)!==e.details?.lostSeals)return;
 const same=(v:SafeEvent)=>v.playerId===owner&&v.sourceCardId===g.host.instanceId&&v.abilityId===ROCHE_ASCENSION_ABILITY;
 const losses=rows.filter(x=>x.position>g.grant.position&&x.position<position&&x.value.type==='command_seals_adjusted'&&same(x.value));
 if(lost?losses.length!==1||losses[0]!.value.controllerId!==owner||losses[0]!.value.resource!=='command_seals'||losses[0]!.value.before!==lost||losses[0]!.value.after!==0||losses[0]!.value.delta!==-lost||losses[0]!.value.details?.sealSemantic!=='forced_removal':losses.length!==0)return;
 for(const id of ROCHE_LOST_SKILLS){const c=s.cards.find(c=>c.instanceId===owner+'-'+id&&c.definitionId===id&&c.ownerPlayerId===owner);if(!c||c.zone!=='removed_from_game'||rows.filter(x=>x.position>g.grant.position&&x.position<position&&x.value.type==='visual_card_transition_committed'&&same(x.value)&&x.value.cardInstanceId===c.instanceId&&x.value.fromZone==='skill'&&x.value.toZone==='removed_from_game'&&x.value.details?.transitionKind==='remove_from_game').length!==1)return;}
 return lost;
}
export function validRocheSacrificeState(s:GameState):boolean {
 const r=s.abilityRuntime;if(!r)return true;
 const owners=s.players.filter(p=>p.masterCardId==='master.roche').map(p=>p.id),rows=doEventPositionsOfTypesInOrder(r.events,[ROCHE_ASCENSION_COMMITTED]);
 if(rows.some(({value:e})=>!e.playerId||!owners.includes(e.playerId)))return false;
 return owners.every(owner=>{const granted=s.cards.some(c=>c.definitionId===ROCHE_ASCENSION&&c.ownerPlayerId===owner),committed=rows.some(({value:e})=>e.playerId===owner);return granted||committed?readRocheSacrifice(s,owner)!>=0:!granted&&!committed;});
}
