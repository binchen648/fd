// TEST-ONLY: bounded component of the unregistered Shirou Meal design.
// The caller supplies tokens already owned in a fixture; no procurement,
// production dispatch, or signed-session authorization is claimed here.
import type { GameState } from '../../src/schema/game';
import { grantMana, spendMana } from '../../src/core/rule-overrides';
import { commitVictoryPoints } from '../../src/core/victory-point-transaction';

// Face re-read against official CHM ScreenShot_2025-10-29_174839_561.png.
export const PRINTED_ASCENSION = { attributes: ['力量'], cost: 3, basePower: 8, foodCost: 1 } as const;

export type FoodKind = 'meat' | 'vegetable' | 'fish';
type Token = { id: string; kind: FoodKind };
type Payment = { id: string; type: 'ascension' | 'same' | 'different'; tokenIds: string[]; round: number; sequence: number };
type Recycle = { id: string; round: number; protectedBy: string | null; sequence: number };
export type FoodLedger = { owner: string; tokens: Token[]; payments: Payment[]; recycles: Recycle[] };
const kinds = new Set<FoodKind>(['meat', 'vegetable', 'fish']);
const int = (x: unknown): x is number => Number.isSafeInteger(x) && Number(x) >= 1;
const str = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
function exact(x: unknown, keys: string[]): x is Record<string, unknown> {
  return object(x) && Object.keys(x).sort().join(',') === keys.slice().sort().join(',');
}
function invalid(): never { throw Error('INVALID_FOOD_LEDGER'); }
export function validateFoodLedger(raw: unknown): FoodLedger {
  if (!exact(raw, ['owner','tokens','payments','recycles']) || !str(raw.owner) || !Array.isArray(raw.tokens) || !Array.isArray(raw.payments) || !Array.isArray(raw.recycles)) invalid();
  const ids = new Map<string, FoodKind>();
  for (const t of raw.tokens) {
    if (!exact(t,['id','kind']) || !str(t.id) || !kinds.has(t.kind as FoodKind) || ids.has(t.id)) invalid();
    ids.set(t.id, t.kind as FoodKind);
  }
  const spent = new Set<string>(), operations = new Set<string>(), menu = new Map<string,number>();
  for (const p of raw.payments) {
    if (!exact(p,['id','type','tokenIds','round','sequence']) || !str(p.id) || operations.has(p.id) || !int(p.round) || !int(p.sequence) || !Array.isArray(p.tokenIds)) invalid();
    if (p.type !== 'ascension' && p.type !== 'same' && p.type !== 'different') invalid();
    if (p.tokenIds.length !== (p.type === 'ascension' ? PRINTED_ASCENSION.foodCost : 3)) invalid();
    const selected = new Set<FoodKind>();
    for (const id of p.tokenIds) {
      if (!str(id) || !ids.has(id) || spent.has(id)) invalid();
      spent.add(id); selected.add(ids.get(id)!);
    }
    if ((p.type === 'same' && selected.size !== 1) || (p.type === 'different' && selected.size !== 3)) invalid();
    if (p.type !== 'ascension') menu.set(p.id,p.round);
    operations.add(p.id);
  }
  const redeemed = new Set<string>();
  for (const r of raw.recycles) {
    if (!exact(r,['id','round','protectedBy','sequence']) || !str(r.id) || operations.has(r.id) || !int(r.round) || !int(r.sequence)) invalid();
    if (r.protectedBy !== null) {
      if (!str(r.protectedBy) || !menu.has(r.protectedBy) || menu.get(r.protectedBy)! > r.round || redeemed.has(r.protectedBy)) invalid();
      redeemed.add(r.protectedBy);
    }
    operations.add(r.id);
  }
  // Reconstruct exact chronological causal ordering independently of array order.
  // A qualifying recycle cannot skip a paid protection or consume a future one.
  // Multiple outstanding protections are out of this component scope pending ruling.
  const trusted = raw as unknown as FoodLedger;
  const ordered = [...trusted.payments.map(p => ({payment:p, sequence:p.sequence, round:p.round})),
    ...trusted.recycles.map(r => ({recycle:r, sequence:r.sequence,round:r.round}))].sort((a,b)=>a.sequence-b.sequence);
  let active: string|null=null, lastRound=0;
  for (const [index,entry] of ordered.entries()) {
    if(entry.sequence!==index+1||entry.round<lastRound)invalid();
    lastRound=entry.round;
    if('payment' in entry&&entry.payment.type!=='ascension') {
      if(active!==null)invalid(); active=entry.payment.id;
    } else if('recycle' in entry) {
      if(entry.recycle.protectedBy!==active)invalid(); active=null;
    }
  }
  return structuredClone(trusted);
}
export function availableFood(raw: unknown): Token[] {
  const l = validateFoodLedger(raw), spent = new Set(l.payments.flatMap(p=>p.tokenIds));
  return l.tokens.filter(t=>!spent.has(t.id));
}
function pendingProtection(l: FoodLedger): Payment | undefined {
  return l.payments.find(p=>p.type!=='ascension'&&!l.recycles.some(r=>r.protectedBy===p.id));
}
function fresh(l: FoodLedger,id:string) {
  if (!str(id) || l.payments.some(p=>p.id===id) || l.recycles.some(r=>r.id===id)) throw Error('STALE_OPERATION');
}
function owned(state: GameState,l: FoodLedger,actor:string) {
  const p=state.players.find(p=>p.id===actor);
  if(actor!==l.owner||!p)throw Error('INVALID_OWNER'); return p;
}
/** A component transaction returns a separate candidate; invalid inputs never
 * mutate the input. Production must use its existing atomic dispatch and P2-A
 * copy entry instead of reusing this test-only clone. Printed mana alone is
 * exercised (discount/surcharge quotation is not implemented here). */
export function payFood(state:GameState,raw:unknown,actor:string,id:string,type:Payment['type'],tokenIds:string[]) {
  const l=validateFoodLedger(raw);fresh(l,id);const player=owned(state,l,actor);
  if (type !== 'ascension' && type !== 'same' && type !== 'different') throw Error('UNRESOLVED_MENU_COMPONENT');
  if(type==='ascension' && player.mana<8)throw Error('SKILL_ZONE_MANA_GATE');
  if(type!=='ascension'&&pendingProtection(l))throw Error('UNRESOLVED_PROTECTION_STACKING');
  l.payments.push({ id,type,tokenIds:[...tokenIds],round:state.round.roundNumber, sequence:l.payments.length+l.recycles.length+1 });
  validateFoodLedger(l); // all selected entities, owner, counts and composition checked first
  const candidate=structuredClone(state);
  if(type==='ascension')spendMana(candidate,actor,PRINTED_ASCENSION.cost);
  if(type==='different')grantMana(candidate,actor,4,{source:'generic'});
  // A paid same-food obligation is returned as +6 for the future shared battle
  // power consumer; we do not manually fabricate a native runtime receipt.
  return {state:candidate,ledger:l,power:type==='same'?6:0};
}
/** This receives a *bounded fixture* committed-recycle fact. Real ordinary
 * recycle provenance remains an integration prerequisite and is not simulated. */
export function settleRecycle(state:GameState,raw:unknown,actor:string,id:string,committed:{ moved:number; kind:'ordinary'|'effect' }) {
  const l=validateFoodLedger(raw);fresh(l,id);const p=owned(state,l,actor);
  if(committed.kind!=='ordinary'||!int(committed.moved))return {state,ledger:l};
  const protection=pendingProtection(l);
  l.recycles.push({id,round:state.round.roundNumber,protectedBy:protection?.id??null,sequence:l.payments.length+l.recycles.length+1});
  validateFoodLedger(l);
  const candidate=structuredClone(state);
  if(!protection)commitVictoryPoints(candidate,{playerId:actor,after:p.vp-3,semantic:'ability',requestedDelta:-3,eventType:'victory_points_adjusted'});
  return {state:candidate,ledger:l};
}
