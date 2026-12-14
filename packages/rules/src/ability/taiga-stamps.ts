import type { GameState } from '../schema/game';
export const TIGER = 'taiga_fates_guide';
export const TIGER_CARD = 'master.taiga.skill.s1a';
export function tigerSource(definitionId:string, ability:any):boolean {
 const t=ability?.targets?.[0], c=t?.constraints?.[0], e=ability?.effects?.[0];
 return definitionId===TIGER_CARD && ability?.id==='taiga.fates-guide' && ability.kind==='forced_trigger' &&
 ability.activation?.trigger==='after_controller_wins_battle' && Object.keys(ability.activation).length===1 &&
 ability.targets?.length===1 && t?.id==='battle_losers' && t.type==='player' && t.selector==='battle_result_losers' &&
 t.selection==='all' && t.count?.min===0 && t.count.max===99 && t.constraints?.length===1 && c?.type==='not_controller' &&
 Object.keys(c).length===1 && ability.effects?.length===1 && e?.type===TIGER && Object.keys(e).length===1 &&
 ['cost','conditions','creates','ruleModifiers'].every(k=>!(ability[k]?.length));
}
export function tigerCount(state:GameState,id:string):number{
 const n=state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[id]?.taigaTigerStampCount;
 return typeof n==='number' && Number.isSafeInteger(n) && n>0 ? n : 0;
}

export const WORKSHOP='taiga_domestic_carnage';
export function workshopSource(id:string,a:any):boolean {
 return id==='master.taiga.skill.ascension' && a?.id==='taiga.ascension.domestic-carnage' && a.kind==='passive' &&
 a.activation?.trigger==='while_active' && Object.keys(a.activation).length===1 && a.effects?.length===1 && a.effects[0]?.type===WORKSHOP &&
 Object.keys(a.effects[0]).length===1 && ['targets','cost','conditions','creates','ruleModifiers'].every(k=>!(a[k]?.length));
}
export function workshopActive(s:GameState,loc:string|undefined):boolean {
 if(loc!=='magic_workshop')return false;
 return s.cards.some(c=>c.definitionId==='master.taiga.skill.ascension' && c.ownerPlayerId===c.controllerPlayerId &&
 (c.zone==='attack_area'||c.zone==='field') && s.players.some(p=>p.status==='active'&&p.id===c.controllerPlayerId&&p.masterCardId==='master.taiga') &&
 s.abilityRuntime?.cardState[c.instanceId]?.active===true && s.abilityRuntime.cardState[c.instanceId]?.faceDown===false &&
 s.abilityRuntime.pack.cards[c.definitionId]?.abilities.some(a=>workshopSource(c.definitionId,a)));
}
