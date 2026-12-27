import { whiteoutWindowSource, WHITEOUT_RESPONSE } from '../ability/alien-blank-earth';
import type { AbilityPlayerView, ResponseWindow } from '../ability/types';
import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { activeExactEvents, ANGEL_GRANT, ANGEL_HEART, CORE_INTRUSION, CORE_RETAIN, LAST_LAUGH, LAST_REWARD, LAST_SHUFFLE, LAST_DISCARD, BLUE_MAGIC, BLUE_MAGIC_REWARD } from '../ability/event-reward-routing';
import { blueMagicWindowAmount } from '../ability/event-reward-component-bonus';
import { publicEventSource } from './public-event-source';

const windows = new Map([
  [ANGEL_GRANT, [ANGEL_HEART, '选择获得裁决者令咒的败者']],
  [CORE_RETAIN, [CORE_INTRUSION, '选择获得残留的基础攻击']],
  [LAST_REWARD, [LAST_LAUGH, '选择事件牌去向']],
  [BLUE_MAGIC_REWARD, [BLUE_MAGIC, '战斗胜利奖励']],
] as const);

export function projectPublicEventResponse(s:GameState, view:AbilityPlayerView, viewer:string, w?:ResponseWindow) {
  if (!w || w.controllerId!==viewer || w.kind!=='response' || view.responseWindow?.id!==w.id) return;
  if (w.opens===WHITEOUT_RESPONSE) {
    const source=whiteoutWindowSource(s,w);
    const name=source&&publicEventSource(s,source.placement)?.name;
    const option=view.legalActions.find(action=>action.type==='resolve_response'&&action.windowId===w.id&&
      action.abilityId===WHITEOUT_RESPONSE&&action.cardInstanceId===source?.placement.ruleInstanceId);
    if(!name||option?.type!=='resolve_response')return;
    return {title:'《'+name+'》· 白纸化响应',candidates:[{
      id:option.cardInstanceId+':'+option.abilityId,kind:'option' as const,
      label:'本回合不受此事件影响',publicEventResponse:true as const,
    }]};
  }
  if (!w.event.battlefieldId) return;
  const spec=windows.get(w.opens);
  if (!spec) return;
  const source=w.opens===BLUE_MAGIC_REWARD ? w.choices[0]?.cardInstanceId : w.event.sourceCardId;
  const p=activeExactEvents(s,w.event.battlefieldId as LocationId,spec[0]).find(p=>p.ruleInstanceId===source);
  const name=p && publicEventSource(s,p)?.name;
  if (!name) return;
  const candidates=view.legalActions.flatMap(a=>{
    if (a.type!=='resolve_response' || a.windowId!==w.id ||
        !w.choices.some(c=>c.controllerId===viewer && c.abilityId===a.abilityId && c.cardInstanceId===a.cardInstanceId)) return [];
    let label:string|undefined;
    if(w.opens===ANGEL_GRANT && a.abilityId===ANGEL_GRANT){
      const seat=view.players.find(p=>p.id===a.cardInstanceId)?.seat;
      if(seat!==undefined)label='向 '+seat+' 号玩家发放裁决者令咒';
    } else if(w.opens===CORE_RETAIN && a.abilityId===CORE_RETAIN){
      const c=view.cards.find(c=>c.instanceId===a.cardInstanceId && (c.controllerPlayerId??c.ownerPlayerId)===viewer && c.zone==='attack_area' && !c.faceDown);
      const face=c?.definitionId && s.abilityRuntime?.pack.cards[c.definitionId];
      if(face && face.cardType==='basic_attack')label='令《'+(c?.effectiveName??face.name)+'》获得残留';
    } else if(w.opens===LAST_REWARD && a.cardInstanceId===source){
      if(a.abilityId===LAST_SHUFFLE)label='洗回事件牌库';
      if(a.abilityId===LAST_DISCARD)label='弃置此事件牌';
    } else if(w.opens===BLUE_MAGIC_REWARD && a.abilityId===BLUE_MAGIC_REWARD && a.cardInstanceId===source){
      const amount=blueMagicWindowAmount(s,w);
      if(amount!==undefined)label='魔力上限 +'+amount+'，恢复 '+amount+' 魔力';
    }
    return label?[{id:a.cardInstanceId+':'+a.abilityId,kind:'option' as const,label,publicEventResponse:true as const}]:[];
  });
  if(!candidates.length)return;
  return {title:'《'+name+'》：'+spec[1],candidates};
}
