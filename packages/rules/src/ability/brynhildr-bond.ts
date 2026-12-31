import type { GameState } from '../schema/game';
import { getEnabledLocations } from '../core/map-engine';
import { currentEffectiveServantId } from './arash-stella';

const HERO='servant.brynhildr';
const BOND_CARD=HERO+'.skill.sc-brynhildr-2';
const NP_CARD=HERO+'.skill.sc-brynhildr-3';
export const BRYN_BOND='sc-brynhildr-2.lover-bond';
export const BRYN_NP='sc-brynhildr-3.lover-transformation';
export const BRYN_TARGET='brynhildr-lover';
type Physical=GameState['cards'][number];
type Bond={targetId:string;servantId:string;usedRound:number;transformedRound?:number};
const bonds=(s:GameState)=>((s as GameState & {modeState?:{brynhildrBonds?:Record<string,Bond>}}).modeState)?.brynhildrBonds;
export function brynBond(s:GameState,id:string):Bond|undefined {return bonds(s)?.[id];}

export function brynSource(s:GameState,id:string,ability:typeof BRYN_BOND|typeof BRYN_NP):Physical|undefined {
  const defId=ability===BRYN_BOND?BOND_CARD:NP_CARD;
  if (!s.players.some(p=>p.id===id&&p.status==='active'&&p.servantCardId===HERO) ||
      !s.abilityRuntime?.pack.cards[defId]?.abilities.some(a=>a.id===ability && a.kind==='passive' &&
          a.activation.trigger==='while_active' && a.execution.mode==='automatic' &&
          !a.effects.length && !a.ruleModifiers.length)) return;
  return s.cards.find(c=>c.definitionId===defId && c.ownerPlayerId===id && c.controllerPlayerId===id &&
    (c.zone==='skill'||c.zone==='hand'||ability===BRYN_NP&&c.zone==='attack_area'));
}

export function brynCandidates(s:GameState,id:string):string[] {
  const p=s.players.find(p=>p.id===id);
  const bond=brynBond(s,id);
  const seals=(p as {commandSpells?:number}|undefined)?.commandSpells??3;
  if (!p || s.round.activePhase!=='advance' || s.round.prioritySeat!==p.seat ||
      bond?.usedRound===s.round.roundNumber || (bond && seals<1)) return [];
  return s.players.filter(t=>t.id!==id && t.id!==bond?.targetId && t.status==='active' && !!currentEffectiveServantId(s, t.id)).map(t=>t.id);
}

function together(s:GameState,id:string,b:Bond):boolean {
  const owner=s.players.find(p=>p.id===id&&p.status==='active');
  const lover=s.players.find(p=>p.id===b.targetId&&p.status==='active'&&p.servantCardId===b.servantId);
  return !!owner?.locationId && owner.locationId===lover?.locationId &&
    getEnabledLocations(s.map,s.locationConfig).some(l=>l.id===owner.locationId&&l.tags.includes('battlefield'));
}
export function latchBryn(s:GameState):void {
  if (s.round.activePhase==='round_end'||s.round.activePhase==='cleanup') return;
  for(const [id,b] of Object.entries(bonds(s)??{})) {
    if (b.transformedRound!==s.round.roundNumber && brynSource(s,id,BRYN_NP) && together(s,id,b)) {
      b.transformedRound=s.round.roundNumber;
    }
  }
}
export function brynMultiplier(s:GameState,card:Physical):number {
  if (card.definitionId!==NP_CARD||s.round.activePhase==='round_end'||s.round.activePhase==='cleanup') return 1;
  const id=card.controllerPlayerId,b=brynBond(s,id);
  return b && brynSource(s,id,BRYN_NP)?.instanceId===card.instanceId &&
    (b.transformedRound===s.round.roundNumber || together(s,id,b)) ? 2 : 1;
}

export function validBrynState(s:GameState):boolean {
  const rows=bonds(s);
  if (rows===undefined) return true;
  if (!rows || typeof rows!=='object'||Array.isArray(rows)) return false;
  return Object.entries(rows).every(([id,b])=>!!b&&typeof b==='object' &&
    Object.keys(b).every(k=>['targetId','servantId','usedRound','transformedRound'].includes(k)) &&
    s.players.some(p=>p.id===id) && id!==b.targetId && s.players.some(p=>p.id===b.targetId) &&
    typeof b.servantId==='string' && b.servantId.startsWith('servant.') &&
    Number.isSafeInteger(b.usedRound) && b.usedRound>=1 && b.usedRound<=s.round.roundNumber &&
    (b.transformedRound===undefined||Number.isSafeInteger(b.transformedRound)&&
       b.transformedRound>=1&&b.transformedRound<=s.round.roundNumber));
}
