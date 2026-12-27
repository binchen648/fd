import { getEnabledLocations } from '../core/map-engine';
import type { GameState, EventPlacementState } from '../schema/game';
import type { AuthoringAbility } from './types';
import { effectiveEventPlacementVp } from './event-challenge';
import { eventPoolComponentAmount } from './event-reward-component-bonus';

export const NITO_MAGIC_CARD='servant.nitocris.skill.sc-nitocris-1';
export const NITO_MAGIC_ABILITY='sc-nitocris-1.egyptian-magic';
export const NITO_MAGIC_CHOICE='nitocris-burial:';
const S2='servant.nitocris.skill.sc-nitocris-2';
export function rawNitocrisMagic() {
  return { id:NITO_MAGIC_ABILITY, kind:'phase_action',
    printedClause:'\u57c3\u53ca\u9b54\u672f-\u884c\u52a8\u9636\u6bb5\uff1a\u4e09\u500d\u5316\u4f60\u7684\u5730\u5229\u3002\u82e5\u4f60\u8d62\u5f97\u6218\u6597\uff0c\u9009\u62e9\u4e00\u5f20\u8be5\u6218\u6597\u4e2d\u7684\u4e8b\u4ef6\u724c\uff0c\u4f60\u4e0d\u83b7\u5f97\u8be5\u4e8b\u4ef6\u724c\u63d0\u4f9b\u7684\u6218\u679c\uff0c\u6539\u4e3a\u83b7\u5f97\u7b49\u540c\u4e8e\u6b64\u6218\u679c\u70b9\u6570\u7684\u9b54\u529b\u5e76\u5c06\u8be5\u4e8b\u4ef6\u724c\u3010\u57cb\u846c\u3011\u4e8e\u6b64\u724c\u4e0b\u3002',
    activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},
    conditions:[{type:'source_owned'}],targets:[],cost:[],creates:[],ruleModifiers:[],
    effects:[{type:'create_modifier',modifier:{type:'terrain_multiplier',target:'controller',value:3,duration:'this_round'}}],
    lifecycle:{}, limit:{}, visibility:{}, responseWindow:{order:'turn_order',passBehavior:'decline_this_window'},
    execution:{mode:'automatic',allowedOperations:[]},
  };
}
function canon(v:unknown):unknown {
  if(Array.isArray(v))return v.map(canon);
  if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined)
    .sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,canon(x)]));
  return v;
}
export const exactNitocrisMagic=(a:AuthoringAbility):boolean =>
  JSON.stringify(canon(a))===JSON.stringify(canon(rawNitocrisMagic()));

type ChoiceRow={id:string;index:number;cardId:string;vp:number;effectiveVp?:number;ownVpReduction:number};
export interface NitocrisBurialOffer {
  id:string;round:number;controllerId:string;sourceId:string;battlefieldId:string;rows:ChoiceRow[];
}
export interface NitocrisBuriedEvent {
  physicalId:string;controllerId:string;sourceId:string;round:number;printedVp:number;placement:EventPlacementState;
}
type Mode={
  nitocrisBurialPending?:NitocrisBurialOffer;nitocrisBuriedEvents?:NitocrisBuriedEvent[];
  terrainMultipliers?:Array<{playerId?:string;sourceCardId?:string;abilityId?:string;multiplier?:number;expiresAtRound?:number}>;
};
export function nitocrisMode(s:GameState):Mode {
  return ((s as GameState & {modeState?:Mode}).modeState??={});
}
const peekMode=(s:GameState)=>(s as GameState & {modeState?:Mode}).modeState;
export function nitocrisBurialPending(s:GameState):NitocrisBurialOffer|undefined {
  return peekMode(s)?.nitocrisBurialPending;
}
export function nitocrisBuriedEventsOf(s:GameState,controllerId:string):readonly NitocrisBuriedEvent[] {
  return (peekMode(s)?.nitocrisBuriedEvents??[]).filter(row=>row.controllerId===controllerId);
}
function hasWinMultiplier(s:GameState,controllerId:string):boolean {
  return s.abilityRuntime!.ongoingEffects.some(o=>o.ruleModifiers.some(m=>{
    const d=m.definition,scope=d.scope as Record<string,unknown>|undefined;
    return d.rule==='battle.win_vp_multiplier'&&d.operation==='set'&&Number(d.value)>1&&
      (scope?.subject==='all_players'||m.controllerId===controllerId);
  }));
}
export function makeNitocrisBurialOffer(s:GameState,printedVp:(id:string)=>number|undefined):NitocrisBurialOffer|undefined {
  const r=s.abilityRuntime,mode=peekMode(s),round=s.round.roundNumber;
  if(!r||r.preventEffects||s.round.activePhase!=='battle')return;
  for(const source of s.cards){
    const controller=s.players.find(p=>p.id===source.controllerPlayerId&&p.status==='active');
    const def=r.pack.cards[source.definitionId];
    if(!controller||!def||!('ownerId' in def)||def.ownerId!=='servant.nitocris'||source.definitionId!==NITO_MAGIC_CARD||
      source.zone!=='attack_area'||source.ownerPlayerId!==controller.id||!r.cardState[source.instanceId]?.active||
      r.cardState[source.instanceId]?.faceDown||!def.abilities.some(exactNitocrisMagic)||
      r.usedAbilities[source.instanceId+':'+NITO_MAGIC_ABILITY]!==round||
      !mode?.terrainMultipliers?.some(m=>m.sourceCardId===source.instanceId&&m.playerId===controller.id&&
        m.abilityId===NITO_MAGIC_ABILITY&&m.multiplier===3&&m.expiresAtRound===round+1)||
      mode.nitocrisBuriedEvents?.some(e=>e.sourceId===source.instanceId&&e.round===round)||
      hasWinMultiplier(s,controller.id)||
      s.cards.some(c=>c.definitionId===S2&&c.controllerPlayerId===controller.id&&c.zone==='attack_area'&&
        r.cardState[c.instanceId]?.active&&!r.cardState[c.instanceId]?.faceDown)||
      r.attackPlayFacts?.some(f=>f.definitionId===S2&&f.playerId===controller.id&&f.round===round&&!f.faceDown))continue;
    const battle=s.battleResults.find(b=>b.battlefieldId===controller.locationId&&
      b.winnerPlayerIds.includes(controller.id));
    const eventPool=battle?.eventVpPool;
    const competition=battle?.competitionVpPool;
    const base=battle?.baseVpPerWinner;
    if(!battle || typeof eventPool!=='number' || !Number.isSafeInteger(eventPool) || eventPool<0 ||
        typeof competition!=='number' || !Number.isSafeInteger(competition) || competition<0 ||
        typeof base!=='number' || !Number.isSafeInteger(base) || base<0)continue;
    const numberOfWinners=battle.winnerPlayerIds.length;
    const pool=eventPool+competition;
    const split=Math.ceil(pool/numberOfWinners);
    if(!Number.isSafeInteger(pool) || base!==split && base!==pool)continue;
    const individualReward=(remaining:number)=>base===split?Math.ceil(remaining/numberOfWinners):remaining;
    const id=NITO_MAGIC_CHOICE+round+':'+battle.battlefieldId+':'+controller.id;
    const rows=s.eventPlacements.flatMap((p,index)=>{
      const vp=printedVp(p.eventCardId);
      if(p.locationId!==battle.battlefieldId||p.visibility.scope!=='public'||typeof vp!=='number'||
         !Number.isSafeInteger(vp)||vp<0||vp!==p.victoryPoints||vp>eventPool)return [];
      // Keep the physical printed value as burial identity. Only the new
      // effective printed-pool increment converts with this card; do not
      // fold independent challenge or event-text rewards into the burial.
      const effectiveVp=vp+eventPoolComponentAmount(s,p)-effectiveEventPlacementVp(p);
      if(!Number.isSafeInteger(effectiveVp)||effectiveVp<vp||effectiveVp>eventPool)return [];
      return [{id:id+':'+index,index,cardId:p.eventCardId,vp,
        ...(effectiveVp!==vp?{effectiveVp}:{}),ownVpReduction:base-individualReward(pool-effectiveVp)}];
    });
    if(rows.length)return {id,round,controllerId:controller.id,sourceId:source.instanceId,battlefieldId:battle.battlefieldId,rows};
  }
}


export const NITO_RESTORE_ABILITY = 'sc-nitocris-2.return-buried-events';
export const NITO_RESTORE_TARGET = 'nitocris-buried-events';
const NITO_RESTORE = {
  "id": "sc-nitocris-2.return-buried-events",
  "kind": "phase_action",
  "printedClause": "行动阶段：将任意张被【埋葬】的事件牌放置于你所在的战场，你获得等于它们合计战果点数的合计威力。",
  "activation": {
    "phase": "action",
    "opens": "controller_action_window",
    "requiresSourceState": "active"
  },
  "conditions": [
    {
      "type": "controller_at_battlefield"
    }
  ],
  "targets": [],
  "effects": [],
  "limit": {
    "type": "per_round",
    "uses": 1,
    "scope": "this_card"
  },
  "execution": {
    "mode": "automatic",
    "allowedOperations": []
  },
  "cost": [],
  "creates": [],
  "ruleModifiers": [],
  "lifecycle": {},
  "visibility": {},
  "responseWindow": {
    "order": "turn_order",
    "passBehavior": "decline_this_window"
  }
};
export function nitocrisRestorationRows(s: GameState, sourceId: string, controllerId: string, a: AuthoringAbility) {
  const r = s.abilityRuntime;
  const owner = s.players.find(p => p.id === controllerId);
  const card = s.cards.find(c => c.instanceId === sourceId);
  const battlefield = getEnabledLocations(s.map, s.locationConfig).find(l => l.id === owner?.locationId &&
    (l.tags.includes('battlefield') || l.rewardHooks.includes('battle_rewards')));
  const physical = r?.cardState[sourceId];
  if (!r || r.preventEffects || s.round.activePhase !== 'action' || owner?.status !== 'active' ||
      owner.seat !== s.round.prioritySeat || !battlefield || owner.servantCardId !== 'servant.nitocris' ||
      card?.definitionId !== S2 || card.ownerPlayerId !== controllerId || card.controllerPlayerId !== controllerId ||
      card.zone !== 'attack_area' || card.generatedBy !== undefined || !physical?.active || physical.faceDown ||
      physical.temporaryAttack || r.usedAbilities[sourceId + ':' + NITO_RESTORE_ABILITY] === s.round.roundNumber ||
      JSON.stringify(canon(a)) !== JSON.stringify(canon(NITO_RESTORE))) return;
  const candidates = (peekMode(s)?.nitocrisBuriedEvents ?? []).filter(row =>
    row.controllerId === controllerId && row.round < s.round.roundNumber &&
    Number.isSafeInteger(row.printedVp) && row.printedVp >= 0 &&
    row.placement.victoryPoints === row.printedVp && row.placement.visibility.scope === 'public' &&
    s.cards.some(source => source.instanceId === row.sourceId && source.definitionId === NITO_MAGIC_CARD &&
      source.ownerPlayerId === controllerId && source.generatedBy === undefined));
  if (!candidates.length || new Set(candidates.map(c => c.physicalId)).size !== candidates.length) return;
  return {
    battlefield: battlefield.id,
    candidates,
    target: {
      id: NITO_RESTORE_TARGET, type: 'choice', count: { min: 0, max: candidates.length },
      options: candidates.map(row => ({ id: row.physicalId, eventCardId: row.placement.eventCardId, printedVp: row.printedVp })),
    },
  };
}

export const NITO_FESTIVAL_ABILITY='sc-nitocris-3.holy-festival';
const NITO_FESTIVAL_CARD='servant.nitocris.skill.sc-nitocris-3';
const HOLY_FESTIVAL={
  "id": "sc-nitocris-3.holy-festival",
  "kind": "phase_action",
  "printedClause": "\u5723\u796d-\u884c\u52a8\u9636\u6bb5\uff1a\u6bcf\u6709\u4e00\u5f20\u88ab\u3010\u57cb\u846c\u3011\u7684\u4e8b\u4ef6\u724c\uff0c\u4f60\u83b7\u5f971\u70b9\u6218\u679c\u3002",
  "activation": {
    "phase": "action",
    "opens": "controller_action_window",
    "requiresSourceState": "active"
  },
  "conditions": [],
  "targets": [],
  "cost": [],
  "creates": [],
  "ruleModifiers": [],
  "effects": [
    {
      "type": "adjust_victory_points",
      "amount": 1
    }
  ],
  "lifecycle": {},
  "limit": {},
  "visibility": {},
  "responseWindow": {
    "order": "turn_order",
    "passBehavior": "decline_this_window"
  },
  "execution": {
    "mode": "automatic",
    "allowedOperations": []
  }
};

/** A verified live S3 reads the physical burial collection, then the ordinary VP effect grants it. */
export function nitocrisFestivalVp(s:GameState,sourceId:string,controllerId:string,
  a:AuthoringAbility):number|undefined {
  const physical=s.cards.find(c=>c.instanceId===sourceId);
  const controller=s.players.find(p=>p.id===controllerId);
  const state=s.abilityRuntime?.cardState[sourceId];
  if(s.round.activePhase!=='action'||s.abilityRuntime?.preventEffects||
    controller?.status!=='active'||controller.seat!==s.round.prioritySeat||
    physical?.definitionId!==NITO_FESTIVAL_CARD||physical.zone!=='attack_area'||
    physical.controllerPlayerId!==controllerId||!state?.active||state.faceDown||
    JSON.stringify(canon(a))!==JSON.stringify(canon(HOLY_FESTIVAL)))return;
  return new Set(peekMode(s)?.nitocrisBuriedEvents?.map(e=>e.physicalId)??[]).size;
}
