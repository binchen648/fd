import {getEnabledLocations} from '../core/map-engine';
import type {GameState} from '../schema/game';

export interface CompetitionEntryReceipt {
  readonly controllerId:string; readonly sourceId:string; readonly abilityId:string;
  readonly round:number; readonly battlefieldId:string; readonly movementEventId:string;
}
interface Entry {id:string;type:string;playerId?:string;locationId?:string;locationChanged?:boolean}
export function competitionEntryReceipt(s:GameState, event:Entry, controllerId:string,sourceId:string,abilityId:string):CompetitionEntryReceipt|undefined {
  if(event.type!=='after_controller_enters_location'||event.playerId!==controllerId||event.locationChanged!==true||!event.id||!sourceId||!abilityId)return;
  const loc=event.locationId, who=s.players.find(p=>p.id===controllerId&&p.status==='active');
  if(!who||!loc||who.locationId!==loc||!getEnabledLocations(s.map,s.locationConfig).some(l=>l.id===loc&&l.tags.includes('battlefield')))return;
  if(s.players.filter(p=>p.id!==controllerId&&p.status==='active'&&p.locationId===loc).length!==2)return;
  return {controllerId,sourceId,abilityId,round:s.round.roundNumber,battlefieldId:loc,movementEventId:event.id};
}
export function suppressesCompetitionOnly(receipt:CompetitionEntryReceipt|undefined,round:number,winnerId:string,battlefieldId:string,source:string) {
  return receipt!==undefined&&source==='competition_vp'&&receipt.round===round&&receipt.controllerId===winnerId&&receipt.battlefieldId===battlefieldId;
}

export function danHonorSuppresses(s: GameState, controllerId: string, battlefieldId: string): boolean {
  return s.abilityRuntime?.structuredPlayerFlagsByPlayer?.[controllerId]?.['dan.honor:' + battlefieldId] === s.round.roundNumber &&
    s.players.some(p => p.id === controllerId && p.masterCardId === 'master.dan');
}

export const DAN_ASCENSION = 'master.dan.skill.ascension';
export const DAN_SEED = 'dan.ascension.seed-attached-supply';
export const DAN_PLAY = 'dan.ascension.play-attached';
export const DAN_PICK = 'supply_kind';
export const DAN_SEED_EFFECT = 'seed_attached_supply';
export const DAN_PLAY_EFFECT = 'play_attached_supply_definition';
export const DAN_SUPPLY = ['basic.preparation', 'basic.surveil'] as const;

export function sourceStackZone(sourceId: string, namespace = 'enkidu-stack'): string {
  return namespace + ':' + sourceId;
}

export function danSupplyZone(sourceId: string): string {
  return sourceStackZone(sourceId, 'dan-supply-stack');
}

export function danSupplyId(sourceId: string, index: number): string {
  return 'dan-supply:' + index + ':' + sourceId;
}

export function danSupplyAt(index: number): string {
  return index < 3 ? DAN_SUPPLY[0] : DAN_SUPPLY[1];
}

export function validDanSupplyForRestore(s: GameState): boolean {
  const r = s.abilityRuntime;
  if (!r) return false;
  const seeded = r.events.filter(e => e.type === 'dan_supply_seeded');
  const supplies = s.cards.filter(c => c.zone.startsWith('dan-supply-stack:') || c.instanceId.startsWith('dan-supply:'));
  if (supplies.length !== seeded.length * 5 || new Set(seeded.map(e => e.sourceCardId)).size !== seeded.length) return false;
  return seeded.every(e => {
    const host = s.cards.find(c => c.instanceId === e.sourceCardId);
    if (!host || host.definitionId !== DAN_ASCENSION || host.ownerPlayerId !== e.playerId ||
        e.abilityId !== DAN_SEED || !host.generatedBy || !r.pack.cards[DAN_ASCENSION]?.abilities.some(a => a.id === DAN_SEED) ||
        !s.players.some(p => p.id === host.ownerPlayerId && p.masterCardId === 'master.dan')) return false;
    return Array.from({length:5}, (_, n) => n).every(n => {
      const c = supplies.find(candidate => candidate.instanceId === danSupplyId(host.instanceId,n));
      return !!c && c.definitionId === danSupplyAt(n) && c.generatedBy === host.instanceId &&
        c.ownerPlayerId === host.ownerPlayerId &&
        (!c.zone.startsWith('dan-supply-stack:') || c.zone === danSupplyZone(host.instanceId) &&
          c.controllerPlayerId === host.ownerPlayerId && c.visibility.scope === 'owner_only');
    });
  });
}
