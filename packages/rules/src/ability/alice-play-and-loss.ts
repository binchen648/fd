import type { LocationId } from '../schema/location';
import type { GameState } from '../schema/game';
import { isActiveCardSource } from '../core/card-source-state';
import type { AuthoringAbility } from './types';

export const SOURCE = 'master.alice.skill.s1';
export const ALICE_TAX = 'alice.s1.tax';
export const ALICE_LOSS = 'alice.s1.record-loss';
export const ALICE_NATIVE_EFFECTS = ['multi_presence_post_play_mana_loss', 'multi_presence_record_battle_loss'];
export const aliceLossRoundKey = (playerId: string) => 'alice:last-battle-loss:'+playerId;

export function isAliceNativePlayOrLoss(a: AuthoringAbility | undefined, source: string): boolean {
  if (source!==SOURCE || !a || a.kind!=='forced_trigger' || a.execution.mode!=='automatic' ||
    a.execution.allowedOperations.length || a.effects.length!==1 ||
    [a.conditions,a.targets,a.cost,a.creates,a.bindings??[],a.ruleModifiers].some(list=>list.length) ||
    [a.lifecycle,a.limit,a.visibility].some(row=>Object.keys(row).length) ||
    (Object.keys(a.responseWindow).length!==0 && !(Object.keys(a.responseWindow).length===2 &&
      a.responseWindow.order==='turn_order' && a.responseWindow.passBehavior==='decline_this_window')) ||
    Object.keys(a.activation).length!==1) return false;
  const e=a.effects[0]!;
  if (e.presenceKey!=='alice.phantom') return false;
  return a.id===ALICE_TAX && a.activation.trigger==='after_card_batch_played' &&
    e.type===ALICE_NATIVE_EFFECTS[0] && Object.keys(e).length===5 &&
    e.numerator===1 && e.denominator===2 && e.rounding==='ceil' ||
    a.id===ALICE_LOSS && a.activation.trigger==='after_controller_loses_battle' &&
    e.type===ALICE_NATIVE_EFFECTS[1] && Object.keys(e).length===2;
}

export const ALICE_DEPLOY = 'alice.s1.deploy';
export const ALICE_MIRROR = 'alice.s1.mirror';
export const ALICE_DEPLOY_EFFECT = 'multi_presence_deploy';
export const ALICE_MIRROR_EFFECT = 'multi_presence_mirror_move';

export function isAlicePresenceAbility(a: AuthoringAbility | undefined, source: string): boolean {
  if (source!==SOURCE || !a || a.execution.mode!=='automatic' ||
     a.execution.allowedOperations.length || a.effects.length!==1 ||
     [a.conditions,a.cost,a.creates,a.bindings??[],a.ruleModifiers].some(list=>list.length) ||
     [a.lifecycle,a.limit,a.visibility].some(row=>Object.keys(row).length) ||
     Object.entries(a.responseWindow).some(([k,v])=>!(k==='order'&&v==='turn_order'||k==='passBehavior'&&v==='decline_this_window'))) return false;
  const e=a.effects[0]!;
  if(e.presenceKey!=='alice.phantom')return false;
  if(a.id===ALICE_MIRROR)return a.kind==='forced_trigger' && a.activation.trigger==='after_controller_enters_location' &&
    Object.keys(a.activation).length===1 && !a.targets.length && e.type===ALICE_MIRROR_EFFECT && Object.keys(e).length===2;
  const t=a.targets[0], count=t?.count as {min?:number;max?:number}|undefined;
  const constraints=t?.constraints as Array<{type?:string}>|undefined;
  return a.id===ALICE_DEPLOY && a.kind==='phase_action' && a.activation.phase==='advance' &&
    a.activation.opens==='controller_action_window' && Object.keys(a.activation).length===2 &&
    a.targets.length===1 && t?.id==='battlefield' && t.type==='location' && Object.keys(t).length===4 &&
    count?.min===1 && count.max===1 && Object.keys(count).length===2 && constraints?.length===1 &&
    constraints[0]?.type==='any_enabled_location' && Object.keys(constraints[0]).length===1 &&
    e.type===ALICE_DEPLOY_EFFECT && e.target==='battlefield' && Object.keys(e).length===3;
}

export const ALICE_ASCENSION='master.alice.skill.ascension';
export const ALICE_TERRAIN='alice.ascension.terrain';
export const ALICE_SACRIFICE='alice.ascension.sacrifice';
export const ALICE_TERRAIN_EFFECT='multi_presence_share_terrain';
export const ALICE_SACRIFICE_EFFECT='multi_presence_sacrifice_defeat';
export const ALICE_SHARED_EFFECT='multi_presence_shared_player_rule';
export function isAliceSecondaryAbility(a:AuthoringAbility|undefined,source:string):boolean {
  if(!a || a.execution.mode!=='automatic' || a.execution.allowedOperations.length || a.effects.length!==1 ||
    [a.conditions,a.targets,a.cost,a.creates,a.ruleModifiers,a.bindings??[]].some(ls=>ls.length) ||
    [a.limit,a.visibility,a.lifecycle].some(x=>Object.keys(x).length) ||
    Object.entries(a.responseWindow).some(([k,v])=>!(k==='order'&&v==='turn_order'||k==='passBehavior'&&v==='decline_this_window')))return false;
  const e=a.effects[0]!;
  if(e.presenceKey!=='alice.phantom'||Object.keys(e).length!==2)return false;
  if(source===ALICE_ASCENSION&&a.id===ALICE_SACRIFICE)
    return a.kind==='phase_action'&&a.activation.phase==='action'&&a.activation.opens==='controller_action_window'&&
      a.activation.requiresSourceState==='active'&&Object.keys(a.activation).length===3&&e.type===ALICE_SACRIFICE_EFFECT;
  const passive=a.kind==='passive'&&!Object.keys(a.activation).length;
  return passive && (source===ALICE_ASCENSION&&a.id===ALICE_TERRAIN&&e.type===ALICE_TERRAIN_EFFECT ||
    source==='master.alice.skill.s2'&&a.id==='alice.s2.shared-player'&&e.type===ALICE_SHARED_EFFECT);
}
export function aliceAscensionSource(s:GameState,id:string,abilityId:string) {
  const r=s.abilityRuntime;
  const a=r?.pack.cards[ALICE_ASCENSION]?.abilities.find(a=>a.id===abilityId);
  if(!isAliceSecondaryAbility(a,ALICE_ASCENSION)||
    !s.players.some(p=>p.id===id&&p.status==='active'&&p.masterCardId==='master.alice'))return undefined;
  return s.cards.find(c=>c.instanceId==='master-ascension:'+id+':'+ALICE_ASCENSION&&c.definitionId===ALICE_ASCENSION&&
    c.ownerPlayerId===id&&c.controllerPlayerId===id&&!!c.generatedBy&&
    (abilityId===ALICE_SACRIFICE
      ? isActiveCardSource(s,c.instanceId)
      : (c.zone==='skill'&&r?.cardState[c.instanceId]?.faceDown!==true)||isActiveCardSource(s,c.instanceId)));
}
export type AlicePhantom = { location: LocationId; source: string; round: number; terrainSlot?: number };
export function alicePhantom(s:GameState,id:string):AlicePhantom|undefined {
  const token=(s as GameState & {modeState?:{alicePhantoms?:Record<string,AlicePhantom>}}).modeState?.alicePhantoms?.[id];
  return token && aliceNativeSource(s,id,ALICE_DEPLOY)?.instanceId===token.source ? token : undefined;
}
export function presentInExactField(s:GameState,id:string,primary:LocationId|undefined,field:LocationId):boolean {
  return primary===field || alicePhantom(s,id)?.location===field;
}

export function aliceNativeSource(s: GameState, playerId: string, abilityId: string) {
  if (!s.players.some(p=>p.id===playerId && p.status==='active' && p.masterCardId==='master.alice')) return undefined;
  const a=s.abilityRuntime?.pack.cards[SOURCE]?.abilities.find(a=>a.id===abilityId);
  if (!isAliceNativePlayOrLoss(a,SOURCE) && !isAlicePresenceAbility(a,SOURCE)) return undefined;
  const cards=s.cards.filter(c=>c.definitionId===SOURCE && c.ownerPlayerId===playerId &&
    c.controllerPlayerId===playerId && c.zone==='skill');
  return cards.length===1 ? cards[0] : undefined;
}
