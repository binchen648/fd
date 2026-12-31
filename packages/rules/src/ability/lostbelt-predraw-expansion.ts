import { ALIEN_CLIMAX_IDS } from './olga-olive-branch';
import { validLostbeltEventPile } from '../core/alien-lostbelt-event-pile';
import { currentIndiaCycle } from './peperoncino-era-cycle';
import { isIndiaCycleInstall } from './loader';
import type { GameState } from '../schema/game';
import type { PendingDecision } from './types';

export const PRE_DRAW_EXPANSION='alien_crypter_predraw_expansion';
export const expansionOfferKey=(playerId:string)=>'lostbelt.predraw-expansion:'+playerId;

/** Only the formal India steward currently has a playable, registered regional expansion. */
export function preDrawExpansionDecision(s:GameState,id:string):PendingDecision|undefined {
  const round=s.round.roundNumber;
  const primary=round===10&&s.currentSituationCardId===ALIEN_CLIMAX_IDS[1];
  const additional=round>10&&s.extraActiveSituationCardIds?.includes(ALIEN_CLIMAX_IDS[1]);
  if(s.round.activePhase!=='round_start'||!(primary||additional))return;
  const opening=((s as GameState & {modeState?:unknown}).modeState as {roundOpening?:{nextEvent?:number;drawCursor?:number}}|undefined)?.roundOpening;
  if(opening?.nextEvent!==0||opening.drawCursor!==undefined||!validLostbeltEventPile(s.lostbeltEventPile)||primary&&s.lostbeltEventPile.drawn.length)return;
  const cycle=currentIndiaCycle(s),r=s.abilityRuntime;
  if(!cycle||!r||r.preventEffects||cycle.entryRound===round||r.abilityUsage[expansionOfferKey(cycle.controllerId)]===round)return;
  const owner=s.players.find(p=>p.id===cycle.controllerId&&p.status==='active'&&p.masterCardId==='master.peperoncino');
  if(!owner||r.pack.characters?.['master.peperoncino']?.kind!=='master')return;
  const source=s.cards.find(c=>c.ownerPlayerId===owner.id&&c.controllerPlayerId===owner.id&&c.zone==='skill'&&c.definitionId==='master.peperoncino.skill.s1');
  if(!source||!r.pack.cards[source.definitionId]?.abilities.some(a=>isIndiaCycleInstall(a,source.definitionId)))return;
  const options=[{id:'expand',label:'在深山町扩张（使用本回合扩张）'},{id:'skip',label:'放弃开场扩张（保留本回合入场扩张）'}];
  return {id,controllerId:owner.id,context:{sourceCardId:source.instanceId,abilityId:'peperoncino.india-steward',controllerId:owner.id,variables:{},selections:{}},
    min:1,max:1,candidates:options.map(o=>o.id),target:{id:PRE_DRAW_EXPANSION,type:'choice',count:{min:1,max:1},options},remainingEffects:[]};
}
