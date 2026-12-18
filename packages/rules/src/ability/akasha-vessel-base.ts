import {commitVictoryPoints} from '../core/victory-point-transaction';
import { getEnabledLocations } from '../core/map-engine';
import type { GameState } from '../schema/game';
import type { AuthoringAbility } from './types';

export const AKASHA_MASTER = 'master.akasha';
export const AKASHA_ORIGINAL = 'master.akasha.skill.s6';
export const AKASHA_S1 = 'master.akasha.skill.s1';
export const AKASHA_S1A = 'master.akasha.skill.s1a';
export const AKASHA_S2 = 'master.akasha.skill.s2';
export const AKASHA_S3 = 'master.akasha.skill.s3';
export const AKASHA_S4 = 'master.akasha.skill.s4';
export const AKASHA_S5 = 'master.akasha.skill.s5';
export const AKASHA_FINAL = 'master.akasha.skill.ascension';
export const AKASHA_CLIMAX = 'akasha.ascension.climax';
const KEY = 'akasha.vessel-cycle';
const PREFIX = KEY + ':';
const TEMP = 'akasha_overload_placed';
const HOLDER = PREFIX + 'current';
const AUDIT = PREFIX + 'auditIndex';
const SCORED = PREFIX + 'scored';
const PENDING = PREFIX + 'pendingRound';
const vessels = [1,2,3] as const;
export type AkashaVessel = typeof vessels[number];

export const AKASHA_BASIC_SPECS = {
  'akasha.s1.battlefield-provision': {
    source: AKASHA_S1, trigger: 'game_start',
    effect: {type:'vessel_cycle_game_start_battlefield_provision',cycleKey:KEY,targetDefinitionId:AKASHA_ORIGINAL,temporaryAtEachBattlefield:true},
  },
  'akasha.s1a.initialize': {
    source: AKASHA_S1A, trigger: 'game_start',
    effect: {type:'vessel_cycle_initialize',cycleKey:KEY,initialVessel:'roa',middleVessel:'elesia',finalVessel:'shiki',
      firstMaxVp:5,middleMaxVp:10,firstVpMultiplier:2,middleVpDivisor:2,middleVpRounding:'ceil',repeatPenaltyVp:3,
      lossMargin:5,temporaryDefinitionId:AKASHA_ORIGINAL,ascensionDefinitionId:'master.akasha.skill.ascension',temporaryKeep:2},
  },
  'akasha.s1a.schedule': {
    source: AKASHA_S1A, trigger:'after_controller_loses_battle',
    effect:{type:'vessel_cycle_schedule_reincarnation',cycleKey:KEY},
  },
  'akasha.s3.recon': {
    source: AKASHA_S3, trigger: undefined, kind:'passive',
    effect:{type:'vessel_cycle_recon_vp_bonus',cycleKey:KEY,vessel:'roa',amount:1},
  },
  'akasha.s4.aura': {
    source: AKASHA_S4, trigger: undefined, kind:'passive',
    effect:{type:'vessel_cycle_skill_aura',cycleKey:KEY,vessel:'elesia',requiredDefinitionId:AKASHA_ORIGINAL,
      targetCardType:'controlled_skill',costDelta:-1,powerDelta:1},
  },
  'akasha.s5.square': {
    source: AKASHA_S5, phase:'action', kind:'phase_action',
    effect:{type:'vessel_cycle_double_paid_active_definition_power',cycleKey:KEY,vessel:'shiki',targetDefinitionId:AKASHA_ORIGINAL,costBasis:'printed'},
  },
  'akasha.s5.exception': {
    source: AKASHA_S5, trigger: undefined, kind:'passive',
    effect:{type:'vessel_cycle_definition_play_exception',cycleKey:KEY,vessel:'shiki',targetDefinitionId:AKASHA_ORIGINAL,
      requirementType:'skill_zone_mana_at_least',threshold:8},
  },
  'akasha.s6.lifecycle': {
    source: AKASHA_ORIGINAL, trigger:'on_card_played',
    effect:{type:'vessel_cycle_played_definition_lifecycle',cycleKey:KEY,vessel:'shiki',targetDefinitionId:AKASHA_ORIGINAL,
      lowManaThreshold:8,lowManaPowerBonus:3,normalClose:true,createTemporaryAtControllerLocation:true},
  },
  'akasha.s6.boil': {
    source: AKASHA_ORIGINAL, trigger:'after_player_deployed_to_battlefield', kind:'optional_trigger',
    effect:{type:'vessel_cycle_join_location_definition_cards',cycleKey:KEY,targetDefinitionId:AKASHA_ORIGINAL,powerBonus:2,requiresPositiveTerrain:true},
  },
  [AKASHA_CLIMAX]: {
    source:AKASHA_FINAL, trigger:'round_start',
    effect:{type:'vessel_cycle_ascension_round_start',cycleKey:KEY,targetDefinitionId:AKASHA_ORIGINAL,target:'battlefield',oncePerRound:true},
  },
  'akasha.s2.resolve': {
    source: AKASHA_S2, trigger:'round_start',
    effect:{type:'vessel_cycle_resolve_reincarnation',cycleKey:KEY},
  },
} as const;

type BaseId = keyof typeof AKASHA_BASIC_SPECS;
const same = (a: object,b: object) =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(b).every(([key,value]) => a[key as keyof typeof a] === value);
export function acceptedAkashaBaseAbility(source: string, ability: AuthoringAbility): BaseId | undefined {
  const id = ability.id as BaseId;
  const spec=Object.prototype.hasOwnProperty.call(AKASHA_BASIC_SPECS,id) ? AKASHA_BASIC_SPECS[id] : undefined;
  const kind=spec && 'kind' in spec ? spec.kind : 'forced_trigger';
  const trigger=spec && 'trigger' in spec ? spec.trigger : undefined;
  const activation=spec && 'phase' in spec ? {phase:spec.phase,opens:'controller_action_window'} : trigger===undefined ? {} : {trigger};
  if (!spec || source!==spec.source || ability.kind!==kind ||
      ![ability.conditions,ability.targets,ability.cost,ability.creates,ability.ruleModifiers,ability.effects].every(Array.isArray) ||
      ![ability.activation,ability.responseWindow,ability.limit,ability.visibility,ability.lifecycle,ability.execution]
        .every(x=>x!==null && typeof x==='object' && !Array.isArray(x)) ||
      !same(ability.activation,activation) ||
      !same(ability.responseWindow,kind==='optional_trigger'?{opens:trigger,order:'turn_order',passBehavior:'decline_this_window'}:{order:'turn_order',passBehavior:'decline_this_window'}) ||
      [...ability.conditions,...ability.targets,...ability.cost,...ability.creates,...ability.ruleModifiers].length ||
      [ability.limit,ability.visibility,ability.lifecycle].some(x=>Object.keys(x).length!==0) ||
      ability.execution.mode!=='automatic' || ability.effects.length!==1 || !same(ability.effects[0]!,spec.effect)) return undefined;
  return id;
}

type Physical = GameState['cards'][number];
const owned = (s: GameState,id: string) => s.players.find(p=>p.id===id && p.masterCardId===AKASHA_MASTER && p.status==='active');
const flags = (s: GameState,id: string) => s.abilityRuntime?.structuredPlayerFlagsByPlayer?.[id];
// The initial Roa already counts; the other two flags are recorded only on real reincarnation.
export function akashaHasAllVessels(s: GameState,id: string): boolean {
  const bag=flags(s,id);
  return !!owned(s,id) && vessels.every(v=>bag?.[PREFIX+'seen:'+v]===1);
}
export function akashaHasVessel(s: GameState,id: string,vessel: AkashaVessel): boolean {
  return flags(s,id)?.[HOLDER]===vessel || akashaHasAllVessels(s,id);
}
const flagBag = (s: GameState,id: string) => (s.abilityRuntime!.structuredPlayerFlagsByPlayer ??= {})[id] ??= {};
function nonNegative(value: unknown): value is number { return typeof value==='number' && Number.isSafeInteger(value) && value>=0; }
export function akashaBaseSource(s: GameState,p: string,instanceId: string,def: string): boolean {
  return !!owned(s,p) && instanceId===p+'-'+def && s.cards.some(c=>c.instanceId===instanceId && c.definitionId===def &&
    c.ownerPlayerId===p && c.controllerPlayerId===p && c.zone==='skill') && !s.abilityRuntime?.cardState[instanceId]?.faceDown;
}
export function akashaPermanent(s: GameState,c: Physical,id=c.ownerPlayerId): boolean {
  return c.ownerPlayerId===id && c.controllerPlayerId===id && originalAkashaReceipt(s,c,id);
}
function originalAkashaReceipt(s:GameState,c:Physical,id:string):boolean {
  return c.definitionId===AKASHA_ORIGINAL &&
    c.generatedBy===id+'-'+AKASHA_S1 && !c.instanceId.startsWith('akasha-overload-') &&
    !!s.abilityRuntime?.events.some(e=>e.type==='card_created'&&e.cardInstanceId===c.instanceId&&e.sourceCardId===c.generatedBy&&
      e.playerId===id&&e.toZone==='skill'&&e.abilityId==='akasha.s1.skill-zone-provision');
}
export function akashaLowManaSource(s:GameState,c:Physical):Physical|undefined {
  const id=c.controllerPlayerId,r=s.abilityRuntime;
  if(!r||!akashaHasVessel(s,id,3)||!akashaPermanent(s,c,id)||!akashaBaseSource(s,id,id+'-'+AKASHA_S5,AKASHA_S5)||
     !r.pack.cards[AKASHA_S5]?.abilities.some(a=>acceptedAkashaBaseAbility(AKASHA_S5,a)==='akasha.s5.exception'))return undefined;
  return s.cards.find(x=>x.instanceId===id+'-'+AKASHA_S5);
}
export function putAkashaOverload(s:GameState,id:string,src:string,instanceId:string,locationId:string,producer:'akasha.s1.battlefield-provision'|'akasha.s6.lifecycle'|typeof AKASHA_CLIMAX):void{
  const r=s.abilityRuntime!;
  s.cards.push({instanceId,definitionId:AKASHA_ORIGINAL,ownerPlayerId:id,controllerPlayerId:id,generatedBy:src,
    zone:'field',visibility:{scope:'public'}});
  r.cardState[instanceId]={active:false,faceDown:false,playedRound:s.round.roundNumber,boardLocationId:locationId};
  r.events.push({type:TEMP,playerId:id,sourceCardId:src,abilityId:producer,cardInstanceId:instanceId,toZone:'field',movedCount:1,details:{locationId,...(producer===AKASHA_CLIMAX?{round:String(s.round.roundNumber)}:{})}});
}
export function akashaTemporary(s: GameState,c: Physical): boolean {
  if(c.definitionId!==AKASHA_ORIGINAL || !c.generatedBy || !/^akasha-overload-[1-9][0-9]*$/.test(c.instanceId))return false;
  const src=s.cards.find(x=>x.instanceId===c.generatedBy);
  return !!src &&
    !!s.abilityRuntime?.events.some(e=>e.type===TEMP && e.cardInstanceId===c.instanceId &&
      e.sourceCardId===c.generatedBy && e.playerId===c.ownerPlayerId && e.toZone==='field' &&
      (e.abilityId===AKASHA_CLIMAX && c.generatedBy===c.ownerPlayerId+'-'+AKASHA_FINAL &&
        src.definitionId===AKASHA_FINAL && src.ownerPlayerId===c.ownerPlayerId ||
       e.abilityId==='akasha.s1.battlefield-provision' && c.generatedBy===c.ownerPlayerId+'-'+AKASHA_S1 ||
       e.abilityId==='akasha.s6.lifecycle' && originalAkashaReceipt(s,src,c.ownerPlayerId)));
}
export function placeAkashaInitialOverload(s: GameState,id: string,src: string,next: () => string): void {
  const r=s.abilityRuntime!;
  const locations=getEnabledLocations(s.map,s.locationConfig).filter(l=>l.tags.includes('battlefield'));
  for(const l of locations) {
    if(r.events.some(e=>e.type===TEMP && e.playerId===id && e.sourceCardId===src && e.details?.locationId===l.id)) continue;
    putAkashaOverload(s,id,src,next(),l.id,'akasha.s1.battlefield-provision');
  }
}
export function akashaVesselPassiveSource(s:GameState,id:string,vessel:1|2):Physical|undefined {
  const def=vessel===1?AKASHA_S3:AKASHA_S4,ability=vessel===1?'akasha.s3.recon':'akasha.s4.aura';
  const key=id+'-'+def;
  if(!akashaBaseSource(s,id,key,def) || !s.abilityRuntime?.pack.cards[def]?.abilities.some(a=>acceptedAkashaBaseAbility(def,a)===ability))return;
  return s.cards.find(c=>c.instanceId===key);
}

export function akashaReconRewardEffect(s:GameState,id:string):{sourceCardId:string;abilityId:string;amount:number}|undefined {
  const source=akashaHasVessel(s,id,1) ? akashaVesselPassiveSource(s,id,1) : undefined;
  if(!source || source.visibility.scope!=='public' || s.abilityRuntime?.preventEffects)return;
  const ability=s.abilityRuntime?.pack.cards[AKASHA_S3]?.abilities.find(a=>acceptedAkashaBaseAbility(AKASHA_S3,a)==='akasha.s3.recon');
  const amount=ability?.effects[0]?.amount;
  if(ability && typeof amount==='number' && Number.isSafeInteger(amount) && amount>0)
    return {sourceCardId:source.instanceId,abilityId:ability.id,amount};
}
export function akashaReconBonus(s:GameState,id:string):number {
  return akashaReconRewardEffect(s,id)?.amount??0;
}

export function hasAkashaSkillAura(s:GameState,id:string):boolean {
  return akashaHasVessel(s,id,2) && akashaVesselPassiveSource(s,id,2)?.visibility.scope==='public' &&
    s.cards.some(c=>c.definitionId===AKASHA_ORIGINAL && c.controllerPlayerId===id && !akashaTemporary(s,c) &&
      (c.zone==='skill'||(c.zone==='attack_area' && s.abilityRuntime?.cardState[c.instanceId]?.active===true)));
}

export function initializeAkashaVessel(s: GameState,id: string): void {
  const bag=flagBag(s,id);
  if(bag[HOLDER]!==undefined)return;
  bag[HOLDER]=1;bag[PREFIX+'seen:1']=1;bag[AUDIT]=s.abilityRuntime!.events.length;bag[SCORED]=0;
}
export function queueAkashaVessel(s: GameState,id: string): void {
  if(flags(s,id)?.[HOLDER]===undefined || akashaHasAllVessels(s,id))return;
  flagBag(s,id)[PENDING]=s.round.roundNumber+1;
}
export function registerAkashaScoredVp(s: GameState,breakdown: GameState['scoringBreakdown']): void {
  if(!s.abilityRuntime?.structuredPlayerFlagsByPlayer)return;
  for(const b of breakdown??[]) {
    const bag=flags(s,b.playerId);
    if(bag?.[HOLDER]===undefined || !owned(s,b.playerId))continue;
    const positive=b.reasons.reduce((total,r)=>total+Math.max(0,r.value),0);
    if (positive>0) {
      s.abilityRuntime={...s.abilityRuntime,structuredPlayerFlagsByPlayer:{
        ...s.abilityRuntime.structuredPlayerFlagsByPlayer,
        [b.playerId]:{...bag,[SCORED]:Number(bag[SCORED])+positive},
      }};
    }
  }
}
export function akashaVesselDue(s: GameState,id: string): boolean {
  return !akashaHasAllVessels(s,id) && flags(s,id)?.[PENDING]===s.round.roundNumber;
}
export function resolveAkashaVessel(s: GameState,id: string,onRemove: (instanceId:string)=>void): AkashaVessel|undefined {
  const p=owned(s,id),r=s.abilityRuntime;
  if(!p||!r||!akashaVesselDue(s,id))return;
  const bag=flagBag(s,id),previous=bag[HOLDER];
  const points=Number(bag[SCORED])+r.events.slice(Number(bag[AUDIT])).reduce((sum,e)=>{
    if (e.playerId!==id || !nonNegative(e.delta)) return sum;
    if (e.type==='victory_points_adjusted' || e.type==='vp_adjusted') return sum+e.delta;
    // The ordinary victory seal is a real gain not included in base scoring.
    // Read its typed proof, not a raw command or a net balance difference.
    if (e.type==='command_spell_victory_reward' && e.resource==='victory_points' && e.controllerId===id &&
        e.abilityId==='command-spell.power-victory' && e.details?.vpSemantic==='ability' &&
        typeof e.before==='number' && typeof e.after==='number' && e.after-e.before===e.delta) {
      const retained=e.details.vpVisibleDelta===undefined ? e.delta : Number(e.details.vpVisibleDelta);
      if (nonNegative(retained) && retained<=e.delta) return sum+retained;
    }
    return sum;
  },0);
  const adjusted=previous===1?points*2:previous===2?Math.ceil(points/2):points;
  const current=adjusted<=5?1:adjusted<=10?2:3;
  if(current===previous){
    commitVictoryPoints(s,{eventType:'victory_points_adjusted',playerId:id,after:Math.max(0,p.vp-3),semantic:'ability',
      sourceCardId:id+'-'+AKASHA_S2,abilityId:'akasha.s2.resolve',controllerId:id});
  }
  bag[HOLDER]=current;bag[PREFIX+'seen:'+current]=1;delete bag[PENDING];bag[SCORED]=0;bag[AUDIT]=r.events.length;
  const live=s.cards.filter(c=>c.ownerPlayerId===id && c.zone==='field' && akashaTemporary(s,c))
    .sort((a,b)=>Number(a.instanceId.split('-').slice(-1)[0])-Number(b.instanceId.split('-').slice(-1)[0]));
  for(const c of live.slice(0,Math.max(0,live.length-2)))onRemove(c.instanceId);
  return current;
}
export function validAkashaBaseState(s: GameState): boolean {
  const r=s.abilityRuntime;
  if(!r)return true;
  for(const [id,bag] of Object.entries(r.structuredPlayerFlagsByPlayer??{})){
    const keys=Object.keys(bag).filter(k=>k.startsWith(PREFIX));
    if(!keys.length)continue;
    if(!s.players.some(p=>p.id===id&&p.masterCardId===AKASHA_MASTER) ||
      !s.cards.some(c=>c.instanceId===id+'-'+AKASHA_S1A&&c.ownerPlayerId===id&&c.definitionId===AKASHA_S1A) ||
      !vessels.includes(bag[HOLDER] as AkashaVessel) || !nonNegative(bag[AUDIT]) || Number(bag[AUDIT])>r.events.length ||
      !nonNegative(bag[SCORED]) || bag[PREFIX+'seen:1']!==1 || bag[PREFIX+'seen:'+bag[HOLDER]]!==1 ||
      (bag[PENDING]!==undefined && (!nonNegative(bag[PENDING]) ||
       Number(bag[PENDING])<s.round.roundNumber || Number(bag[PENDING])>s.round.roundNumber+1)))return false;
    if(keys.some(k=>![HOLDER,AUDIT,SCORED,PENDING].includes(k) && !vessels.some(v=>k===PREFIX+'seen:'+v && bag[k]===1)))return false;
  }
  return s.cards.filter(c=>/^akasha-overload-/.test(c.instanceId)).every(c=>
    akashaTemporary(s,c) && ['field','attack_area','removed_from_game'].includes(c.zone) &&
    (c.zone==='removed_from_game' || !!s.map.locations.some(l=>l.id===r.cardState[c.instanceId]?.boardLocationId)));
}
